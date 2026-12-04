// AppleTree 공용 게임 설정, 캐릭터, 나무 성장 단계, 감정 템플릿

export const CHARACTER_AVATARS = [
  { id: 'apple', name: '사과요정', emoji: '🍎', bodyColor: '#ff6b6b', accentColor: '#4caf50', cheekColor: '#ffb3b3' },
  { id: 'rabbit', name: '토끼', emoji: '🐰', bodyColor: '#fff5f7', accentColor: '#ff9eb5', cheekColor: '#ffb7c5' },
  { id: 'bear', name: '곰돌이', emoji: '🐻', bodyColor: '#c98a5b', accentColor: '#8d5524', cheekColor: '#f4a28c' },
  { id: 'chick', name: '병아리', emoji: '🐥', bodyColor: '#ffe066', accentColor: '#ff922b', cheekColor: '#ffa8a8' },
  { id: 'fox', name: '아기여우', emoji: '🦊', bodyColor: '#ff9248', accentColor: '#fff3e6', cheekColor: '#ffb3a7' },
  { id: 'cat', name: '고양이', emoji: '🐱', bodyColor: '#b8c0ff', accentColor: '#7b8cde', cheekColor: '#ffb3c6' },
  { id: 'squirrel', name: '다람쥐', emoji: '🐿️', bodyColor: '#d49a6a', accentColor: '#6f4e37', cheekColor: '#f7b2ad' },
  { id: 'frog', name: '개구리', emoji: '🐸', bodyColor: '#8ce99a', accentColor: '#40c057', cheekColor: '#ffccd5' }
];

export const MAX_TREE_LEVEL = 100;

export const TREE_TIERS = [
  { tier: 1, minLevel: 1, maxLevel: 10, name: '새싹 사과나무', badge: '🌱', description: '우리 반의 첫 마음이 모이기 시작했어요!' },
  { tier: 2, minLevel: 11, maxLevel: 20, name: '어린 묘목 사과나무', badge: '🌿', description: '고운 말과 따뜻한 마음이 뿌리를 내리고 있어요.' },
  { tier: 3, minLevel: 21, maxLevel: 30, name: '꽃피는 사과나무', badge: '🌸', description: '따뜻한 말 한마디에 하얀 사과꽃이 활짝 피었어요.' },
  { tier: 4, minLevel: 31, maxLevel: 40, name: '초록 풋사과 나무', badge: '🍏', description: '고마움과 화해의 싱그러운 풋사과가 자라고 있어요!' },
  { tier: 5, minLevel: 41, maxLevel: 50, name: '빨간 열매 사과나무', badge: '🍎', description: '진심이 담긴 빨간 사과가 가지마다 열렸어요!' },
  { tier: 6, minLevel: 51, maxLevel: 60, name: '달콤한 꿀사과 나무', badge: '🍯', description: '우리 반의 우정이 꿀처럼 달콤하게 무르익었어요.' },
  { tier: 7, minLevel: 61, maxLevel: 70, name: '황금빛 사과나무', badge: '🌟', description: '눈부신 황금 사과가 반짝이는 자랑스러운 나무예요!' },
  { tier: 8, minLevel: 71, maxLevel: 80, name: '수정빛 마법 사과나무', badge: '💎', description: '서로의 마음이 맑게 빛나는 마법의 숲이 되었어요.' },
  { tier: 9, minLevel: 81, maxLevel: 90, name: '은하수 별빛 사과나무', badge: '🌌', description: '별빛처럼 수많은 감사와 화해가 반짝이고 있어요!' },
  { tier: 10, minLevel: 91, maxLevel: 100, name: '전설의 무지개 사과나무', badge: '🌈', description: '우리 반 모두가 하나가 된 기적의 사과나무예요!' }
];

// Lv.1 ~ Lv.100 누적 필요 포인트 곡선 (초반은 빠르게, 후반은 웅장하게)
export function getMinPointsForLevel(level) {
  const lv = Math.max(1, Math.min(MAX_TREE_LEVEL, Math.floor(level)));
  if (lv === 1) return 0;
  // 누적 공식: (lv-1)*30 + floor(((lv-1)*(lv-2))/2 * 1.6)
  // Lv.2: 30, Lv.10: 327, Lv.25: 1161, Lv.50: 3351, Lv.75: 6541, Lv.100: 10731
  const n = lv - 1;
  return Math.round(n * 30 + (n * (n - 1) * 0.8));
}

export const TREE_LEVELS = Array.from({ length: MAX_TREE_LEVEL }, (_, i) => {
  const level = i + 1;
  const tierObj = TREE_TIERS.find((t) => level >= t.minLevel && level <= t.maxLevel) || TREE_TIERS[0];
  return {
    level,
    tier: tierObj.tier,
    name: level === MAX_TREE_LEVEL ? '만렙 전설의 무지개 사과나무' : tierObj.name,
    minPoints: getMinPointsForLevel(level),
    description: tierObj.description,
    badge: level === MAX_TREE_LEVEL ? '👑' : tierObj.badge
  };
});

export function getTreeStage(totalPoints) {
  const pts = Math.max(0, Number(totalPoints) || 0);
  // 이진 탐색으로 Lv.1~100 즉시 조회
  let lo = 0;
  let hi = TREE_LEVELS.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (TREE_LEVELS[mid].minPoints <= pts) lo = mid;
    else hi = mid - 1;
  }
  const current = TREE_LEVELS[lo];
  const next = TREE_LEVELS[lo + 1] || null;
  const progress = next
    ? Math.min(100, Math.round(((pts - current.minPoints) / Math.max(1, next.minPoints - current.minPoints)) * 100))
    : 100;
  return { current, next, progress, maxLevel: MAX_TREE_LEVEL };
}

// 레벨(Lv.1~100)에 따라 사과나무에 열리는 사과·하트·별 개수 계산
export function getTreeOrnamentCounts(level) {
  const lv = Math.max(1, Math.min(MAX_TREE_LEVEL, Math.floor(Number(level) || 1)));
  // 사과: Lv.1(1개) ~ Lv.10(10개) 매 레벨 +1, 이후 Lv.100까지 최대 32개
  const appleCount = Math.min(32, lv <= 10 ? lv : 10 + Math.floor((lv - 10) * 0.25));
  // 하트: Lv.3부터 생성, 레벨 상승에 따라 최대 16개
  const heartCount = lv < 3 ? 0 : Math.min(16, 1 + Math.floor((lv - 3) / 6));
  // 별: Lv.5부터 생성, 레벨 상승에 따라 최대 18개
  const starCount = lv < 5 ? 0 : Math.min(18, 1 + Math.floor((lv - 5) / 5.5));
  return { appleCount, heartCount, starCount };
}

export function getStudentBadges(stats = {}) {
  const { applePoints = 0, happinessPoints = 0, sentCount = 0, reconciledCount = 0 } = stats;
  const badges = [];
  if (sentCount >= 1) badges.push({ id: 'first', icon: '🌱', label: '첫 마음 전달' });
  if (happinessPoints >= 30) badges.push({ id: 'happy', icon: '💛', label: '행복 전도사' });
  if (applePoints >= 20) badges.push({ id: 'apple', icon: '🍎', label: '용기 있는 사과' });
  if (reconciledCount >= 1) badges.push({ id: 'peace', icon: '🤝', label: '화해의 마법사' });
  if (applePoints + happinessPoints >= 100) badges.push({ id: 'star', icon: '⭐', label: '사과숲 수호자' });
  return badges;
}

export const EMOTION_TEMPLATES = {
  thanks: {
    label: '💛 고마운 마음',
    color: '#f59f00',
    tags: ['도와줘서 고마워', '웃게 해줘서 고마워', '같이 놀아줘서 고마워', '응원해줘서 고마워', '내 얘기 들어줘서 고마워'],
    prompts: [
      '이번 학기에 항상 친절하게 대해줘서 정말 고마워!',
      '힘들 때 옆에서 웃게 해줘서 큰 힘이 됐어. 고마워!',
      '모르는 거 친절하게 알려줘서 정말 고마웠어!'
    ]
  },
  apology: {
    label: '🍎 미안한 마음 (사과)',
    color: '#e03131',
    tags: ['말을 세게 해서 미안해', '오해해서 미안해', '약속 못 지켜서 미안해', '장난이 심해서 미안해'],
    prompts: [
      '그때 내가 조금 세게 말해서 미안해. 다음엔 더 조심할게!',
      '장난이 지나쳤던 것 같아 정말 미안해. 우리 다시 친하게 지내자!',
      '내가 오해했던 것 같아 미안해. 앞으로는 먼저 물어볼게!'
    ]
  },
  upset: {
    label: '💧 조금 서운했던 마음',
    color: '#4c6ef5',
    tags: ['말투가 속상했어', '같이 하고 싶었어', '오해를 풀고 싶어', '앞으로 잘 지내고 싶어'],
    prompts: [
      '그때 일 때문에 조금 속상했어. 그래도 학기 말에 이야기하고 풀고 싶어!',
      '사실 그때 조금 서운했어. 앞으로는 서로 더 배려하면서 지냈으면 좋겠어.',
      '오해가 있었던 것 같아서 솔직하게 말해봐. 우리 편하게 지내자!'
    ]
  }
};

export const MAP_CONFIG = {
  width: 1400,
  height: 960,
  tree: { x: 700, y: 455, radius: 115 },
  mailbox: { x: 310, y: 515, radius: 55 },
  pond: { x: 1090, y: 540, radius: 85 },
  bench: { x: 1050, y: 310, radius: 60 }
};

export const QUICK_EMOTES = [
  { id: 'apple', icon: '🍎', label: '사과해요' },
  { id: 'heart', icon: '💛', label: '고마워요' },
  { id: 'hug', icon: '🤗', label: '화해해요' },
  { id: 'sparkle', icon: '✨', label: '응원해요' },
  { id: 'smile', icon: '😊', label: '반가워요' }
];

export const MAP_THEMES = {
  spring: {
    id: 'spring',
    name: '🌸 봄빛 벚꽃 사과숲',
    shortName: '봄빛 벚꽃',
    bgColor: '#a9e34b',
    tileA: '#b2f2bb',
    tileB: '#a3e9a4',
    pathFill: '#f8f0dc',
    pathStroke: '#e5d5b5',
    fenceColor: '#b07d4f',
    bushColor: '#37b24d',
    leafColors: ['#40c057', '#37b24d', '#51cf66', '#40c057', '#69db7c', '#51cf66'],
    leafStroke: '#2b8a3e',
    pondFill: '#74c0fc',
    pondStroke: '#339af0',
    particleColor: 'rgba(255, 204, 224, 0.85)',
    particleKind: 'petal',
    nightTint: null
  },
  autumn: {
    id: 'autumn',
    name: '🍂 가을 단풍 과수원',
    shortName: '가을 단풍',
    bgColor: '#e8b86d',
    tileA: '#f5d796',
    tileB: '#edd089',
    pathFill: '#f4e4c1',
    pathStroke: '#d4b483',
    fenceColor: '#8d5524',
    bushColor: '#d96b27',
    leafColors: ['#e8590c', '#d9480f', '#f76707', '#e67700', '#f59f00', '#fd7e14'],
    leafStroke: '#9c3610',
    pondFill: '#66a8f0',
    pondStroke: '#3b82c4',
    particleColor: 'rgba(232, 89, 12, 0.78)',
    particleKind: 'leaf',
    nightTint: null
  },
  winter: {
    id: 'winter',
    name: '❄️ 겨울 눈꽃 사과마을',
    shortName: '겨울 눈꽃',
    bgColor: '#d0ebff',
    tileA: '#eef7ff',
    tileB: '#e1f0ff',
    pathFill: '#e9ecef',
    pathStroke: '#cbd5e1',
    fenceColor: '#7b8fa1',
    bushColor: '#74c69d',
    leafColors: ['#40916c', '#2d6a4f', '#52b788', '#40916c', '#d8f3dc', '#74c69d'],
    leafStroke: '#1b4332',
    pondFill: '#a5d8ff',
    pondStroke: '#74c0fc',
    particleColor: 'rgba(255, 255, 255, 0.95)',
    particleKind: 'snow',
    nightTint: null
  },
  night: {
    id: 'night',
    name: '✨ 별빛 반딧불 축제',
    shortName: '별빛 축제',
    bgColor: '#1e293b',
    tileA: '#243b4a',
    tileB: '#1f3342',
    pathFill: '#475569',
    pathStroke: '#64748b',
    fenceColor: '#6d4c41',
    bushColor: '#1b4332',
    leafColors: ['#2d6a4f', '#1b4332', '#40916c', '#2d6a4f', '#52b788', '#40916c'],
    leafStroke: '#081c15',
    pondFill: '#2563eb',
    pondStroke: '#60a5fa',
    particleColor: 'rgba(255, 232, 102, 0.92)',
    particleKind: 'firefly',
    nightTint: 'rgba(15, 23, 42, 0.16)'
  }
};

