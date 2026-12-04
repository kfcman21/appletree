import * as XLSX from 'xlsx';
import { EMOTION_TEMPLATES, getTreeStage, MAP_THEMES, MAX_TREE_LEVEL } from '../../shared/gameConfig.js';

function formatDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function typeLabel(type) {
  if (type === 'thanks') return '고마운 마음';
  if (type === 'apology') return '미안한 마음(사과)';
  if (type === 'upset') return '서운했던 마음';
  return EMOTION_TEMPLATES[type]?.label || String(type || '-');
}

function escapeMdCell(val) {
  return String(val ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function buildReportDataset(data) {
  const code = data?.code || 'CLASS';
  const name = data?.name || '우리 반 사과나무';
  const studentCount = Number(data?.studentCount || 0);
  const classPoints = data?.classPoints || { applePoints: 0, happinessPoints: 0 };
  const totalPoints = (classPoints.applePoints || 0) + (classPoints.happinessPoints || 0);
  const stage = getTreeStage(totalPoints);
  const themeName = MAP_THEMES[data?.theme || 'spring']?.name || '봄빛 벚꽃 사과숲';

  const roster = Array.isArray(data?.studentRoster) ? data.studentRoster : [];
  const messages = Array.isArray(data?.messages) ? data.messages : [];
  const warnings = Array.isArray(data?.warnings) ? data.warnings : [];
  const gifts = Array.isArray(data?.teacherGifts) ? data.teacherGifts : [];

  const thanksMsgs = messages.filter((m) => m.type === 'thanks');
  const apologyMsgs = messages.filter((m) => m.type === 'apology');
  const upsetMsgs = messages.filter((m) => m.type === 'upset');
  const appleMsgs = [...apologyMsgs, ...upsetMsgs];
  const reconciledApple = appleMsgs.filter((m) => m.status === 'reconciled');
  const activeStudents = roster.filter((s) => (s.sentCount || 0) > 0 || (s.receivedCount || 0) > 0);
  const needsCareStudents = roster.filter((s) => (s.receivedCount || 0) === 0);

  const participationRate =
    studentCount > 0 ? Math.round((activeStudents.length / studentCount) * 100) : 0;
  const reconcileRate =
    appleMsgs.length > 0 ? Math.round((reconciledApple.length / appleMsgs.length) * 100) : 0;

  return {
    code,
    name,
    issuedAt: new Date().toLocaleString('ko-KR'),
    dateStamp: new Date().toISOString().slice(0, 10),
    studentCount,
    classPoints,
    totalPoints,
    stage,
    themeName,
    roster,
    messages,
    warnings,
    gifts,
    summary: {
      activeCount: activeStudents.length,
      participationRate,
      needsCareCount: needsCareStudents.length,
      needsCareNumbers: needsCareStudents.map((s) => `${s.number}번`).join(', ') || '없음',
      totalMessages: messages.length,
      thanksCount: thanksMsgs.length,
      apologyCount: apologyMsgs.length,
      upsetCount: upsetMsgs.length,
      reconciledAppleCount: reconciledApple.length,
      reconcileRate,
      warningCount: warnings.length,
      giftCount: gifts.length
    }
  };
}

/**
 * 1. 전체 결과 보고서 엑셀(.xlsx) 멀티 시트 다운로드
 * 시트 구성: [학급 요약] [학생별 참여 현황] [전체 감정 편지] [선생님 선물] [비속어 경고 기록]
 */
export function downloadClassReportExcel(data) {
  const ds = buildReportDataset(data);
  const wb = XLSX.utils.book_new();

  // 시트 1: 학급 요약
  const summaryRows = [
    { 항목: '학급명', 내용: ds.name },
    { 항목: '학급 코드', 내용: ds.code },
    { 항목: '보고서 생성 일시', 내용: ds.issuedAt },
    { 항목: '적용 광장 테마', 내용: ds.themeName },
    { 항목: 'AppleTree 성장 단계', 내용: `Lv.${ds.stage.current.level} / ${MAX_TREE_LEVEL} (${ds.stage.current.name})` },
    { 항목: '학급 사과 포인트', 내용: ds.classPoints.applePoints || 0 },
    { 항목: '학급 행복 포인트', 내용: ds.classPoints.happinessPoints || 0 },
    { 항목: '학급 누적 총 포인트', 내용: ds.totalPoints },
    { 항목: '전체 학생 수', 내용: `${ds.studentCount}명` },
    { 항목: '소통 참여 학생 수 (참여율)', 내용: `${ds.summary.activeCount}명 (${ds.summary.participationRate}%)` },
    { 항목: '관심 필요 학생 (받은 마음 0건)', 내용: `${ds.summary.needsCareCount}명 (${ds.summary.needsCareNumbers})` },
    { 항목: '전체 나눈 마음 수', 내용: `${ds.summary.totalMessages}건` },
    { 항목: '고마운 마음', 내용: `${ds.summary.thanksCount}건` },
    { 항목: '미안한 마음(사과)', 내용: `${ds.summary.apologyCount}건` },
    { 항목: '서운했던 마음', 내용: `${ds.summary.upsetCount}건` },
    { 항목: '사과·서운함 화해 완료 (화해율)', 내용: `${ds.summary.reconciledAppleCount}건 (${ds.summary.reconcileRate}%)` },
    { 항목: '교사 칭찬 선물 발송 수', 내용: `${ds.summary.giftCount}건` },
    { 항목: '비속어 자동 차단 경고 수', 내용: `${ds.summary.warningCount}건` }
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 30 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, '학급 요약');

  // 시트 2: 학생별 참여 현황
  const rosterRows = ds.roster.map((st) => ({
    학생번호: `${st.number}번`,
    보낸마음: st.sentCount || 0,
    받은마음: st.receivedCount || 0,
    화해성공: st.reconciledCount || 0,
    사과포인트: st.applePoints || 0,
    행복포인트: st.happinessPoints || 0,
    총포인트: (st.applePoints || 0) + (st.happinessPoints || 0),
    비속어경고: st.warningCount || 0,
    채팅제한: st.muted ? '제한 중' : '정상',
    케어상태: (st.receivedCount || 0) === 0 ? '관심 필요' : '양호'
  }));
  const wsRoster = XLSX.utils.json_to_sheet(
    rosterRows.length > 0 ? rosterRows : [{ 학생번호: '-', 안내: '학생 기록 없음' }]
  );
  wsRoster['!cols'] = [
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 }
  ];
  XLSX.utils.book_append_sheet(wb, wsRoster, '학생별 참여 현황');

  // 시트 3: 전체 감정 편지
  const msgRows = ds.messages.map((m, idx) => ({
    연번: idx + 1,
    작성시각: formatDateTime(m.createdAt),
    보낸번호: `${m.fromNumber}번`,
    받는번호: `${m.toNumber}번`,
    감정유형: typeLabel(m.type),
    마음스티커: m.tag || '-',
    내용: m.content || '',
    공개여부: m.isPublic ? '나무 공개' : '1:1 비공개',
    진행상태: m.status === 'reconciled' ? (m.type === 'thanks' ? '답장 완료' : '화해 완료') : '전달됨',
    답장내용: m.replyText || '',
    답장시각: m.reconciledAt ? formatDateTime(m.reconciledAt) : '-',
    교사숨김: m.hiddenByTeacher ? '숨김' : '표시'
  }));
  const wsMsgs = XLSX.utils.json_to_sheet(
    msgRows.length > 0 ? msgRows : [{ 연번: '-', 안내: '아직 주고받은 감정 편지가 없습니다.' }]
  );
  wsMsgs['!cols'] = [
    { wch: 6 },
    { wch: 20 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
    { wch: 22 },
    { wch: 48 },
    { wch: 12 },
    { wch: 12 },
    { wch: 36 },
    { wch: 20 },
    { wch: 10 }
  ];
  XLSX.utils.book_append_sheet(wb, wsMsgs, '전체 감정 편지');

  // 시트 4: 선생님 칭찬 선물
  const giftRows = ds.gifts.map((g, idx) => ({
    연번: idx + 1,
    발송시각: formatDateTime(g.createdAt),
    대상: g.targetNumber === 'all' ? '학급 전체' : `${g.targetNumber}번`,
    포인트종류: g.pointType === 'apple' ? '사과 포인트' : '행복 포인트',
    점수: g.amount || 0,
    응원메시지: g.message || ''
  }));
  const wsGifts = XLSX.utils.json_to_sheet(
    giftRows.length > 0 ? giftRows : [{ 연번: '-', 안내: '발송된 선생님 선물이 없습니다.' }]
  );
  wsGifts['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 12 }, { wch: 14 }, { wch: 8 }, { wch: 50 }];
  XLSX.utils.book_append_sheet(wb, wsGifts, '선생님 칭찬 선물');

  // 시트 5: 비속어 경고 기록
  const warnRows = ds.warnings.map((w, idx) => ({
    연번: idx + 1,
    발생시각: formatDateTime(w.createdAt),
    학생번호: `${w.studentNumber}번`,
    발생위치: w.context === 'reply' ? '답장' : w.context === 'chat' ? '광장' : '감정 편지',
    감지표현: Array.isArray(w.matchedWords) ? w.matchedWords.join(', ') : '',
    차단원문: w.originalText || '',
    누적경고: `${w.warningCountAfter || 1}회`,
    자동제한여부: w.autoMuted ? '자동 제한됨' : '-'
  }));
  const wsWarns = XLSX.utils.json_to_sheet(
    warnRows.length > 0 ? warnRows : [{ 연번: '-', 안내: '비속어 차단 경고가 0건입니다.' }]
  );
  wsWarns['!cols'] = [
    { wch: 6 },
    { wch: 20 },
    { wch: 10 },
    { wch: 12 },
    { wch: 20 },
    { wch: 42 },
    { wch: 10 },
    { wch: 14 }
  ];
  XLSX.utils.book_append_sheet(wb, wsWarns, '비속어 경고 기록');

  XLSX.writeFile(wb, `AppleTree_${ds.code}_전체결과보고서_${ds.dateStamp}.xlsx`);
}

/**
 * 2. 전체 결과 보고서 마크다운(.md) 다운로드
 */
export function downloadClassReportMarkdown(data) {
  const ds = buildReportDataset(data);
  const lines = [];

  lines.push(`# 🍎 AppleTree 학기말 학급 활동 전체 결과 보고서`);
  lines.push('');
  lines.push(`- **학급명**: ${ds.name}`);
  lines.push(`- **학급 코드**: \`${ds.code}\``);
  lines.push(`- **보고서 생성 일시**: ${ds.issuedAt}`);
  lines.push(`- **광장 테마**: ${ds.themeName}`);
  lines.push(`- **AppleTree 성장 단계**: ${ds.stage.current.badge} **Lv.${ds.stage.current.level} / ${MAX_TREE_LEVEL} (${ds.stage.current.name})**`);
  lines.push('');

  lines.push('---');
  lines.push('');
  lines.push('## 1. 학급 활동 종합 요약');
  lines.push('');
  lines.push('| 지표 | 결과 |');
  lines.push('| --- | --- |');
  lines.push(`| 전체 학생 수 | ${ds.studentCount}명 |`);
  lines.push(`| 소통 참여 학생 수 (참여율) | ${ds.summary.activeCount}명 (${ds.summary.participationRate}%) |`);
  lines.push(`| 관심 필요 학생 (받은 마음 0건) | ${ds.summary.needsCareCount}명 (${ds.summary.needsCareNumbers}) |`);
  lines.push(`| 학급 포인트 | 🍎 사과 ${ds.classPoints.applePoints || 0}점 · 💛 행복 ${ds.classPoints.happinessPoints || 0}점 (합계 ${ds.totalPoints}점) |`);
  lines.push(`| 전체 나눈 마음 | ${ds.summary.totalMessages}건 (고마움 ${ds.summary.thanksCount} · 사과 ${ds.summary.apologyCount} · 서운함 ${ds.summary.upsetCount}) |`);
  lines.push(`| 사과·서운함 화해 완료 | ${ds.summary.reconciledAppleCount}건 (화해율 ${ds.summary.reconcileRate}%) |`);
  lines.push(`| 교사 칭찬 선물 | ${ds.summary.giftCount}건 |`);
  lines.push(`| 비속어 자동 차단 경고 | ${ds.summary.warningCount}건 |`);
  lines.push('');

  lines.push('## 2. 학생 번호별 참여 현황');
  lines.push('');
  lines.push('| 번호 | 보낸 마음 | 받은 마음 | 화해 성공 | 사과 포인트 | 행복 포인트 | 경고 | 케어 상태 |');
  lines.push('| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |');
  ds.roster.forEach((st) => {
    const care = (st.receivedCount || 0) === 0 ? '⚠️ 관심 필요' : '✅ 양호';
    lines.push(
      `| ${st.number}번 | ${st.sentCount || 0}건 | ${st.receivedCount || 0}건 | ${st.reconciledCount || 0}회 | ${st.applePoints || 0} | ${st.happinessPoints || 0} | ${st.warningCount || 0}회 | ${care} |`
    );
  });
  lines.push('');

  lines.push('## 3. 전체 감정 편지 기록');
  lines.push('');
  if (ds.messages.length === 0) {
    lines.push('_아직 기록된 감정 편지가 없습니다._');
  } else {
    lines.push('| 연번 | 시각 | 보낸 번호 | 받는 번호 | 감정 유형 | 항목(스티커) | 내용 | 상태 | 답장 |');
    lines.push('| :---: | --- | :---: | :---: | --- | --- | --- | :---: | --- |');
    ds.messages.forEach((m, i) => {
      const statusTxt =
        m.status === 'reconciled' ? (m.type === 'thanks' ? '답장 완료' : '화해 완료 🍎') : '전달됨';
      lines.push(
        `| ${i + 1} | ${formatDateTime(m.createdAt)} | ${m.fromNumber}번 | ${m.toNumber}번 | ${typeLabel(m.type)} | ${escapeMdCell(m.tag || '-')} | ${escapeMdCell(m.content)} | ${statusTxt} | ${escapeMdCell(m.replyText || '-')} |`
      );
    });
  }
  lines.push('');

  lines.push('## 4. 선생님 칭찬 선물 기록');
  lines.push('');
  if (ds.gifts.length === 0) {
    lines.push('_발송된 선생님 칭찬 선물이 없습니다._');
  } else {
    lines.push('| 연번 | 시각 | 대상 | 포인트 | 응원 메시지 |');
    lines.push('| :---: | --- | :---: | :---: | --- |');
    ds.gifts.forEach((g, i) => {
      const target = g.targetNumber === 'all' ? '학급 전체' : `${g.targetNumber}번`;
      const pts = g.pointType === 'apple' ? `🍎 사과 +${g.amount}` : `💛 행복 +${g.amount}`;
      lines.push(`| ${i + 1} | ${formatDateTime(g.createdAt)} | ${target} | ${pts} | ${escapeMdCell(g.message)} |`);
    });
  }
  lines.push('');

  lines.push('## 5. 비속어 자동 차단 & 안전 관리 기록');
  lines.push('');
  if (ds.warnings.length === 0) {
    lines.push('✨ **비속어 차단 경고 0건** — 우리 반 학생들이 바르고 고운 말로 소통했습니다.');
  } else {
    lines.push('| 연번 | 시각 | 학생 번호 | 위치 | 감지 표현 | 차단된 입력 | 누적 경고 |');
    lines.push('| :---: | --- | :---: | :---: | --- | --- | :---: |');
    ds.warnings.forEach((w, i) => {
      const ctx = w.context === 'reply' ? '답장' : w.context === 'chat' ? '광장' : '감정 편지';
      const words = Array.isArray(w.matchedWords) ? w.matchedWords.join(', ') : '';
      lines.push(
        `| ${i + 1} | ${formatDateTime(w.createdAt)} | ${w.studentNumber}번 | ${ctx} | ${escapeMdCell(words)} | ${escapeMdCell(w.originalText)} | ${w.warningCountAfter || 1}회 |`
      );
    });
  }
  lines.push('');
  lines.push('---');
  lines.push('_🔒 본 보고서는 학생 실명·이메일 등 개인정보를 포함하지 않고 학급 코드와 번호만으로 작성되었습니다. (AppleTree)_');

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `AppleTree_${ds.code}_전체결과보고서_${ds.dateStamp}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
