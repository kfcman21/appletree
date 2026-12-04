import React, { useEffect, useRef, useState } from 'react';
import { CHARACTER_AVATARS, getTreeOrnamentCounts, getTreeStage, MAP_CONFIG, MAP_THEMES } from '../../shared/gameConfig.js';

const AVATAR_MAP = Object.fromEntries(CHARACTER_AVATARS.map((a) => [a.id, a]));

// 맵 내 고정 꽃/돌/나무 장식 (결정적 시드)
function generateDecorations() {
  const flowers = [];
  const bushes = [];
  const colors = ['#ff8787', '#ffd43b', '#ffa8a8', '#fff3bf', '#d0bfff', '#a5d8ff'];
  for (let i = 0; i < 65; i++) {
    const x = 90 + ((i * 193) % (MAP_CONFIG.width - 180));
    const y = 90 + ((i * 317) % (MAP_CONFIG.height - 180));
    const distTree = Math.hypot(x - MAP_CONFIG.tree.x, y - MAP_CONFIG.tree.y);
    const distPond = Math.hypot(x - MAP_CONFIG.pond.x, y - MAP_CONFIG.pond.y);
    if (distTree > 165 && distPond > 110) {
      flowers.push({ x, y, color: colors[i % colors.length], size: 4 + (i % 3) });
    }
  }
  const borderSpots = [
    [120, 120], [280, 100], [500, 95], [900, 100], [1160, 110], [1290, 180],
    [130, 820], [340, 860], [640, 875], [920, 860], [1230, 830], [1295, 700]
  ];
  borderSpots.forEach(([x, y], idx) => {
    bushes.push({ x, y, r: 26 + (idx % 3) * 6 });
  });
  return { flowers, bushes };
}

const DECOR = generateDecorations();

function drawRoundedRect(ctx, x, y, w, h, r) {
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

function drawCharacter(ctx, player, isMe, now) {
  const avatar = AVATAR_MAP[player.avatar] || CHARACTER_AVATARS[0];
  const bounce = player.walking ? Math.abs(Math.sin(now / 110)) * 7 : Math.sin(now / 450 + player.studentNumber) * 1.8;
  const x = player.x;
  const y = player.y;

  ctx.save();
  // 그림자
  ctx.fillStyle = 'rgba(42, 67, 45, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 18, 17, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 내 캐릭터 강조 링
  if (isMe) {
    ctx.strokeStyle = 'rgba(255, 212, 59, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 22, 9.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const cy = y - bounce;

  // 발
  const footShift = player.walking ? Math.sin(now / 90) * 4 : 0;
  ctx.fillStyle = avatar.accentColor;
  ctx.beginPath();
  ctx.ellipse(x - 7, y + 13 - Math.max(0, footShift), 5.5, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 7, y + 13 - Math.max(0, -footShift), 5.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 캐릭터별 귀/장식 (머리 뒤)
  if (avatar.id === 'rabbit') {
    ctx.fillStyle = avatar.bodyColor;
    ctx.strokeStyle = '#5c4b51';
    ctx.lineWidth = 2;
    [-9, 9].forEach((dx) => {
      ctx.beginPath();
      ctx.ellipse(x + dx, cy - 24, 6, 15, dx < 0 ? -0.15 : 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = avatar.accentColor;
      ctx.beginPath();
      ctx.ellipse(x + dx, cy - 23, 3, 9, dx < 0 ? -0.15 : 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = avatar.bodyColor;
    });
  } else if (avatar.id === 'bear' || avatar.id === 'squirrel') {
    [-14, 14].forEach((dx) => {
      ctx.fillStyle = avatar.bodyColor;
      ctx.strokeStyle = '#5c4b51';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + dx, cy - 16, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = avatar.accentColor;
      ctx.beginPath();
      ctx.arc(x + dx, cy - 16, 3.8, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (avatar.id === 'fox' || avatar.id === 'cat') {
    [-12, 12].forEach((dx) => {
      ctx.fillStyle = avatar.bodyColor;
      ctx.strokeStyle = '#5c4b51';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + dx * 0.4, cy - 15);
      ctx.lineTo(x + dx * 1.4, cy - 29);
      ctx.lineTo(x + dx * 1.45, cy - 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  } else if (avatar.id === 'frog') {
    [-10, 10].forEach((dx) => {
      ctx.fillStyle = avatar.bodyColor;
      ctx.strokeStyle = '#3b6e4c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + dx, cy - 16, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }

  // 몸통/머리 (귀여운 2등신 둥근 실루엣)
  ctx.fillStyle = avatar.bodyColor;
  ctx.strokeStyle = '#4a3f35';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(x, cy - 2, 19, 17.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 사과요정 꼭지와 초록 잎사귀
  if (avatar.id === 'apple') {
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, cy - 18);
    ctx.quadraticCurveTo(x + 2, cy - 26, x + 5, cy - 27);
    ctx.stroke();

    ctx.fillStyle = '#51cf66';
    ctx.beginPath();
    ctx.ellipse(x - 6, cy - 23, 7, 4, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (avatar.id === 'chick') {
    // 병아리 볏
    ctx.fillStyle = '#ff922b';
    ctx.beginPath();
    ctx.arc(x - 2, cy - 20, 4.5, 0, Math.PI * 2);
    ctx.arc(x + 3, cy - 19, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 눈 방향 오프셋
  const eyeOffsetX = player.facing === 'left' ? -3 : player.facing === 'right' ? 3 : 0;
  const eyeOffsetY = player.facing === 'up' ? -2 : 0;

  // 눈
  ctx.fillStyle = '#2b2d42';
  ctx.beginPath();
  ctx.arc(x - 6.5 + eyeOffsetX, cy - 3 + eyeOffsetY, 2.7, 0, Math.PI * 2);
  ctx.arc(x + 6.5 + eyeOffsetX, cy - 3 + eyeOffsetY, 2.7, 0, Math.PI * 2);
  ctx.fill();

  // 눈 하이라이트
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - 7.3 + eyeOffsetX, cy - 4 + eyeOffsetY, 1, 0, Math.PI * 2);
  ctx.arc(x + 5.7 + eyeOffsetX, cy - 4 + eyeOffsetY, 1, 0, Math.PI * 2);
  ctx.fill();

  // 볼터치
  ctx.fillStyle = avatar.cheekColor;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.ellipse(x - 11 + eyeOffsetX * 0.5, cy + 2, 3.8, 2.3, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 11 + eyeOffsetX * 0.5, cy + 2, 3.8, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 입/부리
  if (avatar.id === 'chick') {
    ctx.fillStyle = '#ff922b';
    ctx.beginPath();
    ctx.moveTo(x - 3 + eyeOffsetX, cy + 1);
    ctx.lineTo(x + 3 + eyeOffsetX, cy + 1);
    ctx.lineTo(x + eyeOffsetX, cy + 5.5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#4a3f35';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x + eyeOffsetX, cy + 1.5, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // 번호 이름표 + 보낸 횟수 배지
  const sentCnt = Number(player.sentCount || 0);
  const label = isMe ? `${player.studentNumber}번 (나) · 💌${sentCnt}` : `${player.studentNumber}번 · 💌${sentCnt}`;
  ctx.font = '700 12px "Noto Sans KR", sans-serif';
  const textWidth = ctx.measureText(label).width;
  const badgeW = textWidth + 14;
  const badgeH = 20;
  ctx.fillStyle = isMe ? '#ff6b6b' : 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = isMe ? '#c92a2a' : '#868e96';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, x - badgeW / 2, y + 23, badgeW, badgeH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isMe ? '#ffffff' : '#2b2d42';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 33.5);

  // 이모티콘 팝업
  if (player.emote && player.emoteExpiresAt > now) {
    const floatY = Math.sin(now / 180) * 4;
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 22, cy - 30 + floatY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '18px sans-serif';
    ctx.fillText(player.emote, x + 22, cy - 29 + floatY);
  }

  // 실시간 말풍선
  if (player.chatText && player.chatExpiresAt > now) {
    ctx.font = '600 12.5px "Noto Sans KR", sans-serif';
    const maxW = 190;
    const raw = player.chatText.length > 26 ? `${player.chatText.slice(0, 25)}…` : player.chatText;
    const tw = Math.min(maxW, ctx.measureText(raw).width + 20);
    const bh = 28;
    const bx = x - tw / 2;
    const by = cy - 60;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.strokeStyle = '#ff8787';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, bx, by, tw, bh, 12);
    ctx.fill();
    ctx.stroke();

    // 말풍선 꼬리
    ctx.beginPath();
    ctx.moveTo(x - 5, by + bh);
    ctx.lineTo(x + 5, by + bh);
    ctx.lineTo(x, by + bh + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2b2d42';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(raw, x, by + bh / 2 + 0.5);
  }

  ctx.restore();
}

function drawSymbolicAppleTree(ctx, treeInfo, publicFruits, theme, now) {
  const { x, y } = MAP_CONFIG.tree;
  const level = treeInfo.current.level;
  const tier = treeInfo.current.tier || 1;
  const sway = Math.sin(now / 900) * 3;

  ctx.save();

  // 무지개/황금 오라 (Lv.41+/Tier 5+ 또는 별빛 축제 테마)
  if (tier >= 5 || theme.id === 'night') {
    const grad = ctx.createRadialGradient(x, y - 35, 30, x, y - 35, 165 + Math.sin(now / 500) * 10);
    if (tier >= 9) {
      grad.addColorStop(0, 'rgba(255, 224, 102, 0.5)');
      grad.addColorStop(0.45, 'rgba(186, 104, 200, 0.28)');
      grad.addColorStop(1, 'rgba(116, 192, 252, 0)');
    } else if (tier >= 7) {
      grad.addColorStop(0, 'rgba(255, 224, 102, 0.45)');
      grad.addColorStop(0.5, 'rgba(255, 135, 135, 0.22)');
      grad.addColorStop(1, 'rgba(116, 192, 252, 0)');
    } else {
      grad.addColorStop(0, 'rgba(255, 224, 102, 0.35)');
      grad.addColorStop(1, 'rgba(255, 212, 59, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y - 35, 175, 0, Math.PI * 2);
    ctx.fill();
  }

  // 나무 아래 잔디 마운드 & 그림자
  ctx.fillStyle = 'rgba(43, 88, 49, 0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 58, 92 + tier * 3.2, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // 나무 기둥
  ctx.fillStyle = '#8d5524';
  ctx.strokeStyle = '#5c3415';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 28, y + 58);
  ctx.quadraticCurveTo(x - 20, y + 10, x - 24, y - 35);
  ctx.lineTo(x + 24, y - 35);
  ctx.quadraticCurveTo(x + 20, y + 10, x + 32, y + 58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 기둥 나무결 & 하트 새김
  ctx.strokeStyle = '#6d3f1a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, y + 40);
  ctx.quadraticCurveTo(x - 4, y + 15, x - 9, y - 5);
  ctx.stroke();

  ctx.fillStyle = '#ff8787';
  ctx.font = '16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('♥', x + 4, y + 22);

  // 수관(나뭇잎 구름) - 10티어(Lv.1~100)에 맞춰 우아하게 성장
  const scale = 0.84 + (tier - 1) * 0.045;
  const lc = theme.leafColors || ['#40c057', '#37b24d', '#51cf66', '#40c057', '#69db7c', '#51cf66'];
  const leafClusters = [
    { dx: -56, dy: -46, r: 52, color: lc[0] },
    { dx: 56, dy: -46, r: 52, color: lc[1] },
    { dx: -36, dy: -92, r: 54, color: lc[2] },
    { dx: 36, dy: -92, r: 54, color: lc[3] },
    { dx: 0, dy: -115, r: 58, color: lc[4] },
    { dx: 0, dy: -62, r: 66, color: lc[5] }
  ];

  leafClusters.forEach((c) => {
    ctx.fillStyle = c.color;
    ctx.strokeStyle = theme.leafStroke || '#2b8a3e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + c.dx * scale + sway * 0.6, y + c.dy * scale, c.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // 겨울 눈 모자 장식
  if (theme.id === 'winter') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.ellipse(x + sway * 0.6, y - 142 * scale, 40 * scale, 16 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 잎사귀 하이라이트
  ctx.fillStyle = 'rgba(211, 249, 216, 0.35)';
  ctx.beginPath();
  ctx.arc(x - 18 + sway * 0.6, y - 108 * scale, 26 * scale, 0, Math.PI * 2);
  ctx.fill();

  // 레벨(Lv.1~100)에 따라 사과·하트·별 개수 동적 렌더링!
  const { appleCount, heartCount, starCount } = getTreeOrnamentCounts(level);

  // 1) 사과 열매 (Lv.1=1개 ~ Lv.100=32개)
  const goldenAng = 2.3999632;
  for (let i = 0; i < appleCount; i++) {
    const r = (18 + Math.sqrt((i + 0.5) / Math.max(appleCount, 1)) * 68) * scale;
    const ang = i * goldenAng;
    const px = x + Math.cos(ang) * r + sway;
    const py = y - 80 * scale + Math.sin(ang) * r * 0.72 + Math.sin(now / 500 + i) * 2;
    const isGold = i % 3 === 1;

    ctx.fillStyle = isGold ? 'rgba(255, 224, 102, 0.45)' : 'rgba(255, 107, 107, 0.45)';
    ctx.beginPath();
    ctx.arc(px, py, 11.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isGold ? '#ffd43b' : '#ff4d4f';
    ctx.strokeStyle = isGold ? '#e67700' : '#a61e4d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath();
    ctx.arc(px - 2.5, py - 2.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2f9e44';
    ctx.beginPath();
    ctx.ellipse(px + 2.5, py - 9, 3.6, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) 하트 장식 (Lv.3부터 최대 16개)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < heartCount; i++) {
    const ang = (Math.PI * 2 * i) / Math.max(heartCount, 1) + 0.4;
    const r = (74 + (i % 2) * 14) * scale;
    const hx = x + Math.cos(ang) * r + sway;
    const hy = y - 82 * scale + Math.sin(ang) * r * 0.72 + Math.sin(now / 420 + i) * 3;
    ctx.font = `${15 + (i % 2) * 2}px sans-serif`;
    ctx.fillText(i % 2 === 0 ? '💖' : '💛', hx, hy);
  }

  // 3) 반짝이는 별 장식 (Lv.5부터 최대 18개, 나무 위쪽과 주변 공중에 떠서 반짝임!)
  for (let i = 0; i < starCount; i++) {
    const ang = (Math.PI * 2 * i) / Math.max(starCount, 1) + now / 9000;
    const rx = (94 + (i % 2) * 16) * scale;
    const ry = (76 + (i % 3) * 12) * scale;
    const sx = x + Math.cos(ang) * rx + sway * 0.5;
    const sy = y - 92 * scale + Math.sin(ang) * ry + Math.sin(now / 360 + i) * 3.5;
    ctx.save();
    ctx.globalAlpha = 0.72 + 0.28 * Math.abs(Math.sin(now / 350 + i));
    ctx.font = `${14 + (i % 3) * 2}px sans-serif`;
    ctx.fillText(i % 4 === 0 ? '✨' : '⭐', sx, sy);
    ctx.restore();
  }

  // AppleTree 푯말
  const signText = `🌳 Lv.${level} ${treeInfo.current.name}`;
  ctx.font = '700 13px "Noto Sans KR", sans-serif';
  const sw = ctx.measureText(signText).width + 24;
  ctx.fillStyle = 'rgba(255, 249, 219, 0.96)';
  ctx.strokeStyle = '#e67700';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, x - sw / 2, y + 66, sw, 28, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#5c3415';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(signText, x, y + 80.5);

  ctx.restore();
}

function drawLandmarks(ctx, theme, now) {
  // 1. 서쪽: 따뜻한 우체통
  const mb = MAP_CONFIG.mailbox;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(mb.x, mb.y + 30, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // 기둥
  ctx.fillStyle = '#a05a2c';
  ctx.fillRect(mb.x - 6, mb.y - 2, 12, 32);

  // 빨간 우체통 본체
  ctx.fillStyle = '#fa5252';
  ctx.strokeStyle = '#a61e4d';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, mb.x - 22, mb.y - 36, 44, 38, 12);
  ctx.fill();
  ctx.stroke();

  // 투입구
  ctx.fillStyle = '#fff5f5';
  ctx.fillRect(mb.x - 13, mb.y - 22, 26, 5);
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('💌', mb.x, mb.y - 4);

  // 라벨
  ctx.font = '700 12px "Noto Sans KR", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  drawRoundedRect(ctx, mb.x - 48, mb.y + 36, 96, 22, 10);
  ctx.fill();
  ctx.fillStyle = '#c92a2a';
  ctx.fillText('📮 마음 우체통', mb.x, mb.y + 48);
  ctx.restore();

  // 2. 동쪽: 소원 연못
  const pond = MAP_CONFIG.pond;
  ctx.save();
  ctx.fillStyle = theme.pondFill || '#74c0fc';
  ctx.strokeStyle = theme.pondStroke || '#339af0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, 82, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 물결 반짝임
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  const ripple = (now / 60) % 24;
  ctx.beginPath();
  ctx.ellipse(pond.x - 16, pond.y - 6, 14 + ripple * 0.7, 7 + ripple * 0.35, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 연잎
  ctx.fillStyle = '#51cf66';
  ctx.beginPath();
  ctx.arc(pond.x + 28, pond.y + 12, 14, 0.2, Math.PI * 1.85);
  ctx.lineTo(pond.x + 28, pond.y + 12);
  ctx.fill();

  ctx.font = '700 12px "Noto Sans KR", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  drawRoundedRect(ctx, pond.x - 42, pond.y + 58, 84, 22, 10);
  ctx.fill();
  ctx.fillStyle = '#1971c2';
  ctx.textAlign = 'center';
  ctx.fillText('💧 소원 연못', pond.x, pond.y + 70);
  ctx.restore();

  // 3. 북동쪽: 화해의 벤치
  const bench = MAP_CONFIG.bench;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(bench.x, bench.y + 20, 44, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#d98a4e';
  ctx.strokeStyle = '#7f4f24';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, bench.x - 38, bench.y - 14, 76, 14, 5);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, bench.x - 40, bench.y + 2, 80, 14, 5);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 12px "Noto Sans KR", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  drawRoundedRect(ctx, bench.x - 46, bench.y + 24, 92, 22, 10);
  ctx.fill();
  ctx.fillStyle = '#7f4f24';
  ctx.textAlign = 'center';
  ctx.fillText('🪑 화해의 벤치', bench.x, bench.y + 36);
  ctx.restore();
}

export default function AppleTreeMap({
  myNumber,
  myAvatar,
  mySentCount = 0,
  themeId = 'spring',
  players,
  classPoints,
  publicFruits,
  effects,
  onMove,
  onSelectStudent,
  onOpenTree,
  onOpenMailbox
}) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const myPosRef = useRef({ x: MAP_CONFIG.tree.x, y: MAP_CONFIG.tree.y + 150, facing: 'down', walking: false });
  const targetRef = useRef(null);
  const keysRef = useRef(new Set());
  const lastEmitRef = useRef(0);
  const playersRef = useRef(players);
  const fruitsRef = useRef(publicFruits);
  const pointsRef = useRef(classPoints);
  const mySentCountRef = useRef(mySentCount);
  const themeRef = useRef(MAP_THEMES[themeId] || MAP_THEMES.spring);
  const particlesRef = useRef([]);
  const [nearbyPrompt, setNearbyPrompt] = useState(null);

  playersRef.current = players;
  fruitsRef.current = publicFruits;
  pointsRef.current = classPoints;
  mySentCountRef.current = mySentCount;
  themeRef.current = MAP_THEMES[themeId] || MAP_THEMES.spring;

  // 초기 내 위치 동기화 (서버 스폰 위치 반영)
  useEffect(() => {
    const me = players.find((p) => Number(p.studentNumber) === Number(myNumber));
    if (me && Math.hypot(me.x - myPosRef.current.x, me.y - myPosRef.current.y) > 260) {
      myPosRef.current.x = me.x;
      myPosRef.current.y = me.y;
    }
  }, [players, myNumber]);

  // 새 이펙트 발생 시 파티클 생성
  useEffect(() => {
    if (!effects || effects.length === 0) return;
    const latest = effects[effects.length - 1];
    const icon =
      latest.kind === 'gift'
        ? '🎁'
        : latest.kind === 'happiness'
          ? '💛'
          : latest.kind === 'reconcile'
            ? '🤝'
            : '🍎';
    const count = latest.levelUp || latest.kind === 'gift' ? 32 : 14;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 1.5 + Math.random() * 3.5;
      particlesRef.current.push({
        x: MAP_CONFIG.tree.x + (Math.random() - 0.5) * 40,
        y: MAP_CONFIG.tree.y - 40 + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        icon: latest.kind === 'gift' && i % 2 === 0 ? '⭐' : latest.levelUp && i % 3 === 0 ? '🌸' : icon,
        life: 1,
        decay: 0.012 + Math.random() * 0.008
      });
    }
  }, [effects]);

  // 키보드 입력
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        targetRef.current = null;
        e.preventDefault();
      }
      if (k === ' ' || k === 'e') {
        e.preventDefault();
        triggerNearbyInteraction();
      }
    };
    const onKeyUp = (e) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  function computeNearby() {
    const pos = myPosRef.current;
    // 다른 학생 우선 체크
    let closestStudent = null;
    let minDist = 78;
    for (const p of playersRef.current) {
      if (Number(p.studentNumber) === Number(myNumber)) continue;
      const d = Math.hypot(p.x - pos.x, p.y - pos.y);
      if (d < minDist) {
        minDist = d;
        closestStudent = p;
      }
    }
    if (closestStudent) {
      return {
        type: 'student',
        studentNumber: closestStudent.studentNumber,
        label: `${closestStudent.studentNumber}번 친구에게 마음 전하기 🍎`
      };
    }
    if (Math.hypot(pos.x - MAP_CONFIG.tree.x, pos.y - MAP_CONFIG.tree.y) < 165) {
      return { type: 'tree', label: '우리 반 AppleTree 열매 보기 🌳' };
    }
    if (Math.hypot(pos.x - MAP_CONFIG.mailbox.x, pos.y - MAP_CONFIG.mailbox.y) < 95) {
      return { type: 'mailbox', label: '마음 우체통 열기 💌' };
    }
    return null;
  }

  function triggerNearbyInteraction() {
    const near = computeNearby();
    if (!near) return;
    if (near.type === 'student') onSelectStudent(near.studentNumber);
    else if (near.type === 'tree') onOpenTree();
    else if (near.type === 'mailbox') onOpenMailbox();
  }

  // 모바일 D-Pad 제어
  const startPad = (key) => {
    targetRef.current = null;
    keysRef.current.add(key);
  };
  const stopPad = (key) => {
    keysRef.current.delete(key);
  };

  // 메인 게임 루프
  useEffect(() => {
    let animId;
    let lastTime = performance.now();
    let promptTick = 0;

    // 떠다니는 배경 꽃잎
    const petals = Array.from({ length: 18 }, (_, i) => ({
      x: (i * 113) % MAP_CONFIG.width,
      y: (i * 89) % MAP_CONFIG.height,
      speedX: 0.25 + (i % 3) * 0.15,
      speedY: 0.2 + (i % 4) * 0.1,
      size: 4 + (i % 3)
    }));

    const render = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        animId = requestAnimationFrame(render);
        return;
      }

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(320, Math.floor(rect.width));
      const ch = Math.max(320, Math.floor(rect.height));

      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. 내 캐릭터 이동 계산
      const pos = myPosRef.current;
      const keys = keysRef.current;
      let dx = 0;
      let dy = 0;
      if (keys.has('w') || keys.has('arrowup')) dy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dy += 1;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;

      if (dx === 0 && dy === 0 && targetRef.current) {
        const tx = targetRef.current.x - pos.x;
        const ty = targetRef.current.y - pos.y;
        const dist = Math.hypot(tx, ty);
        if (dist < 8) {
          targetRef.current = null;
        } else {
          dx = tx / dist;
          dy = ty / dist;
        }
      }

      const speed = 225;
      let moved = false;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy) || 1;
        const nx = Math.max(60, Math.min(MAP_CONFIG.width - 60, pos.x + (dx / len) * speed * dt));
        const ny = Math.max(70, Math.min(MAP_CONFIG.height - 70, pos.y + (dy / len) * speed * dt));

        // 사과나무 기둥 & 연못 중앙 충돌 방지
        const distTrunk = Math.hypot(nx - MAP_CONFIG.tree.x, ny - (MAP_CONFIG.tree.y + 20));
        const distPond = Math.hypot((nx - MAP_CONFIG.pond.x) / 1.45, ny - MAP_CONFIG.pond.y);
        if (distTrunk > 48 && distPond > 54) {
          pos.x = nx;
          pos.y = ny;
        }
        pos.walking = true;
        if (Math.abs(dx) > Math.abs(dy)) {
          pos.facing = dx < 0 ? 'left' : 'right';
        } else {
          pos.facing = dy < 0 ? 'up' : 'down';
        }
        moved = true;
      } else if (pos.walking) {
        pos.walking = false;
        moved = true;
      }

      if (moved && now - lastEmitRef.current > 48) {
        lastEmitRef.current = now;
        onMove({
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          facing: pos.facing,
          walking: pos.walking
        });
      }

      // 근접 상호작용 프롬프트 갱신 (200ms 간격)
      if (now - promptTick > 200) {
        promptTick = now;
        const near = computeNearby();
        setNearbyPrompt((prev) => {
          if (!prev && !near) return prev;
          if (prev?.label === near?.label) return prev;
          return near;
        });
      }

      // 2. 카메라 위치 계산
      const camX = Math.max(0, Math.min(MAP_CONFIG.width - cw, pos.x - cw / 2));
      const camY = Math.max(0, Math.min(MAP_CONFIG.height - ch, pos.y - ch / 2));
      const offsetX = cw > MAP_CONFIG.width ? (cw - MAP_CONFIG.width) / 2 : -camX;
      const offsetY = ch > MAP_CONFIG.height ? (ch - MAP_CONFIG.height) / 2 : -camY;

      const theme = themeRef.current;

      // 배경 채우기
      ctx.fillStyle = theme.bgColor;
      ctx.fillRect(0, 0, cw, ch);

      ctx.save();
      ctx.translate(offsetX, offsetY);

      // 3. 풀밭/눈밭/단풍/밤하늘 타일
      const tile = 70;
      for (let gx = 0; gx < MAP_CONFIG.width; gx += tile) {
        for (let gy = 0; gy < MAP_CONFIG.height; gy += tile) {
          const isAlt = ((gx / tile + gy / tile) % 2) === 0;
          ctx.fillStyle = isAlt ? theme.tileA : theme.tileB;
          ctx.fillRect(gx, gy, tile, tile);
        }
      }

      // 광장 돌길 (중앙 원형 + 십자 산책로)
      ctx.fillStyle = theme.pathFill;
      ctx.strokeStyle = theme.pathStroke;
      ctx.lineWidth = 4;
      // 가로 길
      drawRoundedRect(ctx, 220, MAP_CONFIG.tree.y + 42, 940, 62, 30);
      ctx.fill();
      ctx.stroke();
      // 세로 길
      drawRoundedRect(ctx, MAP_CONFIG.tree.x - 34, 150, 68, 690, 30);
      ctx.fill();
      ctx.stroke();
      // 중앙 원형 광장
      ctx.beginPath();
      ctx.ellipse(MAP_CONFIG.tree.x, MAP_CONFIG.tree.y + 52, 165, 118, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 외곽 나무 울타리
      ctx.strokeStyle = theme.fenceColor;
      ctx.lineWidth = 6;
      drawRoundedRect(ctx, 26, 26, MAP_CONFIG.width - 52, MAP_CONFIG.height - 52, 24);
      ctx.stroke();

      // 꽃밭 (겨울엔 눈꽃, 밤엔 은은한 꽃)
      DECOR.flowers.forEach((f) => {
        ctx.fillStyle = theme.id === 'winter' ? '#ffffff' : f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.id === 'winter' ? '#d0ebff' : '#fff9db';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      });

      // 외곽 덤불
      DECOR.bushes.forEach((b) => {
        ctx.fillStyle = theme.bushColor;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.arc(b.x - b.r * 0.65, b.y + 6, b.r * 0.72, 0, Math.PI * 2);
        ctx.arc(b.x + b.r * 0.65, b.y + 6, b.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      });

      // 클릭 이동 목적지 마커
      if (targetRef.current) {
        const pulse = 8 + Math.sin(now / 120) * 3;
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(targetRef.current.x, targetRef.current.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 랜드마크 (우체통, 연못, 벤치)
      drawLandmarks(ctx, theme, now);

      // 4. Y-정렬로 사과나무와 캐릭터 그리기
      const totalPts = (pointsRef.current?.applePoints || 0) + (pointsRef.current?.happinessPoints || 0);
      const treeInfo = getTreeStage(totalPts);

      const renderList = playersRef.current.map((p) => {
        const isMe = Number(p.studentNumber) === Number(myNumber);
        return {
          kind: 'player',
          sortY: isMe ? pos.y : p.y,
          isMe,
          data: isMe
            ? {
                ...p,
                avatar: myAvatar || p.avatar,
                sentCount: Math.max(mySentCountRef.current || 0, p.sentCount || 0),
                x: pos.x,
                y: pos.y,
                facing: pos.facing,
                walking: pos.walking
              }
            : p
        };
      });

      if (!renderList.some((r) => r.isMe)) {
        renderList.push({
          kind: 'player',
          sortY: pos.y,
          isMe: true,
          data: {
            studentNumber: myNumber,
            avatar: myAvatar || 'apple',
            sentCount: mySentCountRef.current || 0,
            x: pos.x,
            y: pos.y,
            facing: pos.facing,
            walking: pos.walking
          }
        });
      }

      renderList.push({ kind: 'tree', sortY: MAP_CONFIG.tree.y + 40 });
      renderList.sort((a, b) => a.sortY - b.sortY);

      for (const item of renderList) {
        if (item.kind === 'tree') {
          drawSymbolicAppleTree(ctx, treeInfo, fruitsRef.current || [], theme, now);
        } else {
          drawCharacter(ctx, item.data, item.isMe, now);
        }
      }

      // 5. 계절별 환경 파티클 (벚꽃잎 / 낙엽 / 눈송이 / 반딧불이)
      petals.forEach((p, idx) => {
        if (theme.particleKind === 'firefly') {
          p.x = (p.x + Math.sin(now / 900 + idx) * 0.5 + MAP_CONFIG.width) % MAP_CONFIG.width;
          p.y = (p.y + Math.cos(now / 1100 + idx) * 0.4 + MAP_CONFIG.height) % MAP_CONFIG.height;
          const glow = 0.4 + 0.6 * Math.abs(Math.sin(now / 500 + idx));
          ctx.save();
          ctx.globalAlpha = glow;
          ctx.fillStyle = theme.particleColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.9, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (theme.particleKind === 'snow') {
          p.x = (p.x + Math.sin(now / 700 + idx) * 0.35 + MAP_CONFIG.width) % MAP_CONFIG.width;
          p.y = (p.y + p.speedY * 2.2) % MAP_CONFIG.height;
          ctx.fillStyle = theme.particleColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        } else {
          p.x = (p.x + p.speedX) % MAP_CONFIG.width;
          p.y = (p.y + p.speedY) % MAP_CONFIG.height;
          ctx.fillStyle = theme.particleColor;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size, p.size * 0.6, now / 800 + idx, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.04;
        pt.life -= pt.decay;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.font = '22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pt.icon, pt.x, pt.y);
        ctx.restore();
      }

      ctx.restore();

      // 캔버스 클릭 시 좌표 변환용 카메라 오프셋 저장
      canvas.dataset.offsetX = String(offsetX);
      canvas.dataset.offsetY = String(offsetY);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [myNumber, myAvatar]);

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ox = Number(canvas.dataset.offsetX || 0);
    const oy = Number(canvas.dataset.offsetY || 0);
    const worldX = e.clientX - rect.left - ox;
    const worldY = e.clientY - rect.top - oy;

    // 다른 학생 클릭 체크
    for (const p of playersRef.current) {
      if (Number(p.studentNumber) === Number(myNumber)) continue;
      if (Math.hypot(worldX - p.x, worldY - p.y) < 34) {
        onSelectStudent(p.studentNumber);
        return;
      }
    }

    // AppleTree 클릭 체크
    if (Math.hypot(worldX - MAP_CONFIG.tree.x, worldY - (MAP_CONFIG.tree.y - 30)) < 115) {
      onOpenTree();
      return;
    }

    // 우체통 클릭 체크
    if (Math.hypot(worldX - MAP_CONFIG.mailbox.x, worldY - MAP_CONFIG.mailbox.y) < 48) {
      onOpenMailbox();
      return;
    }

    // 빈 땅 클릭 → 그 위치로 이동
    targetRef.current = {
      x: Math.max(60, Math.min(MAP_CONFIG.width - 60, worldX)),
      y: Math.max(70, Math.min(MAP_CONFIG.height - 70, worldY))
    };
  };

  return (
    <div className="map-canvas-shell" ref={containerRef}>
      <canvas ref={canvasRef} onClick={handleCanvasClick} className="map-canvas" />

      <div className="map-help-chip">
        ⌨️ 방향키 / WASD 또는 땅 클릭으로 이동 · 친구나 🌳사과나무 클릭!
      </div>

      {nearbyPrompt && (
        <button className="nearby-action-pill" onClick={triggerNearbyInteraction}>
          <span>{nearbyPrompt.label}</span>
          <kbd>Space</kbd>
        </button>
      )}

      {/* 모바일·터치용 미니 방향 패드 */}
      <div className="touch-dpad" aria-label="캐릭터 이동 패드">
        <button
          className="dpad-btn up"
          onPointerDown={() => startPad('arrowup')}
          onPointerUp={() => stopPad('arrowup')}
          onPointerLeave={() => stopPad('arrowup')}
        >
          ▲
        </button>
        <div className="dpad-mid">
          <button
            className="dpad-btn"
            onPointerDown={() => startPad('arrowleft')}
            onPointerUp={() => stopPad('arrowleft')}
            onPointerLeave={() => stopPad('arrowleft')}
          >
            ◀
          </button>
          <button
            className="dpad-btn"
            onPointerDown={() => startPad('arrowdown')}
            onPointerUp={() => stopPad('arrowdown')}
            onPointerLeave={() => stopPad('arrowdown')}
          >
            ▼
          </button>
          <button
            className="dpad-btn"
            onPointerDown={() => startPad('arrowright')}
            onPointerUp={() => stopPad('arrowright')}
            onPointerLeave={() => stopPad('arrowright')}
          >
            ▶
          </button>
        </div>
      </div>
    </div>
  );
}
