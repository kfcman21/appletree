import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'appletree-data') : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');

const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const KV_KEY = 'appletree:store:v1';

function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export function generateClassCode(existingCodes = new Set()) {
  const prefixes = ['APPLE', 'TREE', 'HAPPY', 'PEACE', 'FRUIT'];
  for (let i = 0; i < 30; i++) {
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const num = Math.floor(10 + Math.random() * 89);
    const code = `${prefix.slice(0, 4)}${num}`;
    if (!existingCodes.has(code)) return code;
  }
  return `CLS${Math.floor(100 + Math.random() * 900)}`;
}

function ensureStudentRecord(classroom, studentNumber, avatar = 'apple') {
  const key = String(studentNumber);
  if (!classroom.students[key]) {
    classroom.students[key] = {
      number: Number(studentNumber),
      avatar,
      applePoints: 0,
      happinessPoints: 0,
      warningCount: 0,
      sentCount: 0,
      receivedCount: 0,
      reconciledCount: 0,
      lastSeenAt: new Date().toISOString()
    };
  } else if (avatar) {
    classroom.students[key].avatar = avatar;
    classroom.students[key].lastSeenAt = new Date().toISOString();
  }
  return classroom.students[key];
}

function createSeedData() {
  const now = Date.now();
  const demoClass = {
    code: 'APPLE1',
    name: '5학년 2반 사과나무 (체험용)',
    teacherPin: '1234',
    studentCount: 25,
    theme: 'spring',
    frozen: false,
    customBadWords: [],
    mutedStudents: {},
    teacherGifts: [
      {
        id: 'gift_seed_1',
        targetNumber: 'all',
        pointType: 'happiness',
        amount: 10,
        message: '한 학기 동안 서로 배려하며 멋진 우리 반이 되어줘서 고마워요! 💛',
        createdAt: new Date(now - 3600_000 * 3).toISOString()
      }
    ],
    createdAt: new Date(now - 3600_000 * 5).toISOString(),
    classPoints: {
      applePoints: 45,
      happinessPoints: 65
    },
    students: {
      '1': { number: 1, avatar: 'apple', applePoints: 20, happinessPoints: 25, warningCount: 0, sentCount: 2, receivedCount: 1, reconciledCount: 1, lastSeenAt: new Date(now - 600_000).toISOString() },
      '3': { number: 3, avatar: 'rabbit', applePoints: 25, happinessPoints: 15, warningCount: 0, sentCount: 1, receivedCount: 2, reconciledCount: 1, lastSeenAt: new Date(now - 500_000).toISOString() },
      '7': { number: 7, avatar: 'chick', applePoints: 0, happinessPoints: 15, warningCount: 0, sentCount: 1, receivedCount: 1, reconciledCount: 0, lastSeenAt: new Date(now - 400_000).toISOString() },
      '12': { number: 12, avatar: 'fox', applePoints: 0, happinessPoints: 10, warningCount: 0, sentCount: 0, receivedCount: 1, reconciledCount: 0, lastSeenAt: new Date(now - 300_000).toISOString() }
    },
    messages: [
      {
        id: 'msg_seed_1',
        fromNumber: 1,
        toNumber: 3,
        type: 'thanks',
        tag: '도와줘서 고마워',
        content: '수학 모둠 활동 때 친절하게 설명해줘서 정말 고마웠어!',
        isPublic: true,
        status: 'sent',
        replyText: '',
        hiddenByTeacher: false,
        createdAt: new Date(now - 3600_000 * 2).toISOString(),
        reconciledAt: null
      },
      {
        id: 'msg_seed_2',
        fromNumber: 3,
        toNumber: 1,
        type: 'apology',
        tag: '말을 세게 해서 미안해',
        content: '지난주 피구 시간에 내가 흥분해서 말을 세게 했어. 정말 미안해! 다음엔 더 조심할게.',
        isPublic: false,
        status: 'reconciled',
        replyText: '말해줘서 고마워! 나도 괜찮아, 앞으로도 같이 재밌게 놀자!',
        hiddenByTeacher: false,
        createdAt: new Date(now - 3600_000 * 1.5).toISOString(),
        reconciledAt: new Date(now - 3600_000 * 1.2).toISOString()
      },
      {
        id: 'msg_seed_3',
        fromNumber: 7,
        toNumber: 12,
        type: 'thanks',
        tag: '웃게 해줘서 고마워',
        content: '힘들 때마다 재밌는 이야기로 웃게 해줘서 고마워! 겨울방학 잘 보내!',
        isPublic: true,
        status: 'sent',
        replyText: '',
        hiddenByTeacher: false,
        createdAt: new Date(now - 3600_000 * 1).toISOString(),
        reconciledAt: null
      }
    ],
    chatLogs: [
      {
        id: 'chat_seed_1',
        studentNumber: 1,
        text: '우리 반 사과나무에 꽃이 피었어! 🌸',
        createdAt: new Date(now - 3600_000 * 0.8).toISOString()
      }
    ],
    warnings: []
  };

  return {
    classrooms: {
      APPLE1: demoClass
    }
  };
}

class Store {
  constructor() {
    this.data = { classrooms: {} };
    this.remoteLoadedAt = 0;
    this.load();
  }

  hasRemoteKV() {
    return Boolean(KV_URL && KV_TOKEN);
  }

  async syncFromRemote(force = false) {
    if (!this.hasRemoteKV()) return;
    if (!force && Date.now() - this.remoteLoadedAt < 1500) return;
    try {
      const res = await fetch(`${KV_URL}/get/${encodeURIComponent(KV_KEY)}`, {
        headers: { Authorization: `Bearer ${KV_TOKEN}` }
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.result) {
        const parsed = typeof json.result === 'string' ? JSON.parse(json.result) : json.result;
        if (parsed?.classrooms) {
          this.data = parsed;
        }
      }
      this.remoteLoadedAt = Date.now();
    } catch (err) {
      console.error('[Store] KV sync error:', err.message);
    }
  }

  persistRemote() {
    if (!this.hasRemoteKV()) return;
    fetch(`${KV_URL}/set/${encodeURIComponent(KV_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${KV_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(this.data)
    }).catch((err) => {
      console.error('[Store] KV save error:', err.message);
    });
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        this.data = JSON.parse(raw);
        if (!this.data.classrooms) this.data.classrooms = {};
      } else {
        this.data = createSeedData();
        this.save();
      }
    } catch (err) {
      console.error('[Store] Failed to load store.json, using in-memory seed:', err.message);
      this.data = createSeedData();
    }
  }

  save() {
    this.persistRemote();
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[Store] Failed to save store.json:', err.message);
    }
  }

  getClassroom(code) {
    if (!code) return null;
    return this.data.classrooms[String(code).trim().toUpperCase()] || null;
  }

  createClassroom({ name, studentCount, teacherPin, customCode }) {
    const existing = new Set(Object.keys(this.data.classrooms));
    let code = customCode ? String(customCode).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    if (!code || code.length < 4 || existing.has(code)) {
      code = generateClassCode(existing);
    }
    const classroom = {
      code,
      name: String(name || '우리 반 사과나무').trim().slice(0, 40),
      teacherPin: String(teacherPin || '1234').trim().slice(0, 12),
      studentCount: Math.max(5, Math.min(50, Number(studentCount) || 25)),
      theme: 'spring',
      frozen: false,
      customBadWords: [],
      mutedStudents: {},
      teacherGifts: [],
      createdAt: new Date().toISOString(),
      classPoints: { applePoints: 0, happinessPoints: 0 },
      students: {},
      messages: [],
      chatLogs: [],
      warnings: []
    };
    this.data.classrooms[code] = classroom;
    this.save();
    return classroom;
  }

  registerStudent(code, studentNumber, avatar) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const student = ensureStudentRecord(classroom, studentNumber, avatar);
    this.save();
    return student;
  }

  addMessage(code, { fromNumber, toNumber, type, tag, content, isPublic }) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;

    const sender = ensureStudentRecord(classroom, fromNumber);
    const receiver = ensureStudentRecord(classroom, toNumber);
    const finalIsPublic = type === 'thanks' ? Boolean(isPublic) : false;

    const msg = {
      id: createId('msg'),
      fromNumber: Number(fromNumber),
      toNumber: Number(toNumber),
      type,
      tag: String(tag || '').slice(0, 40),
      content: String(content || '').trim().slice(0, 300),
      isPublic: finalIsPublic,
      status: 'sent',
      replyText: '',
      hiddenByTeacher: false,
      createdAt: new Date().toISOString(),
      reconciledAt: null
    };

    classroom.messages.unshift(msg);
    sender.sentCount += 1;
    receiver.receivedCount += 1;

    let gainedApple = 0;
    let gainedHappiness = 0;

    if (type === 'thanks') {
      gainedHappiness = 15;
      sender.happinessPoints += 15;
      receiver.happinessPoints += 15;
      classroom.classPoints.happinessPoints += 20;
    } else {
      gainedApple = 15;
      sender.applePoints += 15;
      classroom.classPoints.applePoints += 15;
    }

    this.save();
    return { message: msg, gainedApple, gainedHappiness, classroom };
  }

  reconcileMessage(code, messageId, studentNumber, replyText = '') {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;

    const msg = classroom.messages.find((m) => m.id === messageId);
    if (!msg) return null;
    if (Number(msg.toNumber) !== Number(studentNumber)) return null;
    if (msg.status === 'reconciled') return { message: msg, alreadyReconciled: true, classroom };

    msg.status = 'reconciled';
    msg.replyText = String(replyText || '마음 전해줘서 고마워! 앞으로도 잘 지내자 🍎').trim().slice(0, 200);
    msg.reconciledAt = new Date().toISOString();

    const sender = ensureStudentRecord(classroom, msg.fromNumber);
    const receiver = ensureStudentRecord(classroom, msg.toNumber);

    if (msg.type === 'thanks') {
      sender.happinessPoints += 10;
      receiver.happinessPoints += 10;
      classroom.classPoints.happinessPoints += 15;
    } else {
      sender.applePoints += 20;
      sender.happinessPoints += 10;
      sender.reconciledCount += 1;

      receiver.applePoints += 20;
      receiver.happinessPoints += 10;
      receiver.reconciledCount += 1;

      classroom.classPoints.applePoints += 25;
      classroom.classPoints.happinessPoints += 15;
    }

    this.save();
    return { message: msg, alreadyReconciled: false, classroom };
  }

  addChatLog(code, studentNumber, text) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    ensureStudentRecord(classroom, studentNumber);
    const entry = {
      id: createId('chat'),
      studentNumber: Number(studentNumber),
      text: String(text || '').trim().slice(0, 120),
      createdAt: new Date().toISOString()
    };
    classroom.chatLogs.unshift(entry);
    if (classroom.chatLogs.length > 200) {
      classroom.chatLogs = classroom.chatLogs.slice(0, 200);
    }
    this.save();
    return entry;
  }

  recordWarning(code, { studentNumber, context, originalText, maskedText, matchedWords }) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const student = ensureStudentRecord(classroom, studentNumber);
    student.warningCount += 1;

    let autoMuted = false;
    if (student.warningCount >= 3 && !classroom.mutedStudents[String(studentNumber)]) {
      classroom.mutedStudents[String(studentNumber)] = true;
      autoMuted = true;
    }

    const warning = {
      id: createId('warn'),
      studentNumber: Number(studentNumber),
      context,
      originalText: String(originalText || '').slice(0, 200),
      maskedText: String(maskedText || '').slice(0, 200),
      matchedWords,
      warningCountAfter: student.warningCount,
      autoMuted,
      createdAt: new Date().toISOString()
    };

    classroom.warnings.unshift(warning);
    if (classroom.warnings.length > 300) {
      classroom.warnings = classroom.warnings.slice(0, 300);
    }
    this.save();
    return { warning, student, autoMuted };
  }

  toggleMuteStudent(code, studentNumber, muted) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const key = String(studentNumber);
    if (muted) {
      classroom.mutedStudents[key] = true;
    } else {
      delete classroom.mutedStudents[key];
    }
    this.save();
    return classroom;
  }

  resetStudentWarnings(code, studentNumber) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const student = ensureStudentRecord(classroom, studentNumber);
    student.warningCount = 0;
    delete classroom.mutedStudents[String(studentNumber)];
    this.save();
    return classroom;
  }

  toggleFreeze(code, frozen) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    classroom.frozen = Boolean(frozen);
    this.save();
    return classroom;
  }

  updateCustomBadWords(code, words) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    classroom.customBadWords = Array.from(
      new Set(
        (Array.isArray(words) ? words : [])
          .map((w) => String(w || '').trim())
          .filter((w) => w.length >= 1 && w.length <= 20)
      )
    );
    this.save();
    return classroom;
  }

  toggleHideMessage(code, messageId, hidden) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const msg = classroom.messages.find((m) => m.id === messageId);
    if (!msg) return null;
    msg.hiddenByTeacher = Boolean(hidden);
    this.save();
    return msg;
  }

  setTheme(code, theme) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const allowed = ['spring', 'autumn', 'winter', 'night'];
    if (!allowed.includes(theme)) return null;
    classroom.theme = theme;
    this.save();
    return classroom;
  }

  sendTeacherGift(code, { targetNumber, pointType, amount, message }) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    if (!Array.isArray(classroom.teacherGifts)) classroom.teacherGifts = [];

    const pts = Math.max(5, Math.min(50, Number(amount) || 10));
    const kind = pointType === 'apple' ? 'apple' : 'happiness';
    const isAll = targetNumber === 'all';
    const targetNum = isAll ? 'all' : Number(targetNumber);

    if (!isAll && (!Number.isInteger(targetNum) || targetNum < 1 || targetNum > classroom.studentCount)) {
      return null;
    }

    if (isAll) {
      for (let n = 1; n <= classroom.studentCount; n++) {
        const st = ensureStudentRecord(classroom, n);
        if (kind === 'apple') st.applePoints += pts;
        else st.happinessPoints += pts;
      }
      if (kind === 'apple') classroom.classPoints.applePoints += pts * 2;
      else classroom.classPoints.happinessPoints += pts * 2;
    } else {
      const st = ensureStudentRecord(classroom, targetNum);
      if (kind === 'apple') {
        st.applePoints += pts;
        classroom.classPoints.applePoints += pts;
      } else {
        st.happinessPoints += pts;
        classroom.classPoints.happinessPoints += pts;
      }
    }

    const gift = {
      id: createId('gift'),
      targetNumber: targetNum,
      pointType: kind,
      amount: pts,
      message: String(message || '선생님이 보내는 따뜻한 칭찬 선물이에요! 🎁').trim().slice(0, 180),
      createdAt: new Date().toISOString()
    };

    classroom.teacherGifts.unshift(gift);
    if (classroom.teacherGifts.length > 100) {
      classroom.teacherGifts = classroom.teacherGifts.slice(0, 100);
    }
    this.save();
    return { gift, classroom };
  }

  getStudentView(code, studentNumber) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const num = Number(studentNumber);
    const me = ensureStudentRecord(classroom, num);

    const publicFruits = classroom.messages
      .filter((m) => !m.hiddenByTeacher && (m.isPublic || m.status === 'reconciled'))
      .map((m) => ({
        id: m.id,
        fromNumber: m.isPublic ? m.fromNumber : null,
        toNumber: m.isPublic ? m.toNumber : null,
        type: m.type,
        tag: m.tag,
        content: m.isPublic
          ? m.content
          : '우리 반 친구들이 진심으로 마음을 나누고 화해의 사과를 피웠어요 🍎',
        isReconciledFruit: !m.isPublic && m.status === 'reconciled',
        createdAt: m.reconciledAt || m.createdAt
      }));

    const inbox = classroom.messages.filter(
      (m) => !m.hiddenByTeacher && Number(m.toNumber) === num
    );
    const outbox = classroom.messages.filter(
      (m) => !m.hiddenByTeacher && Number(m.fromNumber) === num
    );

    const myTeacherGifts = (classroom.teacherGifts || []).filter(
      (g) => g.targetNumber === 'all' || Number(g.targetNumber) === num
    );

    return {
      code: classroom.code,
      name: classroom.name,
      studentCount: classroom.studentCount,
      theme: classroom.theme || 'spring',
      frozen: classroom.frozen,
      customBadWords: classroom.customBadWords,
      isMuted: Boolean(classroom.mutedStudents[String(num)]),
      classPoints: classroom.classPoints,
      me,
      publicFruits,
      inbox,
      outbox,
      teacherGifts: myTeacherGifts,
      recentChats: classroom.chatLogs.slice(0, 30).reverse()
    };
  }

  getTeacherView(code, onlineNumbers = []) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;

    const studentRoster = [];
    for (let n = 1; n <= classroom.studentCount; n++) {
      const rec = classroom.students[String(n)] || {
        number: n,
        avatar: 'apple',
        applePoints: 0,
        happinessPoints: 0,
        warningCount: 0,
        sentCount: 0,
        receivedCount: 0,
        reconciledCount: 0,
        lastSeenAt: null
      };
      studentRoster.push({
        ...rec,
        online: onlineNumbers.includes(n),
        muted: Boolean(classroom.mutedStudents[String(n)])
      });
    }

    return {
      code: classroom.code,
      name: classroom.name,
      studentCount: classroom.studentCount,
      theme: classroom.theme || 'spring',
      frozen: classroom.frozen,
      customBadWords: classroom.customBadWords,
      classPoints: classroom.classPoints,
      onlineNumbers,
      studentRoster,
      messages: classroom.messages,
      chatLogs: classroom.chatLogs,
      warnings: classroom.warnings,
      teacherGifts: classroom.teacherGifts || []
    };
  }
}

export const store = new Store();
