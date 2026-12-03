import express from 'express';
import cors from 'cors';
import { store } from './store.js';
import { checkProfanity } from '../shared/profanityFilter.js';
import { getTreeStage, MAP_CONFIG } from '../shared/gameConfig.js';

// 실시간 접속자 맵 (Socket.IO + HTTP Heartbeat 공용)
// Map<classCode, Map<studentNumber, PlayerState>>
const roomPlayersByNum = new Map();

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
    // Socket.IO 연결이 없는 HTTP 폴링 유저는 15초 무응답 시 오프라인 처리
    if (!p.socketId && now - (p.lastHeartbeatAt || 0) > 15_000) {
      map.delete(num);
    }
  }
}

export function getOnlineStudentNumbers(code) {
  pruneStalePlayers(code);
  return Array.from(getRoomPlayersMap(code).keys())
    .map(Number)
    .sort((a, b) => a - b);
}

export function getRoomPlayersList(code) {
  pruneStalePlayers(code);
  return Array.from(getRoomPlayersMap(code).values());
}

export function computeSpawnPoint(studentNumber) {
  const num = Number(studentNumber) || 1;
  const angle = ((num * 137.5) % 360) * (Math.PI / 180);
  const spawnDist = 175 + (num % 4) * 28;
  return {
    x: Math.max(120, Math.min(MAP_CONFIG.width - 120, Math.round(MAP_CONFIG.tree.x + Math.cos(angle) * spawnDist))),
    y: Math.max(120, Math.min(MAP_CONFIG.height - 120, Math.round(MAP_CONFIG.tree.y + 60 + Math.sin(angle) * spawnDist * 0.7)))
  };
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
  app.use(cors());
  app.use(express.json());

  // 외부 KV가 구성된 경우 요청 전 동기화
  app.use('/api', async (_req, _res, next) => {
    await store.syncFromRemote();
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'appletree', serverless: Boolean(process.env.VERCEL) });
  });

  app.get('/api/classrooms/demo', (_req, res) => {
    const demo = store.getClassroom('APPLE1');
    res.json({
      demo: demo ? { code: demo.code, name: demo.name, studentCount: demo.studentCount } : null
    });
  });

  // 교사: 새 학급 생성
  app.post('/api/classrooms', (req, res) => {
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
  app.post('/api/student/join', (req, res) => {
    const { code, studentNumber, avatar } = req.body || {};
    const classroom = store.getClassroom(code);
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

  // 학생: 최신 상태 동기화
  app.get('/api/student/:code/:studentNumber', (req, res) => {
    const { code, studentNumber } = req.params;
    const view = store.getStudentView(code, Number(studentNumber));
    if (!view) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });
    res.json(view);
  });

  // 학생: Vercel Serverless 등 WebSocket 미지원 환경을 위한 실시간 동기화(Heartbeat)
  app.post('/api/student/:code/heartbeat', (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const classroom = store.getClassroom(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    const { studentNumber, avatar, x, y, facing, walking } = req.body || {};
    const num = Number(studentNumber);
    if (!Number.isInteger(num) || num < 1 || num > classroom.studentCount) {
      return res.status(400).json({ error: '올바른 학생 번호가 아닙니다.' });
    }

    const map = getRoomPlayersMap(code);
    const existing = map.get(num);
    const spawn = computeSpawnPoint(num);

    map.set(num, {
      socketId: existing?.socketId || null,
      studentNumber: num,
      avatar: avatar || existing?.avatar || 'apple',
      x: Number.isFinite(Number(x)) ? Math.max(60, Math.min(MAP_CONFIG.width - 60, Number(x))) : existing?.x ?? spawn.x,
      y: Number.isFinite(Number(y)) ? Math.max(60, Math.min(MAP_CONFIG.height - 60, Number(y))) : existing?.y ?? spawn.y,
      facing: facing || existing?.facing || 'down',
      walking: Boolean(walking),
      chatText: existing?.chatText || '',
      chatExpiresAt: existing?.chatExpiresAt || 0,
      emote: existing?.emote || '',
      emoteExpiresAt: existing?.emoteExpiresAt || 0,
      lastHeartbeatAt: Date.now()
    });

    res.json({
      players: getRoomPlayersList(code),
      view: store.getStudentView(code, num)
    });
  });

  // 학생: REST 광장 채팅 (Serverless 호환)
  app.post('/api/student/:code/chat', (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { studentNumber, text } = req.body || {};
    const classroom = store.getClassroom(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    const num = Number(studentNumber);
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
    res.status(201).json({ ok: true, chat: chatEntry });
  });

  // 학생: REST 이모티콘 (Serverless 호환)
  app.post('/api/student/:code/emote', (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { studentNumber, emote } = req.body || {};
    const num = Number(studentNumber);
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

  // 학생: 감정 편지 보내기
  app.post('/api/student/:code/messages', (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { fromNumber, toNumber, type, tag, content, isPublic } = req.body || {};
    const classroom = store.getClassroom(code);
    if (!classroom) return res.status(404).json({ error: '학급을 찾을 수 없습니다.' });

    if (classroom.frozen) {
      return res.status(403).json({ error: '선생님이 잠시 활동을 멈춰두었어요. 안내를 기다려 주세요!' });
    }
    if (classroom.mutedStudents[String(fromNumber)]) {
      return res.status(403).json({
        error: '고운 말 사용 경고로 메시지 전송이 잠시 제한되었어요. 선생님께 말씀드려 주세요.',
        muted: true
      });
    }

    const from = Number(fromNumber);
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
  app.post('/api/student/:code/messages/:messageId/reconcile', (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const { messageId } = req.params;
    const { studentNumber, replyText } = req.body || {};
    const classroom = store.getClassroom(code);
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

  // 교사 인증 미들웨어 헬퍼
  function verifyTeacher(req, res) {
    const code = String(req.params.code || req.body?.code || '').toUpperCase();
    const pin = String(req.headers['x-teacher-pin'] || req.body?.teacherPin || '').trim();
    const classroom = store.getClassroom(code);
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

  app.post('/api/teacher/login', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.get('/api/teacher/:code/dashboard', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/mute', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    const { studentNumber, muted } = req.body || {};
    store.toggleMuteStudent(classroom.code, Number(studentNumber), Boolean(muted));
    onStudentModeration(classroom.code, { studentNumber: Number(studentNumber), muted: Boolean(muted) });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/reset-warnings', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    const { studentNumber } = req.body || {};
    store.resetStudentWarnings(classroom.code, Number(studentNumber));
    onStudentModeration(classroom.code, { studentNumber: Number(studentNumber), muted: false, warningReset: true });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/freeze', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    store.toggleFreeze(classroom.code, Boolean(req.body?.frozen));
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/bad-words', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    store.updateCustomBadWords(classroom.code, req.body?.words || []);
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/messages/:messageId/hide', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    store.toggleHideMessage(classroom.code, req.params.messageId, Boolean(req.body?.hidden));
    onMessagesRefresh(classroom.code, { moderated: true });
    onTeacherUpdate(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/theme', (req, res) => {
    const classroom = verifyTeacher(req, res);
    if (!classroom) return;
    const updated = store.setTheme(classroom.code, req.body?.theme);
    if (!updated) return res.status(400).json({ error: '지원하지 않는 테마입니다.' });
    onClassStateChanged(classroom.code);
    res.json(store.getTeacherView(classroom.code, getOnlineStudentNumbers(classroom.code)));
  });

  app.post('/api/teacher/:code/gift', (req, res) => {
    const classroom = verifyTeacher(req, res);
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
