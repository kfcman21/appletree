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

export const TREE_LEVELS = [
  {
    level: 1,
    name: '새싹 사과나무',
    minPoints: 0,
    description: '우리 반의 첫 마음이 모이기 시작했어요!',
    badge: '🌱'
  },
  {
    level: 2,
    name: '꽃피는 사과나무',
    minPoints: 80,
    description: '따뜻한 말 한마디에 하얀 사과꽃이 피었어요.',
    badge: '🌸'
  },
  {
    level: 3,
    name: '초록 열매 사과나무',
    minPoints: 200,
    description: '고마움과 화해의 풋사과가 자라고 있어요!',
    badge: '🍏'
  },
  {
    level: 4,
    name: '황금빛 사과나무',
    minPoints: 400,
    description: '빨간 사과와 황금 사과가 주렁주렁 열렸어요!',
    badge: '🍎'
  },
  {
    level: 5,
    name: '무지개 축제의 사과나무',
    minPoints: 700,
    description: '우리 반 모두가 하나가 된 기적의 사과나무예요!',
    badge: '🌈'
  }
];

export function getTreeStage(totalPoints) {
  let current = TREE_LEVELS[0];
  let next = TREE_LEVELS[1] || null;
  for (let i = 0; i < TREE_LEVELS.length; i++) {
    if (totalPoints >= TREE_LEVELS[i].minPoints) {
      current = TREE_LEVELS[i];
      next = TREE_LEVELS[i + 1] || null;
    }
  }
  const progress = next
    ? Math.min(100, Math.round(((totalPoints - current.minPoints) / (next.minPoints - current.minPoints)) * 100))
    : 100;
  return { current, next, progress };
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

