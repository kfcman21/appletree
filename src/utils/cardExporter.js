import { getTreeStage, MAP_THEMES } from '../../shared/gameConfig.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawMiniTree(ctx, cx, cy, theme, level) {
  ctx.save();
  // 기둥
  ctx.fillStyle = '#8d5524';
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy + 56);
  ctx.lineTo(cx - 12, cy - 10);
  ctx.lineTo(cx + 12, cy - 10);
  ctx.lineTo(cx + 20, cy + 56);
  ctx.closePath();
  ctx.fill();

  const lc = theme.leafColors || ['#40c057', '#37b24d', '#51cf66', '#40c057', '#69db7c', '#51cf66'];
  const puffs = [
    [-38, -20, 34, lc[0]],
    [38, -20, 34, lc[1]],
    [-24, -52, 34, lc[2]],
    [24, -52, 34, lc[3]],
    [0, -68, 38, lc[4]],
    [0, -30, 42, lc[5]]
  ];
  puffs.forEach(([dx, dy, r, color]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
    ctx.fill();
  });

  // 사과 열매
  const apples = [
    [-34, -22, '#ff5252'],
    [34, -18, '#ffd43b'],
    [0, -66, '#ff5252'],
    [-16, -46, '#ffd43b'],
    [22, -46, '#ff5252'],
    [2, -28, '#ffd43b']
  ];
  apples.slice(0, Math.min(apples.length, level + 2)).forEach(([dx, dy, color]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(cx + dx - 2.5, cy + dy - 2.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text || '').split('');
  let line = '';
  let drawn = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line + words[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      drawn += 1;
      if (drawn >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, y + (drawn - 1) * lineHeight);
        return;
      }
      ctx.fillText(line, x, y + (drawn - 1) * lineHeight);
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + drawn * lineHeight);
  }
}

function triggerPngDownload(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// 학생용 학기말 활동 결과 카드 PNG 다운로드
export function downloadStudentCardPng({
  className,
  code,
  studentNumber,
  avatarObj,
  me,
  badges,
  classPoints,
  themeId = 'spring',
  teacherGifts = []
}) {
  const theme = MAP_THEMES[themeId] || MAP_THEMES.spring;
  const totalPts = (classPoints?.applePoints || 0) + (classPoints?.happinessPoints || 0);
  const stage = getTreeStage(totalPts);

  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');

  // 배경 그라데이션
  const grad = ctx.createLinearGradient(0, 0, 1200, 800);
  if (themeId === 'night') {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#0f172a');
  } else if (themeId === 'autumn') {
    grad.addColorStop(0, '#fff4e6');
    grad.addColorStop(1, '#ffe8cc');
  } else if (themeId === 'winter') {
    grad.addColorStop(0, '#eef7ff');
    grad.addColorStop(1, '#d0ebff');
  } else {
    grad.addColorStop(0, '#fffdf7');
    grad.addColorStop(1, '#ebfbee');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 800);

  // 메인 카드 프레임
  ctx.fillStyle = themeId === 'night' ? '#1e293b' : '#ffffff';
  ctx.strokeStyle = themeId === 'night' ? '#475569' : '#d8f5a2';
  ctx.lineWidth = 6;
  roundRect(ctx, 46, 46, 1108, 708, 36);
  ctx.fill();
  ctx.stroke();

  const textMain = themeId === 'night' ? '#f8fafc' : '#2b2d42';
  const textSub = themeId === 'night' ? '#cbd5e1' : '#64748b';

  // 상단 배지
  ctx.fillStyle = '#fff3bf';
  roundRect(ctx, 90, 84, 340, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#9c4221';
  ctx.font = '700 18px "Noto Sans KR", sans-serif';
  ctx.fillText('🍎 AppleTree 학기말 마음 성장 카드', 114, 112);

  // 날짜 & 코드
  ctx.fillStyle = textSub;
  ctx.font = '600 18px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'right';
  const today = new Date().toLocaleDateString('ko-KR');
  ctx.fillText(`${className} (${code}) · ${today}`, 1106, 112);
  ctx.textAlign = 'left';

  // 타이틀
  ctx.fillStyle = textMain;
  ctx.font = '800 44px "Noto Sans KR", sans-serif';
  ctx.fillText(`${avatarObj?.emoji || '🍎'} ${studentNumber}번 친구의 따뜻한 한 학기`, 90, 192);

  ctx.fillStyle = textSub;
  ctx.font = '500 21px "Noto Sans KR", sans-serif';
  ctx.fillText(`우리 반 사과나무는 Lv.${stage.current.level} ${stage.current.name} 단계까지 자랐어요!`, 90, 232);

  // 우측 사과나무 일러스트 박스
  ctx.fillStyle = themeId === 'night' ? '#0f172a' : '#f4fce3';
  roundRect(ctx, 840, 165, 266, 260, 26);
  ctx.fill();
  drawMiniTree(ctx, 973, 305, theme, stage.current.tier || 1);
  ctx.fillStyle = textMain;
  ctx.font = '700 18px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Lv.${stage.current.level}/100 ${stage.current.name}`, 973, 404);
  ctx.textAlign = 'left';

  // 4개 포인트/활동 카드
  const boxes = [
    { label: '🍎 내 사과 포인트', val: `${me?.applePoints || 0}점`, bg: '#fff5f5', fg: '#c92a2a' },
    { label: '💛 내 행복 포인트', val: `${me?.happinessPoints || 0}점`, bg: '#fff9db', fg: '#b45309' },
    { label: '💌 친구에게 보낸 마음', val: `${me?.sentCount || 0}건`, bg: '#edf2ff', fg: '#364fc7' },
    { label: '🤝 따뜻한 화해 성공', val: `${me?.reconciledCount || 0}회`, bg: '#ebfbee', fg: '#2b8a3e' }
  ];

  boxes.forEach((b, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 90 + col * 365;
    const by = 268 + row * 124;
    ctx.fillStyle = b.bg;
    roundRect(ctx, bx, by, 345, 106, 20);
    ctx.fill();

    ctx.fillStyle = b.fg;
    ctx.font = '700 19px "Noto Sans KR", sans-serif';
    ctx.fillText(b.label, bx + 24, by + 40);
    ctx.font = '800 34px "Noto Sans KR", sans-serif';
    ctx.fillText(b.val, bx + 24, by + 84);
  });

  // 획득 배지 영역
  ctx.fillStyle = themeId === 'night' ? '#334155' : '#f8f9fa';
  roundRect(ctx, 90, 526, 1016, 86, 20);
  ctx.fill();
  ctx.fillStyle = textMain;
  ctx.font = '700 18px "Noto Sans KR", sans-serif';
  ctx.fillText('🏅 획득한 마음 배지', 114, 558);

  const badgeStr =
    badges && badges.length > 0
      ? badges.map((b) => `${b.icon} ${b.label}`).join('   ·   ')
      : '🌱 사과숲의 소중한 친구 (마음을 나눌수록 배지가 늘어납니다!)';
  ctx.fillStyle = themeId === 'night' ? '#fde047' : '#5f3dc4';
  ctx.font = '700 20px "Noto Sans KR", sans-serif';
  ctx.fillText(badgeStr, 114, 594);

  // 선생님 응원 선물 메시지
  const latestGift = teacherGifts[0];
  ctx.fillStyle = '#fff9db';
  roundRect(ctx, 90, 628, 1016, 76, 20);
  ctx.fill();
  ctx.fillStyle = '#9c4221';
  ctx.font = '700 17px "Noto Sans KR", sans-serif';
  const giftLine = latestGift
    ? `🎁 선생님의 응원 메시지: "${latestGift.message}"`
    : '🌟 한 학기 동안 고운 말과 따뜻한 마음으로 함께해 주어 정말 고마워요!';
  wrapText(ctx, giftLine, 114, 672, 970, 26, 2);

  // 푸터
  ctx.fillStyle = textSub;
  ctx.font = '500 15px "Noto Sans KR", sans-serif';
  ctx.fillText('🔒 개인정보 없이 학급 코드와 번호로만 기록된 안전한 학기말 활동 카드 · AppleTree', 90, 734);

  triggerPngDownload(canvas, `AppleTree_${code}_${studentNumber}번_활동카드.png`);
}

// 교사용 우리 반 학기말 활동 리포트 PNG 다운로드
export function downloadClassReportPng(data) {
  const theme = MAP_THEMES[data?.theme || 'spring'] || MAP_THEMES.spring;
  const pts = data?.classPoints || { applePoints: 0, happinessPoints: 0 };
  const stage = getTreeStage(pts.applePoints + pts.happinessPoints);
  const messages = data?.messages || [];
  const thanksCount = messages.filter((m) => m.type === 'thanks').length;
  const appleMsgs = messages.filter((m) => m.type !== 'thanks');
  const reconciledCount = appleMsgs.filter((m) => m.status === 'reconciled').length;
  const activeStudents = (data?.studentRoster || []).filter((s) => s.sentCount > 0 || s.receivedCount > 0).length;
  const publicSamples = messages.filter((m) => m.isPublic && !m.hiddenByTeacher).slice(0, 3);

  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 840;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1200, 840);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(1, '#ebfbee');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 840);

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#b2f2bb';
  ctx.lineWidth = 6;
  roundRect(ctx, 42, 42, 1116, 756, 34);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#edf2ff';
  roundRect(ctx, 84, 78, 360, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#364fc7';
  ctx.font = '700 18px "Noto Sans KR", sans-serif';
  ctx.fillText('📊 AppleTree 학기말 학급 활동 리포트', 106, 106);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`발급일: ${new Date().toLocaleDateString('ko-KR')}`, 1112, 106);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#2b2d42';
  ctx.font = '800 42px "Noto Sans KR", sans-serif';
  ctx.fillText(`${data?.name || '우리 반'} (${data?.code})`, 84, 182);

  ctx.fillStyle = '#495057';
  ctx.font = '600 20px "Noto Sans KR", sans-serif';
  ctx.fillText(
    `🌳 Lv.${stage.current.level} ${stage.current.name}  ·  🍎 사과 ${pts.applePoints}점  ·  💛 행복 ${pts.happinessPoints}점`,
    84,
    224
  );

  // 우측 사과나무
  ctx.fillStyle = '#f4fce3';
  roundRect(ctx, 868, 152, 244, 244, 26);
  ctx.fill();
  drawMiniTree(ctx, 990, 286, theme, stage.current.tier || 1);
  ctx.fillStyle = '#2b8a3e';
  ctx.font = '700 17px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(theme.name, 990, 380);
  ctx.textAlign = 'left';

  // 4개 KPI 박스
  const kpis = [
    { label: '👥 참여 학생', val: `${activeStudents} / ${data?.studentCount || 0}명`, bg: '#ebfbee', fg: '#2b8a3e' },
    { label: '💛 고마움 편지', val: `${thanksCount}건`, bg: '#fff9db', fg: '#b45309' },
    { label: '🤝 화해 완료', val: `${reconciledCount} / ${appleMsgs.length}건`, bg: '#fff5f5', fg: '#c92a2a' },
    { label: '🛡️ 비속어 차단', val: `${(data?.warnings || []).length}건`, bg: '#edf2ff', fg: '#364fc7' }
  ];

  kpis.forEach((k, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 84 + col * 384;
    const by = 256 + row * 110;
    ctx.fillStyle = k.bg;
    roundRect(ctx, bx, by, 364, 94, 18);
    ctx.fill();
    ctx.fillStyle = k.fg;
    ctx.font = '700 17px "Noto Sans KR", sans-serif';
    ctx.fillText(k.label, bx + 22, by + 35);
    ctx.font = '800 30px "Noto Sans KR", sans-serif';
    ctx.fillText(k.val, bx + 22, by + 75);
  });

  // 대표 공개 열매 발췌
  ctx.fillStyle = '#2b2d42';
  ctx.font = '800 22px "Noto Sans KR", sans-serif';
  ctx.fillText('✨ 우리 반 사과나무에 열린 따뜻한 마음들', 84, 514);

  if (publicSamples.length === 0) {
    ctx.fillStyle = '#f8f9fa';
    roundRect(ctx, 84, 536, 1028, 190, 20);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.font = '600 20px "Noto Sans KR", sans-serif';
    ctx.fillText('아직 공개된 고마움 열매가 없습니다.', 116, 636);
  } else {
    publicSamples.forEach((m, idx) => {
      const sy = 534 + idx * 74;
      ctx.fillStyle = '#fff9db';
      roundRect(ctx, 84, sy, 1028, 62, 16);
      ctx.fill();
      ctx.fillStyle = '#9c4221';
      ctx.font = '700 17px "Noto Sans KR", sans-serif';
      ctx.fillText(`💛 ${m.fromNumber}번 → ${m.toNumber}번`, 108, sy + 37);
      ctx.fillStyle = '#2b2d42';
      ctx.font = '500 17px "Noto Sans KR", sans-serif';
      const trimmed = m.content.length > 48 ? `${m.content.slice(0, 47)}…` : m.content;
      ctx.fillText(`“${trimmed}”`, 280, sy + 37);
    });
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '500 15px "Noto Sans KR", sans-serif';
  ctx.fillText('🔒 학생 실명 등 개인정보가 포함되지 않은 학급 번호 기반 학기말 활동 결과 리포트 · AppleTree', 84, 776);

  triggerPngDownload(canvas, `AppleTree_${data?.code || 'class'}_학급활동리포트.png`);
}

// 인쇄 / PDF 저장 전용 창 열기 (학생 카드 & 교사 리포트)
export function openPrintableReport({ title, subtitle, stats, highlights, footerNote }) {
  const win = window.open('', '_blank', 'width=860,height=920');
  if (!win) {
    alert('팝업이 차단되어 인쇄 창을 열 수 없어요. 브라우저 팝업 허용 후 다시 시도해 주세요!');
    return;
  }

  const statHtml = stats
    .map(
      (s) => `
      <div class="stat">
        <div class="stat-label">${s.label}</div>
        <div class="stat-val">${s.value}</div>
      </div>`
    )
    .join('');

  const hiHtml = highlights
    .map((h) => `<li class="hi-item"><strong>${h.head}</strong><p>${h.body}</p></li>`)
    .join('');

  win.document.write(`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<style>
  body { font-family: 'Noto Sans KR', system-ui, sans-serif; color: #2b2d42; margin: 0; padding: 32px; background: #fffdf7; }
  .sheet { max-width: 760px; margin: 0 auto; background: #fff; border: 3px solid #b2f2bb; border-radius: 24px; padding: 32px; }
  .top-pill { display: inline-block; background: #fff3bf; color: #9c4221; font-weight: 800; padding: 6px 14px; border-radius: 999px; font-size: 13px; }
  h1 { margin: 14px 0 6px; font-size: 28px; }
  .sub { color: #64748b; margin: 0 0 22px; font-size: 15px; }
  .stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 24px; }
  .stat { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 18px; }
  .stat-label { font-size: 13px; color: #64748b; font-weight: 700; }
  .stat-val { font-size: 24px; font-weight: 800; margin-top: 4px; }
  h2 { font-size: 17px; margin: 0 0 12px; }
  .hi-list { list-style: none; padding: 0; margin: 0 0 24px; display: flex; flex-direction: column; gap: 10px; }
  .hi-item { background: #fff9db; border: 1px solid #ffe066; border-radius: 12px; padding: 12px 14px; }
  .hi-item strong { display: block; font-size: 13.5px; color: #9c4221; margin-bottom: 4px; }
  .hi-item p { margin: 0; font-size: 14px; line-height: 1.5; }
  .footer { font-size: 12px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 14px; display: flex; justify-content: space-between; }
  .print-btn { margin-bottom: 18px; padding: 10px 18px; border: none; border-radius: 10px; background: #2b8a3e; color: #fff; font-weight: 800; cursor: pointer; font-size: 14px; }
  @media print { .print-btn { display: none; } body { background: #fff; padding: 0; } .sheet { border: 2px solid #b2f2bb; } }
</style>
</head>
<body>
  <div style="max-width:760px;margin:0 auto;">
    <button class="print-btn" onclick="window.print()">🖨️ PDF로 저장 / 인쇄하기</button>
  </div>
  <div class="sheet">
    <span class="top-pill">🍎 AppleTree 학기말 활동 기록</span>
    <h1>${title}</h1>
    <p class="sub">${subtitle}</p>
    <div class="stats">${statHtml}</div>
    <h2>✨ 따뜻한 기록</h2>
    <ul class="hi-list">${hiHtml || '<li class="hi-item"><p>한 학기 동안 수고 많았어요!</p></li>'}</ul>
    <div class="footer">
      <span>${footerNote}</span>
      <span>발급일: ${new Date().toLocaleDateString('ko-KR')}</span>
    </div>
  </div>
</body>
</html>`);
  win.document.close();
}
