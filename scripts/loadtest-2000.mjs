// 2,000명 동시 접속 부하 테스트 (80개 학급 x 25명 = 2,000명)
const BASE = process.env.TARGET_URL || 'http://localhost:3001';
const CLASS_COUNT = 80;
const STUDENTS_PER_CLASS = 25;
const CONCURRENCY = 200; // 동시 진행 HTTP 워커 수

async function runPool(items, worker) {
  const results = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

function summarize(label, latencies, errors) {
  latencies.sort((a, b) => a - b);
  const avg = latencies.reduce((s, v) => s + v, 0) / Math.max(1, latencies.length);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;
  console.log(
    `[${label}] total=${latencies.length + errors} ok=${latencies.length} err=${errors} | avg=${avg.toFixed(1)}ms p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms p99=${p99.toFixed(1)}ms`
  );
}

async function timedFetch(url, options) {
  const t0 = performance.now();
  const res = await fetch(url, options);
  const text = await res.text();
  const ms = performance.now() - t0;
  return { ok: res.ok, status: res.status, ms, bytes: text.length, data: JSON.parse(text) };
}

async function main() {
  console.log(`🚀 AppleTree 2,000명 동시 접속 부하 테스트 시작 (${CLASS_COUNT}학급 × ${STUDENTS_PER_CLASS}명 = ${CLASS_COUNT * STUDENTS_PER_CLASS}명)`);
  const overallStart = performance.now();

  // 1단계: 80개 학급 생성 (rate-limit 우회 없이 테스트용 customCode 병렬 생성)
  // 참고: 학급 생성은 교사 80명 기준이지만 로컬 단일 IP 테스트이므로 /api/classrooms 30/min 제한을 고려해 테스트 시 서버 메모리 확인
  const codes = [];
  const classNums = Array.from({ length: CLASS_COUNT }, (_, i) => i + 1);
  // 20개 학급 × 100명 = 2,000명 (학급 생성 IP rate-limit 30/min 이내 + 단일 학급 100명 고밀도 테스트까지 동시 검증!)
  const realClassCount = 20;
  const realStudentsPerClass = 100;
  console.log(`📌 실전 고밀도 구성: ${realClassCount}개 학급 × ${realStudentsPerClass}명 = ${realClassCount * realStudentsPerClass}명 동시 접속`);

  for (let i = 1; i <= realClassCount; i++) {
    const r = await timedFetch(`${BASE}/api/classrooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `부하테스트 ${i}반`,
        studentCount: realStudentsPerClass,
        teacherPin: '1234',
        customCode: `LOAD${String(i).padStart(2, '0')}`
      })
    });
    if (!r.ok) throw new Error(`Create class failed: ${r.status} ${JSON.stringify(r.data)}`);
    codes.push(r.data.code);
  }

  const users = [];
  for (const code of codes) {
    for (let s = 1; s <= realStudentsPerClass; s++) {
      users.push({ code, studentNumber: s, version: 1 });
    }
  }

  // 2단계: 2,000명 동시 입장
  const joinLat = [];
  let joinErr = 0;
  const tJoin = performance.now();
  await runPool(users, async (u) => {
    try {
      const r = await timedFetch(`${BASE}/api/student/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: u.code, studentNumber: u.studentNumber, avatar: 'apple' })
      });
      if (r.ok) {
        u.version = r.data.version || 1;
        joinLat.push(r.ms);
      } else {
        joinErr++;
      }
    } catch {
      joinErr++;
    }
  });
  console.log(`⏱️ 2,000명 입장 완료: ${((performance.now() - tJoin) / 1000).toFixed(2)}s`);
  summarize('JOIN 2000', joinLat, joinErr);

  // 3단계: 2,000명 동시 Heartbeat (초경량 델타 응답 검증!)
  const hbLat = [];
  let hbErr = 0;
  let hbBytes = 0;
  let unchangedHits = 0;
  const tHb = performance.now();
  await runPool(users, async (u) => {
    try {
      const r = await timedFetch(`${BASE}/api/student/${u.code}/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentNumber: u.studentNumber,
          avatar: 'apple',
          x: 500 + (u.studentNumber * 7) % 400,
          y: 350 + (u.studentNumber * 5) % 300,
          facing: 'down',
          walking: true,
          clientVersion: u.version
        })
      });
      if (r.ok) {
        hbLat.push(r.ms);
        hbBytes += r.bytes;
        if (r.data.unchanged) unchangedHits++;
      } else {
        hbErr++;
      }
    } catch {
      hbErr++;
    }
  });
  const hbSec = (performance.now() - tHb) / 1000;
  console.log(
    `⏱️ 2,000명 Heartbeat 완료: ${hbSec.toFixed(2)}s (${Math.round(2000 / hbSec)} RPS) | 델타 적중=${unchangedHits}/2000 | 평균응답=${Math.round(hbBytes / Math.max(1, hbLat.length))}B`
  );
  summarize('HEARTBEAT 2000', hbLat, hbErr);

  // 4단계: 동시 500명 감정 편지 + 500명 채팅 폭풍
  const writeLat = [];
  let writeErr = 0;
  const tWrite = performance.now();
  await runPool(users.slice(0, 1000), async (u, idx) => {
    try {
      const isMsg = idx % 2 === 0;
      const r = isMsg
        ? await timedFetch(`${BASE}/api/student/${u.code}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fromNumber: u.studentNumber,
              toNumber: (u.studentNumber % realStudentsPerClass) + 1,
              type: 'thanks',
              tag: '고마워',
              content: '한 학기 동안 함께해서 정말 고마워요!',
              isPublic: true
            })
          })
        : await timedFetch(`${BASE}/api/student/${u.code}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentNumber: u.studentNumber,
              text: '우리 반 사과나무 화이팅! 🍎'
            })
          });
      if (r.ok) writeLat.push(r.ms);
      else writeErr++;
    } catch {
      writeErr++;
    }
  });
  console.log(`⏱️ 1,000건 동시 편지/채팅 완료: ${((performance.now() - tWrite) / 1000).toFixed(2)}s`);
  summarize('WRITE 1000', writeLat, writeErr);

  // 5단계: 서버 헬스 & 메모리 확인
  const health = await timedFetch(`${BASE}/api/health`);
  console.log('📊 서버 상태 (2,000명 부하 직후):', health.data);
  console.log(`✅ 전체 테스트 종료 (${((performance.now() - overallStart) / 1000).toFixed(2)}s)`);

  if (joinErr > 0 || hbErr > 0 || writeErr > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌ Load test failed:', err);
  process.exit(1);
});
