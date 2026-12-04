import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CHARACTER_AVATARS, getTreeOrnamentCounts, getTreeStage, MAP_CONFIG, MAP_THEMES } from '../../shared/gameConfig.js';

const AVATAR_MAP = Object.fromEntries(CHARACTER_AVATARS.map((a) => [a.id, a]));
const SCALE = 30;
const HALF_W = MAP_CONFIG.width / 2;
const HALF_H = MAP_CONFIG.height / 2;

function toWorldX(mx) {
  return (mx - HALF_W) / SCALE;
}
function toWorldZ(my) {
  return (my - HALF_H) / SCALE;
}
function toMapX(wx) {
  return wx * SCALE + HALF_W;
}
function toMapY(wz) {
  return wz * SCALE + HALF_H;
}

// Tripo3D 클레이/토이 피규어 스타일 재질 헬퍼
function clayMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.42,
    metalness: opts.metalness ?? 0.04,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1
  });
}

// 8종 귀여운 Tripo3D 스타일 입체 캐릭터 생성
function createCute3DCharacter(avatarId, isMe) {
  const cfg = AVATAR_MAP[avatarId] || CHARACTER_AVATARS[0];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const mainMat = clayMat(cfg.bodyColor, { roughness: 0.36 });
  const accentMat = clayMat(cfg.accentColor, { roughness: 0.45 });
  const cheekMat = clayMat(cfg.cheekColor, { roughness: 0.55 });
  const eyeMat = clayMat('#22223b', { roughness: 0.15, metalness: 0.1 });
  const whiteMat = clayMat('#ffffff', { roughness: 0.2 });

  // 바닥 내 캐릭터 강조 링
  if (isMe) {
    const ringGeo = new THREE.RingGeometry(0.72, 0.92, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffd43b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
  }

  // 발 2개 (걷기 애니메이션용)
  const footGeo = new THREE.SphereGeometry(0.24, 16, 12);
  const leftFoot = new THREE.Mesh(footGeo, accentMat);
  leftFoot.scale.set(1, 0.65, 1.25);
  leftFoot.position.set(-0.28, 0.16, 0.04);
  leftFoot.castShadow = true;

  const rightFoot = leftFoot.clone();
  rightFoot.position.x = 0.28;
  bodyGroup.add(leftFoot, rightFoot);

  // 메인 몸통/머리 (말랑한 2등신 클레이 구)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.68, 28, 24), mainMat);
  torso.scale.set(1.04, 0.95, 0.98);
  torso.position.y = 0.82;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // 팔 2개
  const armGeo = new THREE.CapsuleGeometry(0.13, 0.22, 8, 12);
  const leftArm = new THREE.Mesh(armGeo, mainMat);
  leftArm.position.set(-0.68, 0.72, 0.04);
  leftArm.rotation.z = 0.45;
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(armGeo, mainMat);
  rightArm.position.set(0.68, 0.72, 0.04);
  rightArm.rotation.z = -0.45;
  rightArm.castShadow = true;
  bodyGroup.add(leftArm, rightArm);

  // 눈 (+ 반짝 하이라이트)
  [-0.24, 0.24].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 16), eyeMat);
    eye.position.set(ex, 0.9, 0.59);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), whiteMat);
    shine.position.set(ex - 0.03, 0.94, 0.665);
    bodyGroup.add(eye, shine);
  });

  // 볼터치
  [-0.41, 0.41].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), cheekMat);
    cheek.scale.set(1.2, 0.72, 0.45);
    cheek.position.set(cx, 0.74, 0.56);
    bodyGroup.add(cheek);
  });

  // 캐릭터별 3D 시그니처 디테일
  if (cfg.id === 'apple') {
    // 사과 꼭지 + 입체 잎사귀
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 12), clayMat('#6d4c41'));
    stem.position.set(0.02, 1.56, 0);
    stem.rotation.z = -0.22;
    stem.castShadow = true;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), clayMat('#51cf66'));
    leaf.scale.set(1.2, 0.35, 0.75);
    leaf.position.set(-0.24, 1.58, 0.04);
    leaf.rotation.z = 0.38;
    leaf.castShadow = true;
    bodyGroup.add(stem, leaf);
  } else if (cfg.id === 'rabbit') {
    [-0.28, 0.28].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.55, 10, 14), mainMat);
      ear.position.set(ex, 1.72, -0.02);
      ear.rotation.z = ex < 0 ? 0.14 : -0.14;
      ear.castShadow = true;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.38, 8, 10), accentMat);
      inner.position.set(ex, 1.7, 0.07);
      inner.rotation.z = ear.rotation.z;
      bodyGroup.add(ear, inner);
    });
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), whiteMat);
    tail.position.set(0, 0.52, -0.68);
    bodyGroup.add(tail);
  } else if (cfg.id === 'bear' || cfg.id === 'squirrel') {
    [-0.48, 0.48].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), mainMat);
      ear.position.set(ex, 1.4, -0.04);
      ear.castShadow = true;
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), accentMat);
      inner.position.set(ex, 1.4, 0.08);
      bodyGroup.add(ear, inner);
    });
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), clayMat('#fff3e0'));
    snout.scale.set(1.2, 0.85, 0.75);
    snout.position.set(0, 0.75, 0.62);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), eyeMat);
    nose.position.set(0, 0.81, 0.74);
    bodyGroup.add(snout, nose);
    if (cfg.id === 'squirrel') {
      const sqTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.55, 10, 14), accentMat);
      sqTail.position.set(0, 0.9, -0.78);
      sqTail.rotation.x = -0.35;
      sqTail.castShadow = true;
      bodyGroup.add(sqTail);
    }
  } else if (cfg.id === 'chick') {
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 14), accentMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.78, 0.72);
    const tuft1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), accentMat);
    tuft1.position.set(-0.07, 1.5, 0.04);
    const tuft2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), accentMat);
    tuft2.position.set(0.09, 1.46, 0.04);
    bodyGroup.add(beak, tuft1, tuft2);
  } else if (cfg.id === 'fox' || cfg.id === 'cat') {
    [-0.4, 0.4].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 16), mainMat);
      ear.position.set(ex, 1.5, -0.02);
      ear.rotation.z = ex < 0 ? 0.28 : -0.28;
      ear.castShadow = true;
      bodyGroup.add(ear);
    });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), clayMat('#ff8787'));
    nose.position.set(0, 0.79, 0.67);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 8, 12), cfg.id === 'fox' ? accentMat : mainMat);
    tail.position.set(0, 0.68, -0.76);
    tail.rotation.x = -0.6;
    tail.castShadow = true;
    bodyGroup.add(nose, tail);
  } else if (cfg.id === 'frog') {
    [-0.36, 0.36].forEach((ex) => {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), mainMat);
      bump.position.set(ex, 1.42, 0.16);
      bump.castShadow = true;
      bodyGroup.add(bump);
    });
  }

  root.userData = {
    bodyGroup,
    leftFoot,
    rightFoot,
    leftArm,
    rightArm,
    avatarId: cfg.id,
    isCustomGlb: false
  };
  return root;
}

// 공유 3D 하트 & 5각 별 ExtrudeGeometry 생성기 (Tripo3D 클레이풍 통통한 베벨!)
let cachedHeartGeo = null;
let cachedStarGeo = null;

function getHeart3DGeometry() {
  if (cachedHeartGeo) return cachedHeartGeo;
  const s = new THREE.Shape();
  s.moveTo(0, 0.25);
  s.bezierCurveTo(0, 0.55, -0.45, 0.55, -0.45, 0.2);
  s.bezierCurveTo(-0.45, -0.1, 0, -0.35, 0, -0.5);
  s.bezierCurveTo(0, -0.35, 0.45, -0.1, 0.45, 0.2);
  s.bezierCurveTo(0.45, 0.55, 0, 0.55, 0, 0.25);
  cachedHeartGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 4
  });
  cachedHeartGeo.center();
  return cachedHeartGeo;
}

function getStar3DGeometry() {
  if (cachedStarGeo) return cachedStarGeo;
  const s = new THREE.Shape();
  const outer = 0.42;
  const inner = 0.19;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = -Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  cachedStarGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 3
  });
  cachedStarGeo.center();
  return cachedStarGeo;
}

// 3D 상징적 AppleTree 생성기 (Lv.1~100, 레벨에 따라 사과·하트·별 개수 증가!)
function create3DAppleTree(stageInfo, theme, publicFruits) {
  const group = new THREE.Group();
  const level = stageInfo?.level || 1;
  const tier = stageInfo?.tier || 1;
  const scale = 0.86 + (tier - 1) * 0.048;

  // 잔디 마운드
  const mound = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2 * scale, 4.1 * scale, 0.45, 32),
    clayMat(theme.tileA, { roughness: 0.78 })
  );
  mound.position.y = 0.22;
  mound.receiveShadow = true;
  group.add(mound);

  // 나무 기둥 (부드러운 3D 실린더 + 뿌리)
  const trunkMat = clayMat('#8d5524', { roughness: 0.72 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.75 * scale, 1.25 * scale, 3.6 * scale, 20), trunkMat);
  trunk.position.y = 1.95 * scale;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // 뿌리 4방향
  for (let i = 0; i < 4; i++) {
    const ang = (Math.PI / 2) * i + 0.4;
    const root = new THREE.Mesh(new THREE.CapsuleGeometry(0.32 * scale, 1.0 * scale, 8, 12), trunkMat);
    root.position.set(Math.cos(ang) * 1.15 * scale, 0.45, Math.sin(ang) * 1.15 * scale);
    root.rotation.z = Math.cos(ang) * 0.85;
    root.rotation.x = -Math.sin(ang) * 0.85;
    root.castShadow = true;
    group.add(root);
  }

  // 기둥 앞 입체 하트 조각
  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 14),
    clayMat('#ff6b6b', { emissive: '#ff6b6b', emissiveIntensity: 0.22 })
  );
  heart.scale.set(1.15, 1, 0.45);
  heart.position.set(0, 1.85 * scale, 0.98 * scale);
  group.add(heart);

  // 수관 (폭신한 클레이 3D 구름 클러스터)
  const canopy = new THREE.Group();
  canopy.position.y = 4.35 * scale;
  const lc = theme.leafColors || ['#40c057', '#37b24d', '#51cf66', '#40c057', '#69db7c', '#51cf66'];
  const puffs = [
    [-1.8, -0.3, 0.4, 1.85, lc[0]],
    [1.8, -0.25, -0.35, 1.85, lc[1]],
    [-0.95, 0.95, -1.1, 1.9, lc[2]],
    [1.05, 0.95, 1.05, 1.85, lc[3]],
    [0, 1.85, 0, 2.05, lc[4]],
    [0, 0.15, 0, 2.35, lc[5]],
    [0.2, -0.2, 1.75, 1.6, lc[2]],
    [-0.3, -0.15, -1.75, 1.6, lc[1]]
  ];

  puffs.forEach(([px, py, pz, r, col]) => {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(r * scale, 22, 18),
      clayMat(col, { roughness: 0.56 })
    );
    puff.position.set(px * scale, py * scale, pz * scale);
    puff.castShadow = true;
    puff.receiveShadow = true;
    canopy.add(puff);
  });

  // 겨울 눈 모자
  if (theme.id === 'winter') {
    const snowCap = new THREE.Mesh(
      new THREE.SphereGeometry(1.75 * scale, 20, 14),
      clayMat('#ffffff', { roughness: 0.35 })
    );
    snowCap.scale.set(1.15, 0.45, 1.15);
    snowCap.position.set(0, 3.1 * scale, 0);
    canopy.add(snowCap);
  }

  // 레벨(Lv.1~100)에 따라 사과·하트·별 개수가 달라지도록 배치!
  const { appleCount, heartCount, starCount } = getTreeOrnamentCounts(level);

  const redAppleMat = clayMat('#ff4d4f', { roughness: 0.22, metalness: 0.08, emissive: '#ff4d4f', emissiveIntensity: 0.14 });
  const goldAppleMat = clayMat('#ffd43b', { roughness: 0.2, metalness: 0.22, emissive: '#fcc419', emissiveIntensity: 0.22 });
  const leafSmallMat = clayMat('#40c057', { roughness: 0.4 });
  const pinkHeartMat = clayMat('#ff6b9d', { roughness: 0.25, metalness: 0.1, emissive: '#ff4d8d', emissiveIntensity: 0.32 });
  const yellowHeartMat = clayMat('#ffe066', { roughness: 0.25, metalness: 0.12, emissive: '#fcc419', emissiveIntensity: 0.3 });
  const starGoldMat = clayMat('#ffe066', { roughness: 0.18, metalness: 0.35, emissive: '#ffd43b', emissiveIntensity: 0.55 });

  const fruitMeshes = [];
  const spinOrnaments = [];
  const goldenAngle = 2.399963229728653; // 약 137.5도 (겹치지 않는 균등 구면 분포)

  // 1) 3D 사과 열매 (레벨에 따라 1개 ~ 32개)
  const appleGeo = new THREE.SphereGeometry(0.34, 16, 14);
  const leafGeo = new THREE.SphereGeometry(0.13, 10, 8);
  for (let i = 0; i < appleCount; i++) {
    const t = (i + 0.5) / Math.max(appleCount, 1);
    const phi = Math.acos(1 - 1.55 * t); // 수관 윗부분~중하단
    const theta = i * goldenAngle;
    const rad = (2.25 + (i % 3) * 0.22) * scale;
    const fx = Math.sin(phi) * Math.cos(theta) * rad;
    const fy = (Math.cos(phi) * 1.95 + 0.55) * scale;
    const fz = Math.sin(phi) * Math.sin(theta) * rad;

    const fruitData = publicFruits?.[i];
    const isGold = fruitData ? fruitData.type === 'thanks' : i % 3 === 1;

    const appleGrp = new THREE.Group();
    const ball = new THREE.Mesh(appleGeo, isGold ? goldAppleMat : redAppleMat);
    ball.scale.set(1.06, 0.95, 1.06);
    ball.castShadow = true;

    const leaf = new THREE.Mesh(leafGeo, leafSmallMat);
    leaf.scale.set(1.3, 0.35, 0.7);
    leaf.position.set(0.12, 0.34, 0);
    leaf.rotation.z = -0.35;

    appleGrp.add(ball, leaf);
    appleGrp.position.set(fx, fy, fz);
    appleGrp.userData = { baseY: fy, phase: i * 0.65 };
    canopy.add(appleGrp);
    fruitMeshes.push(appleGrp);
  }

  // 2) 3D 입체 하트 장식 (Lv.3부터 최대 16개)
  const heartGeo = getHeart3DGeometry();
  for (let i = 0; i < heartCount; i++) {
    const theta = i * goldenAngle + 0.85;
    const yRatio = ((i + 0.5) / Math.max(heartCount, 1)) * 1.15 - 0.1;
    const rad = (2.68 + (i % 2) * 0.28) * scale;
    const hx = Math.cos(theta) * rad;
    const hy = (0.15 + yRatio * 2.15) * scale;
    const hz = Math.sin(theta) * rad;

    const heartMesh = new THREE.Mesh(heartGeo, i % 2 === 0 ? pinkHeartMat : yellowHeartMat);
    heartMesh.scale.setScalar(0.68 * scale);
    heartMesh.position.set(hx, hy, hz);
    heartMesh.lookAt(hx * 2, hy, hz * 2);
    heartMesh.castShadow = true;
    heartMesh.userData = { baseY: hy, phase: i * 0.9 + 1.2, spinSpeed: 0.9 };
    canopy.add(heartMesh);
    fruitMeshes.push(heartMesh);
    spinOrnaments.push(heartMesh);
  }

  // 3) 3D 입체 반짝 별 장식 (Lv.5부터 최대 18개, 나무 상단 왕관 & 주변 공중 회전!)
  const starGeo = getStar3DGeometry();
  for (let i = 0; i < starCount; i++) {
    const theta = (Math.PI * 2 * i) / Math.max(starCount, 1) + 0.3;
    const isCrown = i % 3 === 0;
    const rad = (isCrown ? 1.55 : 3.05 + (i % 2) * 0.35) * scale;
    const sx = Math.cos(theta) * rad;
    const sy = (isCrown ? 3.25 + (i % 2) * 0.45 : 1.55 + (i % 3) * 0.65) * scale;
    const sz = Math.sin(theta) * rad;

    const starMesh = new THREE.Mesh(starGeo, starGoldMat);
    starMesh.scale.setScalar((isCrown ? 0.82 : 0.65) * scale);
    starMesh.position.set(sx, sy, sz);
    starMesh.userData = { baseY: sy, phase: i * 1.1, spinSpeed: 1.8 };
    canopy.add(starMesh);
    fruitMeshes.push(starMesh);
    spinOrnaments.push(starMesh);
  }

  // 나무 중앙 따뜻한 빛 (Tier 5+ 또는 밤 테마)
  if (tier >= 5 || theme.id === 'night') {
    const glowColor = tier >= 9 ? '#d0bfff' : tier >= 7 ? '#ffe066' : '#ffd43b';
    const treeGlow = new THREE.PointLight(glowColor, theme.id === 'night' ? 14 : 7, 20);
    treeGlow.position.set(0, 3.8 * scale, 0);
    group.add(treeGlow);
  }

  group.add(canopy);
  group.userData = { canopy, fruitMeshes, spinOrnaments, isInteractive: 'tree' };
  return group;
}

// 3D 랜드마크 생성 (우체통, 소원 연못, 화해의 벤치)
function create3DLandmarks(theme) {
  const group = new THREE.Group();

  // 1. 서쪽: 3D 마음 우체통
  const mb = new THREE.Group();
  mb.position.set(toWorldX(MAP_CONFIG.mailbox.x), 0, toWorldZ(MAP_CONFIG.mailbox.y));

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.5, 14), clayMat('#8d5524'));
  post.position.y = 0.75;
  post.castShadow = true;

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 0.95), clayMat('#fa5252', { roughness: 0.32 }));
  box.position.y = 1.75;
  box.castShadow = true;

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.15, 18), clayMat('#e03131', { roughness: 0.32 }));
  roof.rotation.z = Math.PI / 2;
  roof.position.y = 2.2;
  roof.castShadow = true;

  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.08), clayMat('#fff5f5'));
  slot.position.set(0, 1.88, 0.48);

  const floatHeart = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 1),
    clayMat('#ffd43b', { emissive: '#fcc419', emissiveIntensity: 0.35, roughness: 0.2 })
  );
  floatHeart.position.set(0, 3.05, 0);

  mb.add(post, box, roof, slot, floatHeart);
  mb.userData = { isInteractive: 'mailbox', floatHeart };
  group.add(mb);

  // 2. 동쪽: 3D 소원 연못
  const pond = new THREE.Group();
  pond.position.set(toWorldX(MAP_CONFIG.pond.x), 0, toWorldZ(MAP_CONFIG.pond.y));

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(2.7, 2.85, 0.18, 36),
    new THREE.MeshStandardMaterial({
      color: theme.pondFill || '#74c0fc',
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9
    })
  );
  water.scale.set(1.15, 1, 0.8);
  water.position.y = 0.09;
  water.receiveShadow = true;
  pond.add(water);

  // 연못 테두리 3D 돌들
  const stoneMat = clayMat('#adb5bd', { roughness: 0.7 });
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * 2 * i) / 16;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.08, 1), stoneMat);
    stone.scale.set(1.1, 0.65, 1.0);
    stone.position.set(Math.cos(a) * 3.15, 0.2, Math.sin(a) * 2.25);
    stone.castShadow = true;
    stone.receiveShadow = true;
    pond.add(stone);
  }

  // 3D 수련잎 + 연꽃
  const lily = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.08, 20, 1, false, 0.2, Math.PI * 1.8), clayMat('#51cf66'));
  lily.position.set(0.9, 0.22, 0.35);
  const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), clayMat('#ff8787', { emissive: '#ff8787', emissiveIntensity: 0.2 }));
  lotus.scale.set(1.1, 0.7, 1.1);
  lotus.position.set(0.9, 0.36, 0.35);
  pond.add(lily, lotus);

  group.add(pond);

  // 3. 북동쪽: 3D 화해의 벤치 + 랜턴
  const bench = new THREE.Group();
  bench.position.set(toWorldX(MAP_CONFIG.bench.x), 0, toWorldZ(MAP_CONFIG.bench.y));
  const woodMat = clayMat('#c98a5b', { roughness: 0.62 });
  const legMat = clayMat('#5c3415', { roughness: 0.7 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.9), woodMat);
  seat.position.y = 0.62;
  seat.castShadow = true;
  seat.receiveShadow = true;

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.16), woodMat);
  back.position.set(0, 1.12, -0.38);
  back.rotation.x = -0.15;
  back.castShadow = true;

  [-1.0, 1.0].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.75), legMat);
    leg.position.set(lx, 0.31, 0);
    leg.castShadow = true;
    bench.add(leg);
  });

  // 옆 가로등
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.7, 12), legMat);
  lampPost.position.set(1.85, 1.35, -0.35);
  lampPost.castShadow = true;
  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 14),
    clayMat('#fff3bf', {
      emissive: '#ffd43b',
      emissiveIntensity: theme.id === 'night' ? 1.5 : 0.3
    })
  );
  lampBulb.position.set(1.85, 2.75, -0.35);
  bench.add(seat, back, lampPost, lampBulb);

  if (theme.id === 'night') {
    const lampLight = new THREE.PointLight('#ffd43b', 9, 12);
    lampLight.position.set(1.85, 2.8, -0.35);
    bench.add(lampLight);
  }

  group.add(bench);

  group.userData = { mailbox: mb, floatHeart };
  return group;
}

export default function AppleTreeMap3D({
  myNumber,
  myAvatar,
  mySentCount = 0,
  themeId = 'spring',
  players,
  classPoints,
  publicFruits,
  effects,
  customCharGlbUrl = null,
  customTreeGlbUrl = null,
  onMove,
  onSelectStudent,
  onOpenTree,
  onOpenMailbox
}) {
  const containerRef = useRef(null);
  const myPosRef = useRef({ x: MAP_CONFIG.tree.x, y: MAP_CONFIG.tree.y + 150, facing: 'down', walking: false, rotY: 0 });
  const targetRef = useRef(null);
  const keysRef = useRef(new Set());
  const lastEmitRef = useRef(0);
  const playersRef = useRef(players);
  const myAvatarRef = useRef(myAvatar);
  const mySentCountRef = useRef(mySentCount);
  const camAngleRef = useRef(0);
  const camZoomRef = useRef(1);
  const dragRef = useRef({ dragging: false, lastX: 0 });

  // 씬 참조
  const sceneCtxRef = useRef(null);
  const charMeshesRef = useRef(new Map());
  const burstParticlesRef = useRef([]);
  const [nearbyPrompt, setNearbyPrompt] = useState(null);
  const [labels, setLabels] = useState([]);

  playersRef.current = players;
  myAvatarRef.current = myAvatar;
  mySentCountRef.current = mySentCount;

  // 서버 스폰 초기 동기화
  useEffect(() => {
    const me = players.find((p) => Number(p.studentNumber) === Number(myNumber));
    if (me && Math.hypot(me.x - myPosRef.current.x, me.y - myPosRef.current.y) > 260) {
      myPosRef.current.x = me.x;
      myPosRef.current.y = me.y;
    }
  }, [players, myNumber]);

  function computeNearby() {
    const pos = myPosRef.current;
    let closestStudent = null;
    let minDist = 84;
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
    if (Math.hypot(pos.x - MAP_CONFIG.tree.x, pos.y - MAP_CONFIG.tree.y) < 175) {
      return { type: 'tree', label: '우리 반 3D AppleTree 열매 보기 🌳' };
    }
    if (Math.hypot(pos.x - MAP_CONFIG.mailbox.x, pos.y - MAP_CONFIG.mailbox.y) < 100) {
      return { type: 'mailbox', label: '3D 마음 우체통 열기 💌' };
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

  // 키보드 컨트롤
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysRef.current.add(k);
        targetRef.current = null;
        e.preventDefault();
      }
      if (k === 'q') camAngleRef.current -= 0.12;
      if (k === 'r') camAngleRef.current += 0.12;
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

  // 3D 씬 초기화 & 메인 루프
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isMobile = window.innerWidth <= 900 || 'ontouchstart' in window;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      isMobile ? 48 : 44,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      160
    );
    const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 기본 조명
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#8ce99a', 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff9e6', 1.55);
    sunLight.position.set(18, 28, 16);
    sunLight.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    const d = 28;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // 동적 환경 컨테이너
    const envGroup = new THREE.Group();
    const treeAnchor = new THREE.Group();
    treeAnchor.position.set(toWorldX(MAP_CONFIG.tree.x), 0, toWorldZ(MAP_CONFIG.tree.y));
    const playersGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(envGroup, treeAnchor, playersGroup, fxGroup);

    // 클릭 이동 목적지 링
    const targetMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 28),
      new THREE.MeshBasicMaterial({ color: '#ff6b6b', side: THREE.DoubleSide })
    );
    targetMarker.rotation.x = -Math.PI / 2;
    targetMarker.position.y = 0.08;
    targetMarker.visible = false;
    scene.add(targetMarker);

    // 지면 클릭용 투명 판
    const groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_CONFIG.width / SCALE, MAP_CONFIG.height / SCALE),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    groundPlane.rotation.x = -Math.PI / 2;
    scene.add(groundPlane);

    // 공중 계절 파티클 그룹
    const ambientParticles = [];
    const ambientGroup = new THREE.Group();
    scene.add(ambientGroup);

    sceneCtxRef.current = {
      scene,
      camera,
      renderer,
      hemiLight,
      sunLight,
      envGroup,
      treeAnchor,
      playersGroup,
      fxGroup,
      groundPlane,
      ambientGroup,
      ambientParticles,
      landmarks: null
    };

    // 마우스 + 모바일 터치 제스처 (1손가락 탭 이동/상호작용, 드래그 회전, 2손가락 핀치 줌)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const activePointers = new Map();
    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    let downInfo = null;

    const performTapRaycast = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      // 1) 다른 3D 캐릭터 클릭 확인
      const otherMeshes = [];
      for (const [num, mesh] of charMeshesRef.current.entries()) {
        if (Number(num) !== Number(myNumber)) otherMeshes.push(mesh);
      }
      const charHits = raycaster.intersectObjects(otherMeshes, true);
      if (charHits.length > 0) {
        let obj = charHits[0].object;
        while (obj && obj.userData?.studentNumber == null) obj = obj.parent;
        if (obj?.userData?.studentNumber != null) {
          onSelectStudent(obj.userData.studentNumber);
          return;
        }
      }

      // 2) 중앙 3D 사과나무 클릭 확인
      if (raycaster.intersectObject(treeAnchor, true).length > 0) {
        onOpenTree();
        return;
      }

      // 3) 우체통 클릭 확인
      const mbObj = sceneCtxRef.current?.landmarks?.userData?.mailbox;
      if (mbObj && raycaster.intersectObject(mbObj, true).length > 0) {
        onOpenMailbox();
        return;
      }

      // 4) 지면 클릭 → 이동 목표 설정
      const groundHits = raycaster.intersectObject(groundPlane);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        targetRef.current = {
          x: Math.max(60, Math.min(MAP_CONFIG.width - 60, toMapX(pt.x))),
          y: Math.max(70, Math.min(MAP_CONFIG.height - 70, toMapY(pt.z)))
        };
      }
    };

    const onPointerDown = (e) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // 2손가락 핀치 줌 시작
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartZoom = camZoomRef.current;
        dragRef.current.dragging = false;
        downInfo = null;
        return;
      }

      // PC 우클릭 / Shift 드래그 회전
      if (e.button === 2 || e.shiftKey) {
        dragRef.current = { dragging: true, lastX: e.clientX };
        return;
      }

      // 터치 또는 좌클릭: 이동량 체크 후 탭이면 이동/상호작용, 드래그면 카메라 회전!
      downInfo = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        moved: false,
        isTouch: e.pointerType === 'touch'
      };
    };

    const onPointerMove = (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // 2손가락 핀치 줌
      if (activePointers.size === 2 && pinchStartDist > 0) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (dist > 10) {
          camZoomRef.current = Math.max(0.65, Math.min(1.65, pinchStartZoom * (pinchStartDist / dist)));
        }
        return;
      }

      if (dragRef.current.dragging) {
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        camAngleRef.current -= dx * 0.007;
        return;
      }

      if (downInfo && downInfo.id === e.pointerId && downInfo.isTouch) {
        const totalMove = Math.hypot(e.clientX - downInfo.startX, e.clientY - downInfo.startY);
        if (totalMove > 10) {
          downInfo.moved = true;
          const dx = e.clientX - downInfo.lastX;
          camAngleRef.current -= dx * 0.0085;
        }
        downInfo.lastX = e.clientX;
      }
    };

    const onPointerUp = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStartDist = 0;
      dragRef.current.dragging = false;

      if (downInfo && downInfo.id === e.pointerId) {
        if (!downInfo.moved) {
          performTapRaycast(e.clientX, e.clientY);
        }
        downInfo = null;
      }
    };

    const onContextMenu = (e) => e.preventDefault();
    const onWheel = (e) => {
      e.preventDefault();
      camZoomRef.current = Math.max(0.65, Math.min(1.65, camZoomRef.current + e.deltaY * 0.0008));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    // 리사이즈 대응
    const onResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // 메인 애니메이션 루프
    let animId;
    let lastTime = performance.now();
    let uiTick = 0;
    const projVec = new THREE.Vector3();

    const animate = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // 1. 내 캐릭터 이동 (카메라 회전 각도 반영)
      const pos = myPosRef.current;
      const keys = keysRef.current;
      let inX = 0;
      let inZ = 0;
      if (keys.has('w') || keys.has('arrowup')) inZ -= 1;
      if (keys.has('s') || keys.has('arrowdown')) inZ += 1;
      if (keys.has('a') || keys.has('arrowleft')) inX -= 1;
      if (keys.has('d') || keys.has('arrowright')) inX += 1;

      let dx = 0;
      let dy = 0;
      if (inX !== 0 || inZ !== 0) {
        const cosA = Math.cos(camAngleRef.current);
        const sinA = Math.sin(camAngleRef.current);
        dx = inX * cosA + inZ * sinA;
        dy = -inX * sinA + inZ * cosA;
      } else if (targetRef.current) {
        const tx = targetRef.current.x - pos.x;
        const ty = targetRef.current.y - pos.y;
        const dist = Math.hypot(tx, ty);
        if (dist < 10) {
          targetRef.current = null;
        } else {
          dx = tx / dist;
          dy = ty / dist;
        }
      }

      const speed = 235;
      let moved = false;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy) || 1;
        const nx = Math.max(60, Math.min(MAP_CONFIG.width - 60, pos.x + (dx / len) * speed * dt));
        const ny = Math.max(70, Math.min(MAP_CONFIG.height - 70, pos.y + (dy / len) * speed * dt));

        const distTrunk = Math.hypot(nx - MAP_CONFIG.tree.x, ny - (MAP_CONFIG.tree.y + 15));
        const distPond = Math.hypot((nx - MAP_CONFIG.pond.x) / 1.45, ny - MAP_CONFIG.pond.y);
        if (distTrunk > 64 && distPond > 64) {
          pos.x = nx;
          pos.y = ny;
        }
        pos.rotY = Math.atan2(dx, dy);
        pos.walking = true;
        if (Math.abs(dx) > Math.abs(dy)) pos.facing = dx < 0 ? 'left' : 'right';
        else pos.facing = dy < 0 ? 'up' : 'down';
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

      // 목적지 마커 업데이트
      if (targetRef.current) {
        targetMarker.visible = true;
        targetMarker.position.set(toWorldX(targetRef.current.x), 0.09, toWorldZ(targetRef.current.y));
        const pulse = 1 + Math.sin(now / 120) * 0.16;
        targetMarker.scale.set(pulse, pulse, 1);
      } else {
        targetMarker.visible = false;
      }

      // 2. 3D 캐릭터 동기화 & 걷기/바운스 애니메이션
      const currentPlayers = [...playersRef.current];
      if (!currentPlayers.some((p) => Number(p.studentNumber) === Number(myNumber))) {
        currentPlayers.push({
          studentNumber: myNumber,
          avatar: myAvatarRef.current || 'apple',
          x: pos.x,
          y: pos.y,
          facing: pos.facing,
          walking: pos.walking
        });
      }

      const activeNums = new Set();
      for (const p of currentPlayers) {
        const num = Number(p.studentNumber);
        const isMe = num === Number(myNumber);
        const desiredAvatar = isMe ? myAvatarRef.current || p.avatar : p.avatar;
        activeNums.add(num);

        let mesh = charMeshesRef.current.get(num);
        if (!mesh || (!mesh.userData.isCustomGlb && mesh.userData.avatarId !== desiredAvatar)) {
          if (mesh) playersGroup.remove(mesh);
          mesh = createCute3DCharacter(desiredAvatar, isMe);
          mesh.userData.studentNumber = num;
          mesh.position.set(toWorldX(isMe ? pos.x : p.x), 0, toWorldZ(isMe ? pos.y : p.y));
          playersGroup.add(mesh);
          charMeshesRef.current.set(num, mesh);
        }

        const targetWx = toWorldX(isMe ? pos.x : p.x);
        const targetWz = toWorldZ(isMe ? pos.y : p.y);
        if (isMe) {
          mesh.position.x = targetWx;
          mesh.position.z = targetWz;
          mesh.rotation.y += Math.atan2(Math.sin(pos.rotY - mesh.rotation.y), Math.cos(pos.rotY - mesh.rotation.y)) * 0.2;
        } else {
          const pdx = targetWx - mesh.position.x;
          const pdz = targetWz - mesh.position.z;
          mesh.position.x += pdx * 0.2;
          mesh.position.z += pdz * 0.2;
          if (Math.hypot(pdx, pdz) > 0.02) {
            const targetRot = Math.atan2(pdx, pdz);
            mesh.rotation.y += Math.atan2(Math.sin(targetRot - mesh.rotation.y), Math.cos(targetRot - mesh.rotation.y)) * 0.18;
          }
        }

        const walking = isMe ? pos.walking : p.walking;
        const bg = mesh.userData.bodyGroup;
        if (bg) {
          bg.position.y = walking
            ? Math.abs(Math.sin(now / 110)) * 0.28
            : Math.sin(now / 450 + num) * 0.05;
        }
        if (mesh.userData.leftFoot && mesh.userData.rightFoot) {
          const swing = walking ? Math.sin(now / 95) * 0.22 : 0;
          mesh.userData.leftFoot.position.z = 0.04 + swing;
          mesh.userData.rightFoot.position.z = 0.04 - swing;
          mesh.userData.leftArm.rotation.x = -swing * 2.2;
          mesh.userData.rightArm.rotation.x = swing * 2.2;
        }
      }

      // 퇴장한 캐릭터 정리
      for (const [num, mesh] of charMeshesRef.current.entries()) {
        if (!activeNums.has(num)) {
          playersGroup.remove(mesh);
          charMeshesRef.current.delete(num);
        }
      }

      // 3. 사과나무 & 사과·하트·별·우체통 부드러운 애니메이션
      const treeChild = treeAnchor.children[0];
      if (treeChild?.userData?.canopy) {
        treeChild.userData.canopy.rotation.z = Math.sin(now / 1200) * 0.025;
        treeChild.userData.fruitMeshes?.forEach((f) => {
          f.position.y = f.userData.baseY + Math.sin(now / 650 + f.userData.phase) * 0.07;
        });
        treeChild.userData.spinOrnaments?.forEach((o) => {
          o.rotation.y = (now / 1000) * (o.userData.spinSpeed || 1.2) + o.userData.phase;
        });
      }
      const fh = sceneCtxRef.current?.landmarks?.userData?.floatHeart;
      if (fh) {
        fh.rotation.y = now / 900;
        fh.position.y = 3.05 + Math.sin(now / 450) * 0.15;
      }

      // 4. 계절 환경 파티클 애니메이션
      sceneCtxRef.current?.ambientParticles.forEach((pt, idx) => {
        if (pt.userData.kind === 'firefly') {
          pt.position.x += Math.sin(now / 900 + idx) * 0.018;
          pt.position.y = 1.4 + Math.sin(now / 600 + idx) * 0.9;
          pt.position.z += Math.cos(now / 1000 + idx) * 0.018;
        } else {
          pt.position.y -= pt.userData.fallSpeed;
          pt.position.x += Math.sin(now / 800 + idx) * 0.012;
          pt.rotation.x += 0.02;
          pt.rotation.y += 0.025;
          if (pt.position.y < 0.2) {
            pt.position.y = 11 + Math.random() * 4;
            pt.position.x = (Math.random() - 0.5) * 40;
            pt.position.z = (Math.random() - 0.5) * 28;
          }
        }
      });

      // 5. 선물/화해 3D 폭죽 파티클 업데이트
      for (let i = burstParticlesRef.current.length - 1; i >= 0; i--) {
        const bp = burstParticlesRef.current[i];
        bp.mesh.position.add(bp.vel);
        bp.vel.y -= 0.008;
        bp.mesh.rotation.y += 0.1;
        bp.life -= 0.016;
        bp.mesh.scale.setScalar(Math.max(0.01, bp.life));
        if (bp.life <= 0) {
          fxGroup.remove(bp.mesh);
          burstParticlesRef.current.splice(i, 1);
        }
      }

      // 6. 부드러운 3인칭 디오라마 추적 카메라
      const camDist = 17.5 * camZoomRef.current;
      const camHeight = 13.5 * camZoomRef.current;
      const targetCamX = toWorldX(pos.x) + Math.sin(camAngleRef.current) * camDist;
      const targetCamZ = toWorldZ(pos.y) + Math.cos(camAngleRef.current) * camDist;
      camera.position.x += (targetCamX - camera.position.x) * 0.1;
      camera.position.y += (camHeight - camera.position.y) * 0.1;
      camera.position.z += (targetCamZ - camera.position.z) * 0.1;
      camera.lookAt(toWorldX(pos.x), 1.3, toWorldZ(pos.y));

      renderer.render(scene, camera);

      // 7. 3D 캐릭터 머리 위 이름표·말풍선 2D 투영 (화면 밖 클리핑 + 최대 32개 근거리 우선 LOD)
      if (now - uiTick > 80) {
        uiTick = now;
        const w = container.clientWidth;
        const h = container.clientHeight;
        const candidates = [];

        for (const p of currentPlayers) {
          const num = Number(p.studentNumber);
          const isMe = num === Number(myNumber);
          const mesh = charMeshesRef.current.get(num);
          if (!mesh) continue;

          projVec.set(mesh.position.x, 2.55, mesh.position.z);
          projVec.project(camera);
          if (projVec.z > 1 || projVec.x < -1.15 || projVec.x > 1.15 || projVec.y < -1.15 || projVec.y > 1.15) {
            continue;
          }

          const sx = (projVec.x * 0.5 + 0.5) * w;
          const sy = (-projVec.y * 0.5 + 0.5) * h;
          const distSq = (mesh.position.x - toWorldX(pos.x)) ** 2 + (mesh.position.z - toWorldZ(pos.y)) ** 2;

          candidates.push({
            num,
            isMe,
            sentCount: isMe ? Math.max(mySentCountRef.current || 0, p.sentCount || 0) : (p.sentCount || 0),
            distSq: isMe ? -1 : distSq,
            x: sx,
            y: sy,
            chat: p.chatText && p.chatExpiresAt > now ? p.chatText : '',
            emote: p.emote && p.emoteExpiresAt > now ? p.emote : ''
          });
        }
        candidates.sort((a, b) => a.distSq - b.distSq);
        setLabels(candidates.slice(0, 32));

        const near = computeNearby();
        setNearbyPrompt((prev) => {
          if (!prev && !near) return prev;
          if (prev?.label === near?.label) return prev;
          return near;
        });
      }

      animId = requestAnimationFrame(animate);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.dispose();
      charMeshesRef.current.clear();
    };
  }, [myNumber]);

  // 테마 변경 시 3D 환경/지형/울타리/랜드마크/조명 재구성
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const theme = MAP_THEMES[themeId] || MAP_THEMES.spring;
    const isNight = theme.id === 'night';

    ctx.scene.background = new THREE.Color(isNight ? '#0f172a' : theme.id === 'winter' ? '#dbeafe' : theme.id === 'autumn' ? '#fde8c8' : '#d3f9d8');
    ctx.scene.fog = new THREE.Fog(ctx.scene.background, 38, 88);

    ctx.hemiLight.intensity = isNight ? 0.55 : 1.15;
    ctx.hemiLight.color.set(isNight ? '#93c5fd' : '#ffffff');
    ctx.hemiLight.groundColor.set(theme.tileA);
    ctx.sunLight.intensity = isNight ? 0.75 : 1.55;
    ctx.sunLight.color.set(isNight ? '#bfdbfe' : theme.id === 'autumn' ? '#ffd8a8' : '#fff9e6');

    ctx.envGroup.clear();

    // 입체 잔디 디오라마 판 (두께감 있는 섬 형태!)
    const boardW = MAP_CONFIG.width / SCALE;
    const boardD = MAP_CONFIG.height / SCALE;
    const baseGrass = new THREE.Mesh(
      new THREE.BoxGeometry(boardW, 1.4, boardD),
      clayMat(theme.tileA, { roughness: 0.82 })
    );
    baseGrass.position.y = -0.7;
    baseGrass.receiveShadow = true;
    ctx.envGroup.add(baseGrass);

    // 흙 측면 테두리 (디오라마 입체감!)
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(boardW + 0.2, 1.8, boardD + 0.2),
      clayMat('#8d5524', { roughness: 0.9 })
    );
    soil.position.y = -2.1;
    ctx.envGroup.add(soil);

    // 원형 돌 광장 + 십자 산책로
    const pathMat = clayMat(theme.pathFill, { roughness: 0.78 });
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.0, 0.14, 40), pathMat);
    plaza.position.set(toWorldX(MAP_CONFIG.tree.x), 0.05, toWorldZ(MAP_CONFIG.tree.y + 52));
    plaza.receiveShadow = true;

    const roadH = new THREE.Mesh(new THREE.BoxGeometry(31, 0.12, 2.2), pathMat);
    roadH.position.set(0, 0.04, toWorldZ(MAP_CONFIG.tree.y + 70));
    roadH.receiveShadow = true;

    const roadV = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 23), pathMat);
    roadV.position.set(0, 0.04, 0.5);
    roadV.receiveShadow = true;
    ctx.envGroup.add(plaza, roadH, roadV);

    // 3D 외곽 나무 울타리
    const fenceMat = clayMat(theme.fenceColor, { roughness: 0.72 });
    const halfX = boardW / 2 - 1.1;
    const halfZ = boardD / 2 - 1.1;
    for (let x = -halfX; x <= halfX; x += 2.6) {
      [-halfZ, halfZ].forEach((z) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.15, 8), fenceMat);
        post.position.set(x, 0.57, z);
        post.castShadow = true;
        ctx.envGroup.add(post);
      });
    }
    for (let z = -halfZ; z <= halfZ; z += 2.6) {
      [-halfX, halfX].forEach((x) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.15, 8), fenceMat);
        post.position.set(x, 0.57, z);
        post.castShadow = true;
        ctx.envGroup.add(post);
      });
    }

    // 3D 덤불 & 꽃송이 장식
    const bushMat = clayMat(theme.bushColor, { roughness: 0.65 });
    const flowerPalette = theme.id === 'winter' ? ['#ffffff', '#d0ebff'] : ['#ff8787', '#ffd43b', '#ffa8a8', '#d0bfff', '#a5d8ff'];
    for (let i = 0; i < 42; i++) {
      const mx = 110 + ((i * 211) % (MAP_CONFIG.width - 220));
      const my = 110 + ((i * 331) % (MAP_CONFIG.height - 220));
      if (Math.hypot(mx - MAP_CONFIG.tree.x, my - MAP_CONFIG.tree.y) < 190) continue;
      if (Math.hypot(mx - MAP_CONFIG.pond.x, my - MAP_CONFIG.pond.y) < 120) continue;

      const wx = toWorldX(mx);
      const wz = toWorldZ(my);
      if (i % 5 === 0) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.65 + (i % 3) * 0.15, 14, 12), bushMat);
        bush.scale.set(1.2, 0.8, 1.1);
        bush.position.set(wx, 0.42, wz);
        bush.castShadow = true;
        ctx.envGroup.add(bush);
      } else {
        const flower = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8),
          clayMat(flowerPalette[i % flowerPalette.length], { roughness: 0.4 })
        );
        flower.scale.set(1.2, 0.55, 1.2);
        flower.position.set(wx, 0.14, wz);
        ctx.envGroup.add(flower);
      }
    }

    // 3D 랜드마크 추가
    const landmarks = create3DLandmarks(theme);
    ctx.envGroup.add(landmarks);
    ctx.landmarks = landmarks;

    // 계절별 공중 3D 파티클 재생성
    ctx.ambientGroup.clear();
    ctx.ambientParticles.length = 0;
    const pMat = clayMat(
      theme.particleKind === 'firefly' ? '#ffe066' : theme.particleKind === 'snow' ? '#ffffff' : theme.particleKind === 'leaf' ? '#f76707' : '#ffb3c6',
      {
        emissive: theme.particleKind === 'firefly' ? '#ffd43b' : '#000000',
        emissiveIntensity: theme.particleKind === 'firefly' ? 1.8 : 0
      }
    );
    const pGeo =
      theme.particleKind === 'snow' || theme.particleKind === 'firefly'
        ? new THREE.SphereGeometry(0.12, 8, 8)
        : new THREE.BoxGeometry(0.24, 0.05, 0.16);

    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      m.position.set((Math.random() - 0.5) * 40, 1 + Math.random() * 12, (Math.random() - 0.5) * 28);
      m.userData = { kind: theme.particleKind, fallSpeed: 0.025 + Math.random() * 0.03 };
      ctx.ambientGroup.add(m);
      ctx.ambientParticles.push(m);
    }
  }, [themeId]);

  // 사과나무 성장 단계 / 열매 / 커스텀 Tripo3D 나무 GLB 업데이트
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const totalPts = (classPoints?.applePoints || 0) + (classPoints?.happinessPoints || 0);
    const stage = getTreeStage(totalPts);
    const theme = MAP_THEMES[themeId] || MAP_THEMES.spring;

    if (customTreeGlbUrl) {
      const loader = new GLTFLoader();
      loader.load(
        customTreeGlbUrl,
        (gltf) => {
          ctx.treeAnchor.clear();
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const targetScale = 7.2 / maxDim;
          model.scale.setScalar(targetScale);
          const scaledBox = new THREE.Box3().setFromObject(model);
          model.position.y = -scaledBox.min.y;
          model.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          ctx.treeAnchor.add(model);
        },
        undefined,
        () => {
          ctx.treeAnchor.clear();
          ctx.treeAnchor.add(create3DAppleTree(stage.current, theme, publicFruits || []));
        }
      );
      return;
    }

    ctx.treeAnchor.clear();
    ctx.treeAnchor.add(create3DAppleTree(stage.current, theme, publicFruits || []));
  }, [classPoints?.applePoints, classPoints?.happinessPoints, publicFruits?.length, themeId, customTreeGlbUrl]);

  // Tripo3D 커스텀 캐릭터 GLB 로더
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !customCharGlbUrl) return;

    const loader = new GLTFLoader();
    loader.load(customCharGlbUrl, (gltf) => {
      const num = Number(myNumber);
      const old = charMeshesRef.current.get(num);
      const posX = old ? old.position.x : toWorldX(myPosRef.current.x);
      const posZ = old ? old.position.z : toWorldZ(myPosRef.current.y);
      if (old) ctx.playersGroup.remove(old);

      const root = new THREE.Group();
      const bodyGroup = new THREE.Group();
      const model = gltf.scene;

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      model.scale.setScalar(1.9 / maxDim);
      const sbox = new THREE.Box3().setFromObject(model);
      model.position.y = -sbox.min.y;
      model.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 0.96, 32),
        new THREE.MeshBasicMaterial({ color: '#ffd43b', side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;

      bodyGroup.add(model);
      root.add(ring, bodyGroup);
      root.position.set(posX, 0, posZ);
      root.userData = { studentNumber: num, bodyGroup, isCustomGlb: true, avatarId: 'custom-glb' };

      ctx.playersGroup.add(root);
      charMeshesRef.current.set(num, root);
    });
  }, [customCharGlbUrl, myNumber]);

  // 선물·화해·고마움 3D 파티클 폭죽
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !effects || effects.length === 0) return;
    const latest = effects[effects.length - 1];
    const color =
      latest.kind === 'gift' ? '#fcc419' : latest.kind === 'happiness' ? '#ffd43b' : '#ff5252';
    const count = latest.levelUp || latest.kind === 'gift' ? 28 : 14;
    const geo = new THREE.OctahedronGeometry(0.28, 1);

    for (let i = 0; i < count; i++) {
      const mat = clayMat(i % 2 === 0 ? color : '#ffffff', { emissive: color, emissiveIntensity: 0.45 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        toWorldX(MAP_CONFIG.tree.x) + (Math.random() - 0.5) * 1.6,
        3.8 + Math.random() * 1.4,
        toWorldZ(MAP_CONFIG.tree.y) + (Math.random() - 0.5) * 1.6
      );
      const ang = (Math.PI * 2 * i) / count;
      const spd = 0.07 + Math.random() * 0.1;
      ctx.fxGroup.add(mesh);
      burstParticlesRef.current.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 0.14 + Math.random() * 0.12, Math.sin(ang) * spd),
        life: 1.2
      });
    }
  }, [effects]);

  const startPad = (key) => {
    targetRef.current = null;
    keysRef.current.add(key);
  };
  const stopPad = (key) => {
    keysRef.current.delete(key);
  };

  return (
    <div className="map-canvas-shell map-3d-shell">
      <div ref={containerRef} className="map-3d-viewport" />

      {/* 3D 캐릭터 머리 위 초선명 HTML 라벨 & 말풍선 */}
      <div className="labels-3d-layer" aria-hidden="true">
        {labels.map((lb) => (
          <div
            key={lb.num}
            className="label-3d-anchor"
            style={{ transform: `translate(${lb.x}px, ${lb.y}px)` }}
          >
            {lb.emote && <div className="label-3d-emote">{lb.emote}</div>}
            {lb.chat && <div className="label-3d-chat">{lb.chat}</div>}
            <div className="label-3d-badge-row">
              <div className={`label-3d-badge ${lb.isMe ? 'me' : ''}`}>
                {lb.isMe ? `${lb.num}번 (나)` : `${lb.num}번`}
              </div>
              <div className={`label-3d-sent ${lb.sentCount > 0 ? 'active' : ''}`} title="보낸 마음 횟수">
                💌 {lb.sentCount}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="map-help-chip">
        🧊 3D 디오라마 · WASD/클릭 이동 · 우클릭 드래그(Q/R) 카메라 회전 · 휠 줌
      </div>

      {/* 3D 카메라 회전 & 줌 컨트롤 */}
      <div className="cam-controls-3d">
        <button type="button" onClick={() => (camAngleRef.current -= 0.45)} title="왼쪽 회전 (Q)">
          ⟲
        </button>
        <button type="button" onClick={() => (camAngleRef.current += 0.45)} title="오른쪽 회전 (R)">
          ⟳
        </button>
        <button type="button" onClick={() => (camZoomRef.current = Math.max(0.65, camZoomRef.current - 0.15))} title="확대">
          ＋
        </button>
        <button type="button" onClick={() => (camZoomRef.current = Math.min(1.55, camZoomRef.current + 0.15))} title="축소">
          －
        </button>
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
