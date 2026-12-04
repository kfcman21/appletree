import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { store } from './store.js';
import { checkProfanity } from '../shared/profanityFilter.js';
import { checkDuplicateChat } from '../shared/duplicateRule.js';
import { MAP_CONFIG } from '../shared/gameConfig.js';
import {
  computeSpawnPoint,
  createExpressApp,
  getOnlineStudentNumbers,
  getRoomPlayersList,
  getRoomPlayersMap
} from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;

let io;

// 2,000명 동시 접속 시 교사 업데이트 디바운스 (학급당 400ms당 최대 1회)
const teacherUpdateTimers = new Map();
function emitTeacherUpdate(code) {
  const upper = String(code).toUpperCase();
  if (!io || teacherUpdateTimers.has(upper)) return;
  teacherUpdateTimers.set(
    upper,
    setTimeout(() => {
      teacherUpdateTimers.delete(upper);
      const room = io.sockets.adapter.rooms.get(`teacher:${upper}`);
      if (!room || room.size === 0) return;
      const teacherData = store.getTeacherView(upper, getOnlineStudentNumbers(upper));
      if (teacherData) {
        io.to(`teacher:${upper}`).emit('teacher:update', teacherData);
      }
    }, 400)
  );
}

function broadcastRoomPlayers(code) {
  const upper = String(code).toUpperCase();
  if (io) {
    io.to(`class:${upper}`).emit('players:update', getRoomPlayersList(upper));
  }
  emitTeacherUpdate(upper);
}

// 2,000명 동시 이동 시 100ms 틱 배칭 (패킷 수 90% 절감!)
// Map<classCode, Map<studentNumber, DeltaPayload>>
const dirtyMovesByClass = new Map();

const app = createExpressApp({
  onTeacherUpdate: (code) => emitTeacherUpdate(code),
  onClassStateChanged: (code) => {
    const upper = String(code).toUpperCase();
    const classroom = store.getClassroom(upper);
    if (!classroom) return;
    io?.to(`class:${upper}`).emit('class:state-changed', {
      classPoints: classroom.classPoints,
      frozen: classroom.frozen,
      theme: classroom.theme || 'spring',
      version: classroom.version || 1,
      customBadWords: classroom.customBadWords
    });
    emitTeacherUpdate(upper);
  },
  onMapEffect: (code, payload) => {
    io?.to(`class:${String(code).toUpperCase()}`).emit('map:effect', payload);
  },
  onMessagesRefresh: (code, payload) => {
    const upper = String(code).toUpperCase();
    io?.to(`class:${upper}`).emit('messages:refresh', payload);
    io?.to(`class:${upper}`).emit('players:update', getRoomPlayersList(upper));
  },
  onTeacherWarning: (code, warning) => {
    io?.to(`teacher:${String(code).toUpperCase()}`).emit('teacher:warning-alert', warning);
  },
  onStudentModeration: (code, payload) => {
    io?.to(`class:${String(code).toUpperCase()}`).emit('student:moderation', payload);
  },
  onChatBroadcast: (code, chatEntry) => {
    io?.to(`class:${String(code).toUpperCase()}`).emit('chat:new', chatEntry);
  },
  onEmoteBroadcast: (code, payload) => {
    io?.to(`class:${String(code).toUpperCase()}`).emit('player:emote', payload);
  },
  onTeacherGift: (code, gift) => {
    io?.to(`class:${String(code).toUpperCase()}`).emit('teacher:gift', gift);
  }
});

// 정적 파일 캐싱 최적화 (해시된 assets는 1년 브라우저 캐싱 → 2,000명 동시 진입 시 서버 부하 대폭 감소!)
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(
    '/assets',
    express.static(path.join(distPath, 'assets'), {
      maxAge: '365d',
      immutable: true
    })
  );
  app.use(express.static(distPath, { maxAge: '5m' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const httpServer = http.createServer(app);
// 2,000명 동시 연결 대비 HTTP Keep-Alive 및 소켓 백로그 튜닝
httpServer.keepAliveTimeout = 65_000;
httpServer.headersTimeout = 66_000;
httpServer.maxRequestsPerSocket = 0;

io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 16_384,
  perMessageDeflate: false,
  pingInterval: 25_000,
  pingTimeout: 20_000
});

// 100ms 틱마다 변경된 캐릭터 위치만 학급별 1개 패킷으로 배치 브로드캐스트
setInterval(() => {
  if (dirtyMovesByClass.size === 0) return;
  for (const [code, changes] of dirtyMovesByClass.entries()) {
    if (changes.size > 0) {
      io.to(`class:${code}`).emit('players:delta', Array.from(changes.values()));
    }
  }
  dirtyMovesByClass.clear();
}, 100);

io.on('connection', (socket) => {
  socket.on('student:join-map', async ({ code, studentNumber, avatar }) => {
    const upper = String(code || '').toUpperCase();
    const classroom = await store.ensureClassLoaded(upper);
    if (!classroom) return;

    const num = Number(studentNumber);
    socket.data = { role: 'student', code: upper, studentNumber: num };
    socket.join(`class:${upper}`);

    const spawn = computeSpawnPoint(num);
    const roomMap = getRoomPlayersMap(upper);
    roomMap.set(num, {
      socketId: socket.id,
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
    });

    broadcastRoomPlayers(upper);
  });

  socket.on('student:move', ({ x, y, facing, walking }) => {
    const { code, studentNumber } = socket.data || {};
    if (!code) return;
    const player = getRoomPlayersMap(code).get(studentNumber);
    if (!player) return;

    player.x = Math.max(60, Math.min(MAP_CONFIG.width - 60, Math.round(Number(x) || player.x)));
    player.y = Math.max(60, Math.min(MAP_CONFIG.height - 60, Math.round(Number(y) || player.y)));
    player.facing = facing || player.facing;
    player.walking = Boolean(walking);
    player.lastHeartbeatAt = Date.now();

    if (!dirtyMovesByClass.has(code)) {
      dirtyMovesByClass.set(code, new Map());
    }
    dirtyMovesByClass.get(code).set(studentNumber, {
      studentNumber: player.studentNumber,
      x: player.x,
      y: player.y,
      facing: player.facing,
      walking: player.walking
    });
  });

  socket.on('student:avatar', ({ avatar }) => {
    const { code, studentNumber } = socket.data || {};
    if (!code) return;
    const player = getRoomPlayersMap(code).get(studentNumber);
    if (player && avatar) {
      player.avatar = avatar;
      store.registerStudent(code, studentNumber, avatar);
      broadcastRoomPlayers(code);
    }
  });

  socket.on('student:emote', ({ emote }) => {
    const { code, studentNumber } = socket.data || {};
    if (!code) return;
    const player = getRoomPlayersMap(code).get(studentNumber);
    if (!player) return;
    player.emote = String(emote || '').slice(0, 6);
    player.emoteExpiresAt = Date.now() + 3500;
    io.to(`class:${code}`).emit('player:emote', {
      studentNumber: player.studentNumber,
      emote: player.emote,
      expiresAt: player.emoteExpiresAt
    });
  });

  socket.on('student:chat', async ({ text }, ack) => {
    const { code, studentNumber } = socket.data || {};
    if (!code) return;
    const classroom = await store.ensureClassLoaded(code);
    if (!classroom) return;

    if (classroom.frozen) {
      return ack?.({ ok: false, error: '선생님이 잠시 활동을 멈춰두었어요.' });
    }
    if (classroom.mutedStudents[String(studentNumber)]) {
      return ack?.({
        ok: false,
        muted: true,
        error: '고운 말 사용 경고로 채팅이 잠시 제한되었어요. 선생님께 말씀드려 주세요.'
      });
    }

    const cleanText = String(text || '').trim().slice(0, 120);
    if (!cleanText) return ack?.({ ok: false, error: '메시지를 입력해 주세요.' });

    const dupChat = checkDuplicateChat(classroom.chatLogs, studentNumber, cleanText);
    if (dupChat.isDuplicate) {
      return ack?.({ ok: false, duplicate: true, error: dupChat.message });
    }

    const filterResult = checkProfanity(cleanText, classroom.customBadWords);
    if (filterResult.blocked) {
      const warnResult = store.recordWarning(code, {
        studentNumber,
        context: 'chat',
        originalText: cleanText,
        maskedText: filterResult.maskedText,
        matchedWords: filterResult.matchedWords
      });
      emitTeacherUpdate(code);
      io.to(`teacher:${code}`).emit('teacher:warning-alert', warnResult.warning);
      return ack?.({
        ok: false,
        profanity: true,
        matchedWords: filterResult.matchedWords,
        suggestion: filterResult.suggestion,
        warningCount: warnResult.student.warningCount,
        autoMuted: warnResult.autoMuted
      });
    }

    const chatEntry = store.addChatLog(code, studentNumber, cleanText);
    const player = getRoomPlayersMap(code).get(studentNumber);
    if (player) {
      player.chatText = cleanText;
      player.chatExpiresAt = Date.now() + 6000;
    }

    io.to(`class:${code}`).emit('chat:new', chatEntry);
    emitTeacherUpdate(code);
    ack?.({ ok: true, chat: chatEntry });
  });

  socket.on('teacher:join', async ({ code, teacherPin }) => {
    const upper = String(code || '').toUpperCase();
    const classroom = await store.ensureClassLoaded(upper);
    if (!classroom || classroom.teacherPin !== String(teacherPin || '').trim()) return;
    socket.data = { role: 'teacher', code: upper };
    socket.join(`teacher:${upper}`);
    socket.emit('teacher:update', store.getTeacherView(upper, getOnlineStudentNumbers(upper)));
  });

  socket.on('disconnect', () => {
    const { role, code, studentNumber } = socket.data || {};
    if (role === 'student' && code) {
      const roomMap = getRoomPlayersMap(code);
      const current = roomMap.get(studentNumber);
      if (current && current.socketId === socket.id) {
        roomMap.delete(studentNumber);
        broadcastRoomPlayers(code);
      }
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`🍎 AppleTree 서버가 http://localhost:${PORT} 에서 실행 중입니다. (High-Concurrency Mode)`);
});
