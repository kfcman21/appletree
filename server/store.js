import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'appletree-shards')
  : path.join(__dirname, 'data', 'classes');

const KV_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const KV_TTL_MS = 2000; // 학급당 인메모리 캐시 TTL (동시 2000명 시 Redis 과부하 방지)
const MAX_CACHED_CLASSES = 500;
const TEACHERS_FILE = path.join(DATA_DIR, '_teachers_registry.json');
const TOKEN_SECRET = process.env.TEACHER_TOKEN_SECRET || 'appletree-teacher-hmac-secret-2026';

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  try {
    const actual = crypto.scryptSync(String(password), salt, 32).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expectedHash, 'hex'));
  } catch {
    return false;
  }
}

export function createTeacherToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyTeacherToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!parsed?.u || Date.now() > parsed.exp) return null;
    return parsed.u;
  } catch {
    return null;
  }
}

function createId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export function generateClassCode(existingCodes = new Set()) {
  const prefixes = ['APPLE', 'TREE', 'HAPPY', 'PEACE', 'FRUIT'];
  for (let i = 0; i < 40; i++) {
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

function createDemoClassroom() {
  const now = Date.now();
  return {
    code: 'APPLE1',
    name: '5학년 2반 사과나무 (체험용)',
    ownerUsername: 'demo',
    teacherPin: '1234',
    studentCount: 25,
    theme: 'spring',
    version: 1,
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
    classPoints: { applePoints: 45, happinessPoints: 65 },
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
}

function safeCode(code) {
  return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

// 학급 단위 샤딩 + 비동기 디바운스 I/O + Upstash Redis 학급별 키 분할 스토어
class ShardedStore {
  constructor() {
    this.classrooms = new Map(); // code -> classroom
    this.teachers = new Map(); // username(lower) -> teacher account
    this.teachersLoadedAt = 0;
    this.kvLoadedAt = new Map(); // code -> timestamp
    this.dirtyTimers = new Map(); // code -> timeout
    this.pendingWrites = new Set(); // Promise tracking for serverless await
    this.inflightKv = new Map(); // code -> Promise (stampede 방지)
    this.initLocalDir();
  }

  // 공식 Upstash Redis REST 커맨드 실행 (UTF-8 한글·이모지·대용량 JSON 100% 무손실)
  async kvCommand(commandArgs) {
    if (!this.hasRemoteKV()) return null;
    try {
      const res = await fetch(KV_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${KV_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(commandArgs)
      });
      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        console.error(`[Store] KV command ${commandArgs[0]} failed (${res.status}):`, errTxt.slice(0, 160));
        return null;
      }
      const json = await res.json();
      return json?.result ?? null;
    } catch (err) {
      console.error(`[Store] KV command ${commandArgs[0]} error:`, err.message);
      return null;
    }
  }

  // Serverless 응답 전 모든 진행 중인 Redis/디스크 쓰기 완료 보장!
  async flushPendingWrites() {
    if (this.pendingWrites.size === 0) return;
    await Promise.allSettled(Array.from(this.pendingWrites));
  }

  trackWrite(promise) {
    this.pendingWrites.add(promise);
    promise.finally(() => this.pendingWrites.delete(promise));
    return promise;
  }

  seedDemoTeacher() {
    if (!this.teachers.has('demo')) {
      const { salt, hash } = hashPassword('1234');
      this.teachers.set('demo', {
        username: 'demo',
        displayName: '체험 선생님',
        schoolName: '사과나무 초등학교',
        passwordHash: hash,
        salt,
        classCodes: ['APPLE1'],
        createdAt: new Date().toISOString()
      });
    }
  }

  hasRemoteKV() {
    return Boolean(KV_URL && KV_TOKEN);
  }

  initLocalDir() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      // 기존 샤드 파일 로드
      const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json') && !f.startsWith('_teachers'));
      for (const f of files) {
        try {
          const raw = fs.readFileSync(path.join(DATA_DIR, f), 'utf-8');
          const cls = JSON.parse(raw);
          if (cls?.code) {
            if (!cls.version) cls.version = 1;
            this.classrooms.set(cls.code, cls);
          }
        } catch {
          // ignore malformed shard
        }
      }
      if (fs.existsSync(TEACHERS_FILE)) {
        try {
          const rawT = JSON.parse(fs.readFileSync(TEACHERS_FILE, 'utf-8'));
          for (const [k, v] of Object.entries(rawT || {})) {
            this.teachers.set(k, v);
          }
        } catch {
          // ignore
        }
      }
      this.seedDemoTeacher();
      if (!this.classrooms.has('APPLE1')) {
        const demo = createDemoClassroom();
        this.classrooms.set('APPLE1', demo);
        this.schedulePersist('APPLE1');
      }
    } catch {
      this.seedDemoTeacher();
      this.classrooms.set('APPLE1', createDemoClassroom());
    }
  }

  evictIfNeeded() {
    if (this.classrooms.size <= MAX_CACHED_CLASSES) return;
    for (const key of this.classrooms.keys()) {
      if (key !== 'APPLE1' && !this.dirtyTimers.has(key)) {
        this.classrooms.delete(key);
        this.kvLoadedAt.delete(key);
        if (this.classrooms.size <= MAX_CACHED_CLASSES) break;
      }
    }
  }

  // 학급 단위로만 원격 KV 동기화 (request coalescing으로 2000명 동시 요청 시 stampede 차단!)
  async ensureClassLoaded(rawCode, force = false) {
    const code = safeCode(rawCode);
    if (!code) return null;

    if (!this.hasRemoteKV()) {
      return this.classrooms.get(code) || null;
    }

    const lastLoad = this.kvLoadedAt.get(code) || 0;
    if (!force && this.classrooms.has(code) && Date.now() - lastLoad < KV_TTL_MS) {
      return this.classrooms.get(code);
    }

    if (this.inflightKv.has(code)) {
      return this.inflightKv.get(code);
    }

    const p = (async () => {
      try {
        const key = `appletree:class:${code}`;
        const rawVal = await this.kvCommand(['GET', key]);
        if (rawVal) {
          const parsed = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal;
          if (parsed?.code) {
            if (!parsed.version) parsed.version = 1;
            this.classrooms.set(code, parsed);
            this.evictIfNeeded();
          }
        } else if (code === 'APPLE1' && !this.classrooms.has('APPLE1')) {
          this.classrooms.set('APPLE1', createDemoClassroom());
        }
        this.kvLoadedAt.set(code, Date.now());
      } catch (err) {
        console.error(`[Store] KV read failed for ${code}:`, err.message);
      } finally {
        this.inflightKv.delete(code);
      }
      return this.classrooms.get(code) || null;
    })();

    this.inflightKv.set(code, p);
    return p;
  }

  // 비동기 디바운스 저장 (Serverless에서는 trackWrite로 응답 전 await 보장!)
  schedulePersist(rawCode, bumpVersion = true) {
    const code = safeCode(rawCode);
    const cls = this.classrooms.get(code);
    if (!cls) return;

    if (bumpVersion) {
      cls.version = (cls.version || 1) + 1;
    }

    const delay = IS_SERVERLESS ? 0 : 350;
    if (this.dirtyTimers.has(code)) {
      clearTimeout(this.dirtyTimers.get(code));
    }

    const flush = async () => {
      this.dirtyTimers.delete(code);
      const current = this.classrooms.get(code);
      if (!current) return;
      const serialized = JSON.stringify(current);

      if (this.hasRemoteKV()) {
        await this.kvCommand(['SET', `appletree:class:${code}`, serialized]);
        this.kvLoadedAt.set(code, Date.now());
      }

      try {
        await fsp.mkdir(DATA_DIR, { recursive: true });
        const target = path.join(DATA_DIR, `${code}.json`);
        const tmp = path.join(DATA_DIR, `${code}_${process.pid}_${Date.now()}.tmp`);
        await fsp.writeFile(tmp, serialized, 'utf-8');
        await fsp.rename(tmp, target);
      } catch {
        try {
          await fsp.writeFile(path.join(DATA_DIR, `${code}.json`), serialized, 'utf-8');
        } catch {
          // ignore readonly FS
        }
      }
    };

    if (delay === 0) {
      this.trackWrite(flush());
    } else {
      this.dirtyTimers.set(code, setTimeout(() => { this.trackWrite(flush()); }, delay));
    }
  }

  // Upstash Redis 기반 분산 프레즌스 (TTL 45초 유지로 깜빡임/로그아웃 현상 완벽 제거!)
  async syncDistributedPresence(rawCode, playerObj) {
    if (!this.hasRemoteKV()) return null;
    const code = safeCode(rawCode);
    const key = `appletree:presence:${code}`;
    try {
      const payload = JSON.stringify({ ...playerObj, ts: Date.now() });
      const res = await fetch(`${KV_URL}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${KV_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([
          ['HSET', key, String(playerObj.studentNumber), payload],
          ['EXPIRE', key, 120],
          ['HGETALL', key]
        ])
      });
      if (!res.ok) return null;
      const pipe = await res.json();
      const rawHash = pipe?.[2]?.result;
      return this.parsePresenceHash(rawHash);
    } catch {
      return null;
    }
  }

  // 교사 대시보드·마이페이지용 읽기 전용 분산 프레즌스 조회 (인스턴스 간 오프라인 깜빡임 제거!)
  async getDistributedPresence(rawCode) {
    if (!this.hasRemoteKV()) return null;
    const code = safeCode(rawCode);
    const key = `appletree:presence:${code}`;
    try {
      const res = await fetch(`${KV_URL}/hgetall/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${KV_TOKEN}` }
      });
      if (!res.ok) return null;
      const json = await res.json();
      return this.parsePresenceHash(json?.result);
    } catch {
      return null;
    }
  }

  // 학생 명시적 퇴장 시 Redis 프레즌스에서 즉시 제거
  async removeDistributedPresence(rawCode, studentNumber) {
    if (!this.hasRemoteKV()) return;
    const code = safeCode(rawCode);
    const key = `appletree:presence:${code}`;
    try {
      await fetch(`${KV_URL}/hdel/${encodeURIComponent(key)}/${encodeURIComponent(String(studentNumber))}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KV_TOKEN}` }
      });
    } catch {
      // ignore
    }
  }

  parsePresenceHash(rawHash) {
    if (!Array.isArray(rawHash)) return null;
    const now = Date.now();
    const players = [];
    for (let i = 0; i < rawHash.length; i += 2) {
      try {
        const item = JSON.parse(rawHash[i + 1]);
        // 45초 이내 활동이 있으면 안정적으로 온라인 유지 (깜빡임 방지)
        if (item && now - (item.ts || 0) < 45_000) {
          players.push(item);
        }
      } catch {
        // ignore
      }
    }
    return players;
  }

  getClassroom(code) {
    const clean = safeCode(code);
    if (!clean) return null;
    return this.classrooms.get(clean) || null;
  }

  getClassCount() {
    return this.classrooms.size;
  }

  createClassroom({ name, studentCount, teacherPin, customCode, ownerUsername, theme }) {
    const existing = new Set(this.classrooms.keys());
    let code = customCode ? safeCode(customCode) : '';
    if (!code || code.length < 4 || existing.has(code)) {
      code = generateClassCode(existing);
    }
    const allowedThemes = ['spring', 'autumn', 'winter', 'night'];
    const cleanOwner = ownerUsername ? String(ownerUsername).trim().toLowerCase() : null;
    const classroom = {
      code,
      name: String(name || '우리 반 사과나무').trim().slice(0, 40),
      ownerUsername: cleanOwner,
      teacherPin: String(teacherPin || '1234').trim().slice(0, 12),
      // 최대 200명까지 지원 (소규모 학급~학년 전체 행사방 대응)
      studentCount: Math.max(5, Math.min(200, Number(studentCount) || 25)),
      theme: allowedThemes.includes(theme) ? theme : 'spring',
      version: 1,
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
    this.classrooms.set(code, classroom);
    this.evictIfNeeded();
    this.schedulePersist(code, false);
    if (this.hasRemoteKV()) {
      this.trackWrite(this.kvCommand(['DEL', `appletree:presence:${code}`]));
    }

    if (cleanOwner && this.teachers.has(cleanOwner)) {
      const teacher = this.teachers.get(cleanOwner);
      if (!Array.isArray(teacher.classCodes)) teacher.classCodes = [];
      if (!teacher.classCodes.includes(code)) {
        teacher.classCodes.unshift(code);
        this.persistTeachers();
      }
    }
    return classroom;
  }

  async ensureTeachersLoaded(force = false) {
    if (!this.hasRemoteKV()) {
      this.seedDemoTeacher();
      return;
    }
    if (!force && Date.now() - this.teachersLoadedAt < 2500) return;
    try {
      const rawVal = await this.kvCommand(['GET', 'appletree:teachers:v1']);
      if (rawVal) {
        const parsed = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal;
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            this.teachers.set(k, v);
          }
        }
      }
      this.seedDemoTeacher();
      this.teachersLoadedAt = Date.now();
    } catch {
      this.seedDemoTeacher();
    }
  }

  persistTeachers() {
    const obj = Object.fromEntries(this.teachers.entries());
    const serialized = JSON.stringify(obj);

    const task = (async () => {
      if (this.hasRemoteKV()) {
        await this.kvCommand(['SET', 'appletree:teachers:v1', serialized]);
        this.teachersLoadedAt = Date.now();
      }
      try {
        await fsp.mkdir(DATA_DIR, { recursive: true });
        await fsp.writeFile(TEACHERS_FILE, serialized, 'utf-8');
      } catch {
        // ignore
      }
    })();

    return this.trackWrite(task);
  }

  registerTeacher({ username, password, displayName, schoolName }) {
    const cleanUser = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9가-힣_-]{3,20}$/.test(cleanUser)) {
      return { error: '아이디는 3~20자 영문, 숫자, 한글(-, _)로 입력해 주세요.' };
    }
    if (!password || String(password).length < 4) {
      return { error: '비밀번호는 4자 이상 입력해 주세요.' };
    }
    if (this.teachers.has(cleanUser)) {
      return { error: '이미 사용 중인 교사 아이디예요. 다른 아이디를 입력해 주세요.' };
    }

    const { salt, hash } = hashPassword(password);
    const teacher = {
      username: cleanUser,
      displayName: String(displayName || `${cleanUser} 선생님`).trim().slice(0, 30),
      schoolName: String(schoolName || '').trim().slice(0, 40),
      passwordHash: hash,
      salt,
      classCodes: [],
      createdAt: new Date().toISOString()
    };
    this.teachers.set(cleanUser, teacher);
    this.persistTeachers();
    return { teacher: this.toPublicTeacher(teacher) };
  }

  authenticateTeacher(username, password) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const teacher = this.teachers.get(cleanUser);
    if (!teacher) return null;
    if (!verifyPassword(password, teacher.salt, teacher.passwordHash)) return null;
    return this.toPublicTeacher(teacher);
  }

  getTeacherAccount(username) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const teacher = this.teachers.get(cleanUser);
    return teacher ? this.toPublicTeacher(teacher) : null;
  }

  toPublicTeacher(t) {
    return {
      username: t.username,
      displayName: t.displayName,
      schoolName: t.schoolName || '',
      classCodes: Array.isArray(t.classCodes) ? t.classCodes : [],
      createdAt: t.createdAt
    };
  }

  async getTeacherClassSummaries(username, getOnlineCountFn = () => 0) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const teacher = this.teachers.get(cleanUser);
    if (!teacher) return [];

    const codes = Array.isArray(teacher.classCodes) ? teacher.classCodes : [];
    const results = [];
    for (const code of codes) {
      const cls = await this.ensureClassLoaded(code);
      if (!cls) continue;
      const totalPts = (cls.classPoints?.applePoints || 0) + (cls.classPoints?.happinessPoints || 0);
      const onlineCount = await Promise.resolve(getOnlineCountFn(cls.code));
      results.push({
        code: cls.code,
        name: cls.name,
        studentCount: cls.studentCount,
        teacherPin: cls.teacherPin,
        theme: cls.theme || 'spring',
        frozen: Boolean(cls.frozen),
        onlineCount,
        messageCount: (cls.messages || []).length,
        warningCount: (cls.warnings || []).length,
        classPoints: cls.classPoints || { applePoints: 0, happinessPoints: 0 },
        totalPoints: totalPts,
        createdAt: cls.createdAt
      });
    }
    return results;
  }

  deleteClassroom(code, ownerUsername) {
    const cleanCode = safeCode(code);
    const cls = this.classrooms.get(cleanCode);
    if (!cls) return false;
    const cleanOwner = String(ownerUsername || '').trim().toLowerCase();
    if (cls.ownerUsername && cls.ownerUsername !== cleanOwner) return false;
    if (cleanCode === 'APPLE1') return false; // 기본 체험 학급 보호

    this.classrooms.delete(cleanCode);
    if (this.dirtyTimers.has(cleanCode)) {
      clearTimeout(this.dirtyTimers.get(cleanCode));
      this.dirtyTimers.delete(cleanCode);
    }
    if (this.teachers.has(cleanOwner)) {
      const t = this.teachers.get(cleanOwner);
      t.classCodes = (t.classCodes || []).filter((c) => c !== cleanCode);
      this.persistTeachers();
    }
    if (this.hasRemoteKV()) {
      this.trackWrite(this.kvCommand(['DEL', `appletree:class:${cleanCode}`, `appletree:presence:${cleanCode}`]));
    }
    fsp.unlink(path.join(DATA_DIR, `${cleanCode}.json`)).catch(() => {});
    return true;
  }

  // 학급 활동 데이터만 0으로 깨끗이 초기화 (학급 코드·이름·교사 소유권 유지)
  resetClassroomData(code) {
    const cleanCode = safeCode(code);
    const cls = this.classrooms.get(cleanCode);
    if (!cls) return null;
    cls.classPoints = { applePoints: 0, happinessPoints: 0 };
    cls.students = {};
    cls.messages = [];
    cls.chatLogs = [];
    cls.warnings = [];
    cls.teacherGifts = [];
    cls.mutedStudents = {};
    cls.frozen = false;
    this.schedulePersist(cleanCode, true);
    if (this.hasRemoteKV()) {
      this.trackWrite(this.kvCommand(['DEL', `appletree:presence:${cleanCode}`]));
    }
    return cls;
  }

  registerStudent(code, studentNumber, avatar) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const student = ensureStudentRecord(classroom, studentNumber, avatar);
    // 단순 학생 입장/아바타 등록은 학급 콘텐츠 버전을 올리지 않아 동시 입장 시 불필요한 view 재전송 방지
    this.schedulePersist(classroom.code, false);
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
    if (classroom.messages.length > 1000) {
      classroom.messages = classroom.messages.slice(0, 1000);
    }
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

    this.schedulePersist(classroom.code, true);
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

    this.schedulePersist(classroom.code, true);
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
    if (classroom.chatLogs.length > 120) {
      classroom.chatLogs = classroom.chatLogs.slice(0, 120);
    }
    this.schedulePersist(classroom.code, true);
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
    this.schedulePersist(classroom.code, true);
    return { warning, student, autoMuted };
  }

  toggleMuteStudent(code, studentNumber, muted) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const key = String(studentNumber);
    if (muted) classroom.mutedStudents[key] = true;
    else delete classroom.mutedStudents[key];
    this.schedulePersist(classroom.code, true);
    return classroom;
  }

  resetStudentWarnings(code, studentNumber) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const student = ensureStudentRecord(classroom, studentNumber);
    student.warningCount = 0;
    delete classroom.mutedStudents[String(studentNumber)];
    this.schedulePersist(classroom.code, true);
    return classroom;
  }

  toggleFreeze(code, frozen) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    classroom.frozen = Boolean(frozen);
    this.schedulePersist(classroom.code, true);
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
    this.schedulePersist(classroom.code, true);
    return classroom;
  }

  toggleHideMessage(code, messageId, hidden) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const msg = classroom.messages.find((m) => m.id === messageId);
    if (!msg) return null;
    msg.hiddenByTeacher = Boolean(hidden);
    this.schedulePersist(classroom.code, true);
    return msg;
  }

  setTheme(code, theme) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const allowed = ['spring', 'autumn', 'winter', 'night'];
    if (!allowed.includes(theme)) return null;
    classroom.theme = theme;
    this.schedulePersist(classroom.code, true);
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
    this.schedulePersist(classroom.code, true);
    return { gift, classroom };
  }

  getStudentView(code, studentNumber) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;
    const num = Number(studentNumber);
    const me = ensureStudentRecord(classroom, num);

    // 학생 자신과 관련된 편지만 노출 (다른 학생들끼리의 편지·내용·항목은 완전 비노출!)
    const inbox = classroom.messages
      .filter((m) => !m.hiddenByTeacher && Number(m.toNumber) === num)
      .slice(0, 80);
    const outbox = classroom.messages
      .filter((m) => !m.hiddenByTeacher && Number(m.fromNumber) === num)
      .slice(0, 80);
    const myTeacherGifts = (classroom.teacherGifts || [])
      .filter((g) => g.targetNumber === 'all' || Number(g.targetNumber) === num)
      .slice(0, 40);

    // 사과나무 열매 보기에도 나와 관련된 열매만 표시 (타인끼리의 편지는 비공개!)
    const publicFruits = classroom.messages
      .filter(
        (m) =>
          !m.hiddenByTeacher &&
          (Number(m.fromNumber) === num || Number(m.toNumber) === num) &&
          (m.isPublic || m.status === 'reconciled')
      )
      .slice(0, 80)
      .map((m) => ({
        id: m.id,
        fromNumber: m.fromNumber,
        toNumber: m.toNumber,
        type: m.type,
        tag: m.tag,
        content: m.content,
        isReconciledFruit: !m.isPublic && m.status === 'reconciled',
        createdAt: m.reconciledAt || m.createdAt
      }));

    // 나무 위 3D/2D 시각적 열매 개수(내용 없는 숫자만)
    const classFruitCount = classroom.messages.filter(
      (m) => !m.hiddenByTeacher && (m.isPublic || m.status === 'reconciled')
    ).length;

    // 내가 아직 마음을 보내지 않은 친구 번호 리스트 (1~studentCount 중 나 자신과 이미 보낸 친구 제외)
    const sentToSet = new Set(outbox.map((m) => Number(m.toNumber)));
    const myUnsentTargets = [];
    for (let n = 1; n <= classroom.studentCount; n++) {
      if (n !== num && !sentToSet.has(n)) {
        myUnsentTargets.push(n);
      }
    }

    return {
      code: classroom.code,
      name: classroom.name,
      studentCount: classroom.studentCount,
      theme: classroom.theme || 'spring',
      version: classroom.version || 1,
      frozen: classroom.frozen,
      customBadWords: classroom.customBadWords,
      isMuted: Boolean(classroom.mutedStudents[String(num)]),
      classPoints: classroom.classPoints,
      me,
      publicFruits,
      classFruitCount,
      inbox,
      outbox,
      teacherGifts: myTeacherGifts,
      myUnsentTargets
    };
  }

  getTeacherView(code, onlineNumbers = []) {
    const classroom = this.getClassroom(code);
    if (!classroom) return null;

    const onlineSet = new Set(onlineNumbers);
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
        online: onlineSet.has(n),
        muted: Boolean(classroom.mutedStudents[String(n)])
      });
    }

    return {
      code: classroom.code,
      name: classroom.name,
      studentCount: classroom.studentCount,
      theme: classroom.theme || 'spring',
      version: classroom.version || 1,
      frozen: classroom.frozen,
      customBadWords: classroom.customBadWords,
      classPoints: classroom.classPoints,
      onlineNumbers,
      studentRoster,
      messages: classroom.messages.slice(0, 200),
      chatLogs: classroom.chatLogs.slice(0, 100),
      warnings: classroom.warnings.slice(0, 150),
      teacherGifts: (classroom.teacherGifts || []).slice(0, 50)
    };
  }
}

export const store = new ShardedStore();
