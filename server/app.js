import express from 'express';
import cors from 'cors';
import { store } from './store.js';
import { checkProfanity } from '../shared/profanityFilter.js';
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
    if (!p.socketId && now - (p.lastHeartbeatAt || 0) > 18_000) {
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

export function getRoomPlayersList(code) {
  pruneStalePlayers(code);
  const map = roomPlayersByNum.get(String(code).toUpperCase());
  if (!map) return [];
  const list = [];
  for (const p of map.values()) {
    list.push({
      studentNumber: p.studentNumber,
      avatar: p.avatar,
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

  // 교사: 새 학급 생성
  app.post('/api/classrooms', (req, res) => {
    const ip = req.ip || 'global';
    if (!checkRateLimit(`create:${ip}`, 30, 60_000)) {
      return res.status(429).json({ error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
    }
    const { name, studentCount, teacherPin, customCode } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: '학급 이름을 입력해 주세요.' });
    }
    if (!teacherPin || String(teacherPin).trim().length < 4) {
      return res.status(400).json({ error: '교사 비밀번호(PIN)는 4자리 이상 입력해 주세요.' });
    }
    const classroom = store.createClassroom({ name, studentCount, teacherPin, customCode });
    res.status(201).json({
      code: classroom.code,
      name: classroom.name,
      studentCount: classroom.studentCount
    });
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
    const view = store.getStudentView(classroom.code, num);
    onTeacherUpdate(classroom.code);
    res.json(view);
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
      players = await store.syncDistributedPresence(code, playerObj);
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

  // 교사 인증 헬퍼
  async function verifyTeacher(req, res) {
    const code = String(req.params.code || req.body?.code || '').toUpperCase();
    const pin = String(req.headers['x-teacher-pin'] || req.body?.teacherPin || '').trim();
    const classroom = await loadClass(code);
    if (!classroom) {
      res.status(404).json({ error: '해당 학급 코드를 찾을 수 없습니다.' });
      return null;
    }
    if (classroom.teacherPin !== pin) {
      res.status(401).json({ error: '교사 비밀번호(PIN)가 올바르지 않습니다.' });
      return null;
    }
    return classroom;
  }

  app.post('/api/teacher/login', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.get('/api/teacher/:code/dashboard', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;

    const onlineNumbers = getOnlineStudentNumbers(classroom.code);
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
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/reset-warnings', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    const { studentNumber } = req.body || {};
    store.resetStudentWarnings(classroom.code, Number(studentNumber));
    onStudentModeration(classroom.code, { studentNumber: Number(studentNumber), muted: false, warningReset: true });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/freeze', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.toggleFreeze(classroom.code, Boolean(req.body?.frozen));
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/bad-words', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.updateCustomBadWords(classroom.code, req.body?.words || []);
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/messages/:messageId/hide', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    store.toggleHideMessage(classroom.code, req.params.messageId, Boolean(req.body?.hidden));
    onMessagesRefresh(classroom.code, { moderated: true });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/theme', async (req, res) => {
    const classroom = await verifyTeacher(req, res);
    if (!classroom) return;
    const updated = store.setTheme(classroom.code, req.body?.theme);
    if (!updated) return res.status(400).json({ error: '지원하지 않는 테마입니다.' });
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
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
      dashboard: store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code))
    });
  });

  return app;
}
