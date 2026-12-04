import express from 'express';
import cors from 'cors';
import { createTeacherToken, store, verifyTeacherToken } from './store.js';
import { checkProfanity } from '../shared/profanityFilter.js';
import { checkDuplicateChat, checkDuplicateMessage } from '../shared/duplicateRule.js';
import { getTreeStage, MAP_CONFIG } from '../shared/gameConfig.js';

// 실시간 접속자 맵 (학급 단위 샤딩)
// Map<classCode, Map<studentNumber, PlayerState>>
const roomPlayersByNum = new Map();

// 학교 공용 NAT(Wi-Fi) 환경에서 2,000명이 같은 IP로 접속해도 오탐이 없도록
// 학생/행위 단위 슬라이딩 윈도우 Rate Limiter 적용
const rateBuckets = new Map();

function checkRateLimit(bucketKey, maxHits, windowMs) {
  const now = Date.now();
  let entry = rateBuckets.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + windowMs };
    rateBuckets.set(bucketKey, entry);
    if (rateBuckets.size > 20_000) {
      // 오래된 버킷 청소
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    return true;
  }
  entry.count += 1;
  return entry.count <= maxHits;
}

export function getRoomPlayersMap(code) {
  const upper = String(code).toUpperCase();
  if (!roomPlayersByNum.has(upper)) {
    roomPlayersByNum.set(upper, new Map());
  }
  return roomPlayersByNum.get(upper);
}

export function pruneStalePlayers(code) {
  const map = getRoomPlayersMap(code);
  const now = Date.now();
  for (const [num, p] of map.entries()) {
    if (!p.socketId && now - (p.lastHeartbeatAt || 0) > 45_000) {
      map.delete(num);
    }
  }
  if (map.size === 0) {
    roomPlayersByNum.delete(String(code).toUpperCase());
  }
}

export function getTotalOnlineCount() {
  let total = 0;
  for (const map of roomPlayersByNum.values()) {
    total += map.size;
  }
  return total;
}

export function getOnlineStudentNumbers(code) {
  pruneStalePlayers(code);
  const map = roomPlayersByNum.get(String(code).toUpperCase());
  if (!map) return [];
  return Array.from(map.keys())
    .map(Number)
    .sort((a, b) => a - b);
}

// 멀티 서버리스 인스턴스 환경에서도 접속자 목록이 깜빡이지 않도록 Redis 단일 소스 조회
export async function getOnlineStudentNumbersAsync(code) {
  const upper = String(code).toUpperCase();
  const localNums = getOnlineStudentNumbers(upper);
  if (!store.hasRemoteKV()) return localNums;

  const distributed = await store.getDistributedPresence(upper);
  if (!Array.isArray(distributed)) return localNums;

  const merged = new Set(localNums);
  for (const p of distributed) {
    if (p?.studentNumber != null) merged.add(Number(p.studentNumber));
  }
  return Array.from(merged).sort((a, b) => a - b);
}

export function getRoomPlayersList(code) {
  pruneStalePlayers(code);
  const upper = String(code).toUpperCase();
  const map = roomPlayersByNum.get(upper);
  if (!map) return [];
  const classroom = store.getClassroom(upper);
  const list = [];
  for (const p of map.values()) {
    const sentCount = classroom?.students?.[String(p.studentNumber)]?.sentCount || 0;
    list.push({
      studentNumber: p.studentNumber,
      avatar: p.avatar,
      sentCount,
      x: p.x,
      y: p.y,
      facing: p.facing,
      walking: p.walking,
      chatText: p.chatExpiresAt > Date.now() ? p.chatText : '',
      chatExpiresAt: p.chatExpiresAt || 0,
      emote: p.emoteExpiresAt > Date.now() ? p.emote : '',
      emoteExpiresAt: p.emoteExpiresAt || 0
    });
  }
  return list;
}

export function computeSpawnPoint(studentNumber) {
  const num = Number(studentNumber) || 1;
  const angle = ((num * 137.5) % 360) * (Math.PI / 180);
  const spawnDist = 175 + (num % 5) * 26;
  return {
    x: Math.max(120, Math.min(MAP_CONFIG.width - 120, Math.round(MAP_CONFIG.tree.x + Math.cos(angle) * spawnDist))),
    y: Math.max(120, Math.min(MAP_CONFIG.height - 120, Math.round(MAP_CONFIG.tree.y + 60 + Math.sin(angle) * spawnDist * 0.7)))
  };
}

// 주기적 유휴 플레이어 메모리 정리 (상시 서버용)
if (!process.env.VERCEL) {
  const cleaner = setInterval(() => {
    for (const code of Array.from(roomPlayersByNum.keys())) {
      pruneStalePlayers(code);
    }
  }, 30_000);
  cleaner.unref?.();
}

export function createExpressApp(hooks = {}) {
  const {
    onTeacherUpdate = () => {},
    onClassStateChanged = () => {},
    onMapEffect = () => {},
    onMessagesRefresh = () => {},
    onTeacherWarning = () => {},
    onStudentModeration = () => {},
    onChatBroadcast = () => {},
    onEmoteBroadcast = () => {},
    onTeacherGift = () => {}
  } = hooks;

  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '32kb' }));

  // kfcman.link/appletree 서브경로 리버스 프록시 호환: /appletree 접두사 자동 정리
  app.use((req, _res, next) => {
    if (req.url === '/appletree') {
      req.url = '/';
    } else if (req.url.startsWith('/appletree/')) {
      req.url = req.url.slice('/appletree'.length) || '/';
    }
    next();
  });

  // Serverless 환경에서 쓰기(POST/DELETE) 응답 전 모든 Redis 저장(SET/DEL)이 완료되도록 자동 await!
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      const origJson = res.json.bind(res);
      res.json = (body) => {
        store
          .flushPendingWrites()
          .then(() => origJson(body))
          .catch(() => origJson(body));
        return res;
      };
    }
    next();
  });

  // 학급 코드가 경로/본문에 있을 때 해당 학급 샤드만 온디맨드 로드 (전체 로드 X)
  async function loadClass(code) {
    return store.ensureClassLoaded(code);
  }

  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.json({
      ok: true,
      service: 'appletree',
      serverless: Boolean(process.env.VERCEL),
      redisKV: store.hasRemoteKV(),
      activeClasses: store.getClassCount(),
      onlinePlayers: getTotalOnlineCount(),
      rssMB: Math.round(mem.rss / 1024 / 1024),
      uptimeSec: Math.round(process.uptime())
    });
  });

  app.get('/api/classrooms/demo', async (_req, res) => {
    const demo = await loadClass('APPLE1');
    res.json({
      demo: demo ? { code: demo.code, name: demo.name, studentCount: demo.studentCount } : null
    });
  });

  // 교사: 회원가입 (아이디 + 비밀번호)
  app.post('/api/teacher/register', async (req, res) => {
    const ip = req.ip || 'global';
    if (!checkRateLimit(`treg:${ip}`, 20, 60_000)) {
      return res.status(429).json({ error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
    }
    await store.ensureTeachersLoaded();
    const { username, password, displayName, schoolName } = req.body || {};
    const result = store.registerTeacher({ username, password, displayName, schoolName });
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    const token = createTeacherToken(result.teacher.username);
    const classes = await store.getTeacherClassSummaries(
      result.teacher.username,
      async (c) => (await getOnlineStudentNumbersAsync(c)).length
    );
    res.status(201).json({ token, teacher: result.teacher, classes });
  });

  // 교사: 계정 로그인 (아이디 + 비밀번호 -> 내 학급 리스트 반환)
  app.post('/api/teacher/account-login', async (req, res) => {
    await store.ensureTeachersLoaded();
    const { username, password } = req.body || {};
    const teacher = store.authenticateTeacher(username, password);
    if (!teacher) {
      return res.status(401).json({ error: '교사 아이디 또는 비밀번호가 올바르지 않습니다.' });
    }
    const token = createTeacherToken(teacher.username);
    const classes = await store.getTeacherClassSummaries(
      teacher.username,
      async (c) => (await getOnlineStudentNumbersAsync(c)).length
    );
    res.json({ token, teacher, classes });
  });

  // 교사: 내가 생성한 학급(학습) 리스트 조회 (Redis 최신 동기화)
  app.get('/api/teacher/my-classes', async (req, res) => {
    await store.ensureTeachersLoaded(true);
    const token = String(req.headers['x-teacher-token'] || '').trim();
    const username = verifyTeacherToken(token);
    if (!username) {
      return res.status(401).json({ error: '교사 로그인이 필요합니다.' });
    }
    const teacher = store.getTeacherAccount(username);
    if (!teacher) {
      return res.status(401).json({ error: '교사 계정을 찾을 수 없습니다.' });
    }
    const classes = await store.getTeacherClassSummaries(
      username,
      async (c) => (await getOnlineStudentNumbersAsync(c)).length
    );
    res.json({ teacher, classes });
  });

  // 교사: 새 학급 생성 (완전 초기화된 새 학급 생성 + Redis 즉시 저장 + 최신 학급 리스트 함께 반환!)
  app.post('/api/classrooms', async (req, res) => {
    const ip = req.ip || 'global';
    if (!checkRateLimit(`create:${ip}`, 30, 60_000)) {
      return res.status(429).json({ error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
    }
    await store.ensureTeachersLoaded(true);
    const token = String(req.headers['x-teacher-token'] || '').trim();
    const ownerUsername = verifyTeacherToken(token);

    const { name, studentCount, teacherPin, customCode, theme } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: '학급 이름을 입력해 주세요.' });
    }
    if (!teacherPin || String(teacherPin).trim().length < 4) {
      return res.status(400).json({ error: '교사 비밀번호(PIN)는 4자리 이상 입력해 주세요.' });
    }
    const classroom = store.createClassroom({
      name,
      studentCount,
      teacherPin,
      customCode,
      ownerUsername,
      theme
    });
    // 새 학급과 교사 목록을 Redis에 확실히 커밋 완료 후 응답
    await store.flushPendingWrites();

    const classes = ownerUsername
      ? await store.getTeacherClassSummaries(
          ownerUsername,
          async (c) => (await getOnlineStudentNumbersAsync(c)).length
        )
      : undefined;

    res.status(201).json({
      code: classroom.code,
      name: classroom.name,
      studentCount: classroom.studentCount,
      teacherPin: classroom.teacherPin,
      theme: classroom.theme,
      classes
    });
  });

  // 교사: 해당 학급 활동 데이터 0으로 초기화 (코드·이름 유지)
  app.post('/api/teacher/:code/reset-class', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.resetClassroomData(classroom.code);
    roomPlayersByNum.delete(classroom.code);
    await store.flushPendingWrites();
    onClassStateChanged(classroom.code);
    onMessagesRefresh(classroom.code, { reset: true });
    res.json(store.getTeacherView(classroom.code, []));
  });

  // 교사: 내가 만든 학급 삭제 (Redis에서 대상 학급 먼저 로드 후 안전 삭제)
  app.delete('/api/teacher/:code', async (req, res) => {
    await store.ensureTeachersLoaded(true);
    const token = String(req.headers['x-teacher-token'] || '').trim();
    const username = verifyTeacherToken(token);
    if (!username) return res.status(401).json({ error: '교사 로그인이 필요합니다.' });
    await store.ensureClassLoaded(req.params.code, true);
    const ok = store.deleteClassroom(req.params.code, username);
    if (!ok) return res.status(403).json({ error: '삭제할 수 없거나 권한이 없는 학급입니다.' });
    await store.flushPendingWrites();
    const classes = await store.getTeacherClassSummaries(
      username,
      async (c) => (await getOnlineStudentNumbersAsync(c)).length
    );
    res.json({ ok: true, classes });
  });

  // 학생: 입장 검증
  app.post('/api/student/join', async (req, res) => {
    const { code, studentNumber, avatar } = req.body || {};
    const classroom = await loadClass(code);
    if (!classroom) {
      return res.status(404).json({ error: '존재하지 않는 학급 코드예요. 선생님께 코드를 확인해 주세요!' });
    }
    const num = Number(studentNumber);
    if (!Number.isInteger(num) || num < 1 || num > classroom.studentCount) {
      return res.status(400).json({
        error: `학생 번호는 1번부터 ${classroom.studentCount}번 사이로 입력해 주세요.`
      });
    }
    store.registerStudent(classroom.code, num, avatar || 'apple');

    // 입장 즉시 프레즌스 등록 (교사 대시보드에 지체 없이 접속 표시)
    const spawn = computeSpawnPoint(num);
    const joinPlayer = {
      socketId: null,
      studentNumber: num,
      avatar: avatar || 'apple',
      x: spawn.x,
      y: spawn.y,
      facing: 'down',
      walking: false,
      chatText: '',
      chatExpiresAt: 0,
      emote: '',
      emoteExpiresAt: 0,
      lastHeartbeatAt: Date.now()
    };
    getRoomPlayersMap(classroom.code).set(num, joinPlayer);
    if (store.hasRemoteKV()) {
      await store.syncDistributedPresence(classroom.code, joinPlayer);
    }

    const view = store.getStudentView(classroom.code, num);
    onTeacherUpdate(classroom.code);
    res.json(view);
  });

  // 학생: 명시적 퇴장 (나가기 클릭 / 브라우저 닫기 sendBeacon)
  app.post('/api/student/:code/leave', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const num = Number(req.body?.studentNumber);
    if (Number.isInteger(num) && num > 0) {
      const map = roomPlayersByNum.get(code);
      if (map) {
        map.delete(num);
        if (map.size === 0) roomPlayersByNum.delete(code);
      }
      await store.removeDistributedPresence(code, num);
      onTeacherUpdate(code);
    }
    res.json({ ok: true });
  });

  // 학생: 최신 상태 동기화 (버전 비교로 변경 없으면 초경량 응답)
  app.get('/api/student/:code/:studentNumber', async (req, res) => {
    const { code, studentNumber } = req.params;
    const classroom = await loadClass(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    const clientVersion = Number(req.query.v || 0);
    if (clientVersion > 0 && clientVersion === (classroom.version || 1)) {
      return res.json({ unchanged: true, version: classroom.version || 1 });
    }
    res.json(store.getStudentView(classroom.code, Number(studentNumber)));
  });

  // 학생: 2,000명 대응 초경량 Heartbeat (버전 동일 시 view 생략 → 대역폭 95% 절감!)
  app.post('/api/student/:code/heartbeat', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const classroom = await loadClass(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    const { studentNumber, avatar, x, y, facing, walking, clientVersion } = req.body || {};
    const num = Number(studentNumber);
    if (!Number.isInteger(num) || num < 1 || num > classroom.studentCount) {
      return res.status(400).json({ error: '올바른 학생 번호가 아닙니다.' });
    }

    const map = getRoomPlayersMap(code);
    const existing = map.get(num);
    const spawn = computeSpawnPoint(num);

    const playerObj = {
      socketId: existing?.socketId || null,
      studentNumber: num,
      avatar: avatar || existing?.avatar || 'apple',
      x: Number.isFinite(Number(x)) ? Math.max(60, Math.min(MAP_CONFIG.width - 60, Math.round(Number(x)))) : existing?.x ?? spawn.x,
      y: Number.isFinite(Number(y)) ? Math.max(60, Math.min(MAP_CONFIG.height - 60, Math.round(Number(y)))) : existing?.y ?? spawn.y,
      facing: facing || existing?.facing || 'down',
      walking: Boolean(walking),
      chatText: existing?.chatText || '',
      chatExpiresAt: existing?.chatExpiresAt || 0,
      emote: existing?.emote || '',
      emoteExpiresAt: existing?.emoteExpiresAt || 0,
      lastHeartbeatAt: Date.now()
    };
    map.set(num, playerObj);

    // Redis KV가 연결된 멀티 인스턴스 환경에서는 분산 프레즌스 동기화
    let players = null;
    if (store.hasRemoteKV()) {
      const distributed = await store.syncDistributedPresence(code, playerObj);
      if (Array.isArray(distributed)) {
        players = distributed.map((p) => ({
          ...p,
          sentCount: classroom.students?.[String(p.studentNumber)]?.sentCount || p.sentCount || 0
        }));
      }
    }
    if (!players) {
      players = getRoomPlayersList(code);
    }

    const currentVersion = classroom.version || 1;
    const isUnchanged = Number(clientVersion) > 0 && Number(clientVersion) === currentVersion;

    res.json({
      unchanged: isUnchanged,
      version: currentVersion,
      players,
      view: isUnchanged ? undefined : store.getStudentView(code, num)
    });
  });

  // 학생: REST 광장 채팅 (Rate Limit 적용)
  app.post('/api/student/:code/chat', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { studentNumber, text } = req.body || {};
    const num = Number(studentNumber);

    if (!checkRateLimit(`chat:${code}:${num}`, 4, 5_000)) {
      return res.status(429).json({ error: '채팅이 너무 빨라요! 잠깐 숨 고르고 보내 주세요 😊' });
    }

    const classroom = await loadClass(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    if (classroom.frozen) {
      return res.status(403).json({ error: '선생님이 잠시 활동을 멈춰두었어요.' });
    }
    if (classroom.mutedStudents[String(num)]) {
      return res.status(403).json({
        muted: true,
        error: '고운 말 사용 경고로 채팅이 잠시 제한되었어요. 선생님께 말씀드려 주세요.'
      });
    }

    const cleanText = String(text || '').trim().slice(0, 120);
    if (!cleanText) return res.status(400).json({ error: '메시지를 입력해 주세요.' });

    // 같은 문구 연속 도배 방지
    const dupChat = checkDuplicateChat(classroom.chatLogs, num, cleanText);
    if (dupChat.isDuplicate) {
      return res.status(409).json({ duplicate: true, error: dupChat.message });
    }

    const filterResult = checkProfanity(cleanText, classroom.customBadWords);
    if (filterResult.blocked) {
      const warnResult = store.recordWarning(code, {
        studentNumber: num,
        context: 'chat',
        originalText: cleanText,
        maskedText: filterResult.maskedText,
        matchedWords: filterResult.matchedWords
      });
      onTeacherUpdate(code);
      onTeacherWarning(code, warnResult.warning);
      return res.status(422).json({
        profanity: true,
        error: '바르고 고운 말을 사용해 주세요!',
        matchedWords: filterResult.matchedWords,
        suggestion: filterResult.suggestion,
        warningCount: warnResult.student.warningCount,
        autoMuted: warnResult.autoMuted
      });
    }

    const chatEntry = store.addChatLog(code, num, cleanText);
    const p = getRoomPlayersMap(code).get(num);
    if (p) {
      p.chatText = cleanText;
      p.chatExpiresAt = Date.now() + 6000;
    }

    onChatBroadcast(code, chatEntry);
    onTeacherUpdate(code);
    res.status(201).json({ ok: true, chat: chatEntry, version: classroom.version });
  });

  // 학생: REST 이모티콘
  app.post('/api/student/:code/emote', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { studentNumber, emote } = req.body || {};
    const num = Number(studentNumber);
    if (!checkRateLimit(`emote:${code}:${num}`, 6, 5_000)) {
      return res.status(429).json({ error: '이모티콘을 천천히 눌러 주세요!' });
    }
    const p = getRoomPlayersMap(code).get(num);
    const expiresAt = Date.now() + 3500;
    const cleanEmote = String(emote || '').slice(0, 6);
    if (p) {
      p.emote = cleanEmote;
      p.emoteExpiresAt = expiresAt;
    }
    onEmoteBroadcast(code, { studentNumber: num, emote: cleanEmote, expiresAt });
    res.json({ ok: true, emote: cleanEmote, expiresAt });
  });

  // 학생: 감정 편지 보내기 (Rate Limit 적용)
  app.post('/api/student/:code/messages', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { fromNumber, toNumber, type, tag, content, isPublic } = req.body || {};
    const from = Number(fromNumber);

    if (!checkRateLimit(`msg:${code}:${from}`, 5, 10_000)) {
      return res.status(429).json({ error: '편지를 너무 빠르게 보내고 있어요! 잠시 후 다시 보내 주세요.' });
    }

    const classroom = await loadClass(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    if (classroom.frozen) {
      return res.status(403).json({ error: '선생님이 잠시 활동을 멈춰두었어요. 안내를 기다려 주세요!' });
    }
    if (classroom.mutedStudents[String(from)]) {
      return res.status(403).json({
        error: '고운 말 사용 경고로 메시지 전송이 잠시 제한되었어요. 선생님께 말씀드려 주세요.',
        muted: true
      });
    }

    const to = Number(toNumber);
    if (!Number.isInteger(to) || to < 1 || to > classroom.studentCount || from === to) {
      return res.status(400).json({ error: '다른 친구의 올바른 번호를 선택해 주세요.' });
    }
    if (!['thanks', 'apology', 'upset'].includes(type)) {
      return res.status(400).json({ error: '올바른 감정 종류를 선택해 주세요.' });
    }
    if (!content || String(content).trim().length < 2) {
      return res.status(400).json({ error: '마음을 담아 두 글자 이상 적어 주세요!' });
    }

    // 같은 항목 / 같은 문구 중복 전송 방지 규칙
    const mySentMessages = classroom.messages.filter((m) => Number(m.fromNumber) === from);
    const dupResult = checkDuplicateMessage(mySentMessages, {
      toNumber: to,
      type,
      tag,
      content
    });
    if (dupResult.isDuplicate) {
      return res.status(409).json({
        duplicate: true,
        reason: dupResult.reason,
        error: dupResult.message
      });
    }

    const filterResult = checkProfanity(content, classroom.customBadWords);
    if (filterResult.blocked) {
      const warnResult = store.recordWarning(code, {
        studentNumber: from,
        context: 'message',
        originalText: content,
        maskedText: filterResult.maskedText,
        matchedWords: filterResult.matchedWords
      });
      onTeacherUpdate(code);
      onTeacherWarning(code, warnResult.warning);
      return res.status(422).json({
        error: '바르고 고운 말을 사용해 주세요!',
        profanity: true,
        matchedWords: filterResult.matchedWords,
        suggestion: filterResult.suggestion,
        warningCount: warnResult.student.warningCount,
        autoMuted: warnResult.autoMuted
      });
    }

    const beforeTotal = classroom.classPoints.applePoints + classroom.classPoints.happinessPoints;
    const beforeStage = getTreeStage(beforeTotal).current.level;

    const result = store.addMessage(code, { fromNumber: from, toNumber: to, type, tag, content, isPublic });
    const afterTotal = result.classroom.classPoints.applePoints + result.classroom.classPoints.happinessPoints;
    const afterStage = getTreeStage(afterTotal).current.level;

    onMapEffect(code, {
      kind: type === 'thanks' ? 'happiness' : 'apple',
      fromNumber: from,
      toNumber: to,
      levelUp: afterStage > beforeStage ? getTreeStage(afterTotal).current : null
    });
    onMessagesRefresh(code, { targetNumber: to, fromNumber: from, type });
    onClassStateChanged(code);

    res.status(201).json({
      ok: true,
      message: result.message,
      gainedApple: result.gainedApple,
      gainedHappiness: result.gainedHappiness,
      levelUp: afterStage > beforeStage ? getTreeStage(afterTotal).current : null,
      view: store.getStudentView(code, from)
    });
  });

  // 학생: 화해하기 / 따뜻한 답장
  app.post('/api/student/:code/messages/:messageId/reconcile', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { messageId } = req.params;
    const { studentNumber, replyText } = req.body || {};
    const classroom = await loadClass(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    if (classroom.frozen) {
      return res.status(403).json({ error: '선생님이 잠시 활동을 멈춰두었어요.' });
    }

    if (replyText) {
      const filterResult = checkProfanity(replyText, classroom.customBadWords);
      if (filterResult.blocked) {
        const warnResult = store.recordWarning(code, {
          studentNumber: Number(studentNumber),
          context: 'reply',
          originalText: replyText,
          maskedText: filterResult.maskedText,
          matchedWords: filterResult.matchedWords
        });
        onTeacherUpdate(code);
        onTeacherWarning(code, warnResult.warning);
        return res.status(422).json({
          error: '답장에도 바르고 고운 말을 사용해 주세요!',
          profanity: true,
          matchedWords: filterResult.matchedWords,
          suggestion: filterResult.suggestion,
          warningCount: warnResult.student.warningCount,
          autoMuted: warnResult.autoMuted
        });
      }
    }

    const beforeTotal = classroom.classPoints.applePoints + classroom.classPoints.happinessPoints;
    const beforeStage = getTreeStage(beforeTotal).current.level;

    const result = store.reconcileMessage(code, messageId, Number(studentNumber), replyText);
    if (!result) return res.status(404).json({ error: '메시지를 찾을 수 없거나 권한이 없습니다.' });

    const afterTotal = result.classroom.classPoints.applePoints + result.classroom.classPoints.happinessPoints;
    const afterStage = getTreeStage(afterTotal).current.level;

    if (!result.alreadyReconciled) {
      onMapEffect(code, {
        kind: 'reconcile',
        fromNumber: result.message.fromNumber,
        toNumber: result.message.toNumber,
        levelUp: afterStage > beforeStage ? getTreeStage(afterTotal).current : null
      });
      onMessagesRefresh(code, {
        targetNumber: result.message.fromNumber,
        fromNumber: result.message.toNumber,
        type: 'reconcile'
      });
      onClassStateChanged(code);
    }

    res.json({
      ok: true,
      message: result.message,
      levelUp: afterStage > beforeStage ? getTreeStage(afterTotal).current : null,
      view: store.getStudentView(code, Number(studentNumber))
    });
  });

  // 교사 인증 헬퍼 (교사 계정 토큰 소유자 OR 학급 PIN 모두 지원)
  async function verifyTeacher(req, res) {
    const code = String(req.params.code || req.body?.code || '').toUpperCase();
    const pin = String(req.headers['x-teacher-pin'] || req.body?.teacherPin || '').trim();
    const token = String(req.headers['x-teacher-token'] || req.body?.teacherToken || '').trim();
    const classroom = await loadClass(code);
    if (!classroom) {
      res.status(404).json({ error: '해당 학급 코드를 찾을 수 없습니다.' });
      return null;
    }

    const tokenUser = verifyTeacherToken(token);
    if (tokenUser && classroom.ownerUsername && classroom.ownerUsername === tokenUser) {
      return classroom;
    }
    if (pin && classroom.teacherPin === pin) {
      return classroom;
    }
    res.status(401).json({ error: '교사 비밀번호(PIN) 또는 계정 권한이 올바르지 않습니다.' });
    return null;
  }

  app.post('/api/teacher/login', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.get('/api/teacher/:code/dashboard', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;

    const onlineNumbers = await getOnlineStudentNumbersAsync(classroom.code);
    const clientVersion = Number(req.query.v || 0);
    if (clientVersion > 0 && clientVersion === (classroom.version || 1)) {
      return res.json({
        unchanged: true,
        version: classroom.version || 1,
        onlineNumbers
      });
    }
    res.json(store.getTeacherView(classroom.code, onlineNumbers));
  });

  app.post('/api/teacher/:code/mute', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    const { studentNumber, muted } = req.body || {};
    store.toggleMuteStudent(classroom.code, Number(studentNumber), Boolean(muted));
    onStudentModeration(classroom.code, { studentNumber: Number(studentNumber), muted: Boolean(muted) });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.post('/api/teacher/:code/reset-warnings', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    const { studentNumber } = req.body || {};
    store.resetStudentWarnings(classroom.code, Number(studentNumber));
    onStudentModeration(classroom.code, { studentNumber: Number(studentNumber), muted: false, warningReset: true });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.post('/api/teacher/:code/freeze', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.toggleFreeze(classroom.code, Boolean(req.body?.frozen));
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.post('/api/teacher/:code/bad-words', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.updateCustomBadWords(classroom.code, req.body?.words || []);
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.post('/api/teacher/:code/messages/:messageId/hide', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.toggleHideMessage(classroom.code, req.params.messageId, Boolean(req.body?.hidden));
    onMessagesRefresh(classroom.code, { moderated: true });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.post('/api/teacher/:code/theme', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    const updated = store.setTheme(classroom.code, req.body?.theme);
    if (!updated) return res.status(400).json({ error: '지원하지 않는 테마입니다.' });
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code)));
  });

  app.post('/api/teacher/:code/gift', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    const { targetNumber, pointType, amount, message } = req.body || {};

    const beforeTotal = classroom.classPoints.applePoints + classroom.classPoints.happinessPoints;
    const beforeStage = getTreeStage(beforeTotal).current.level;

    const result = store.sendTeacherGift(classroom.code, { targetNumber, pointType, amount, message });
    if (!result) return res.status(400).json({ error: '올바른 선물 대상을 선택해 주세요.' });

    const afterTotal = result.classroom.classPoints.applePoints + result.classroom.classPoints.happinessPoints;
    const afterStage = getTreeStage(afterTotal).current.level;

    onMapEffect(classroom.code, {
      kind: 'gift',
      targetNumber: result.gift.targetNumber,
      levelUp: afterStage > beforeStage ? getTreeStage(afterTotal).current : null
    });
    onTeacherGift(classroom.code, result.gift);
    onClassStateChanged(classroom.code);

    res.status(201).json({
      ok: true,
      gift: result.gift,
      dashboard: store.getTeacherView(classroom.code, await getOnlineStudentNumbersAsync(classroom.code))
    });
  });

  return app;
}
