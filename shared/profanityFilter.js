// 클라이언트와 서버가 공통으로 사용하는 비속어/공격적 표현 필터 엔진

export const DEFAULT_BAD_WORDS = [
  // 강한 욕설 및 변형
  '시발', '씨발', '시빨', '씨빨', '시바', '씨바', '씨팔', '시팔', 'ㅅㅂ', 'ㅆㅂ',
  '병신', '병씬', '빙신', 'ㅂㅅ', 'ㅄ',
  '개새끼', '개세끼', '개색기', '개색히', '개자식', '새끼', '세끼', '색기',
  '지랄', 'ㅈㄹ', '지럴',
  '존나', '졸라', 'ㅈㄴ', '존내',
  '미친놈', '미친년', '미친새끼', '미친것', 'ㅁㅊ',
  '닥쳐', '닥치', '꺼져', '꺼지', '디져', '뒤져', '뒤질', '죽어', '죽여', '죽을래',
  '엿먹어', '엿이나', '좆', 'ㅈ같', '엿같',
  '느금', '니엄마', '니애미', '애미', '애비', '엠창', 'ㄴㄱㅁ',
  '창녀', '걸레', '호로', '후레자식',
  '등신', '머저리', '쪼다', '찐따', '찌질이', '찌질', '호구', '멍청이', '바보야', '돌아이', '또라이', '도라이',
  '왕따', '은따', '재수없', '꼴보기싫', '극혐', '토나와', '역겨워', '더러워', '냄새나', '못생겼', '돼지새끼', '뚱땡이',
  'fuck', 'shit', 'bitch', 'asshole', 'idiot', 'stupid', 'loser', 'shut up'
];

// 공백, 숫자, 특수문자를 제거하여 우회 표현("시 1 발", "병@신" 등) 탐지
function normalizeForCheck(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s0-9!@#$%^&*()_\-+=[\]{};:'",.<>/?\\|`~·•★☆♥♡]+/g, '');
}

// 반복 문자 축약 ("시이이이발" -> "시이발", "씨발발" 등)
function collapseRepeats(text) {
  return text.replace(/(.)\1{2,}/g, '$1');
}

const GENTLE_SUGGESTIONS = [
  '속상한 마음은 "그때 ~해서 조금 속상했어"처럼 부드럽게 표현해 볼까요?',
  '화가 나더라도 친구의 마음을 다치게 하는 말 대신 내 감정을 말해 보아요.',
  '고운 말을 쓰면 우리 반 사과나무에 예쁜 열매가 열려요! 다시 적어볼까요?',
  '서운한 점이 있다면 "다음에는 ~해주면 좋겠어"라고 부탁해 보세요.'
];

export function checkProfanity(rawText, customWords = []) {
  const text = String(rawText || '');
  if (!text.trim()) {
    return {
      blocked: false,
      matchedWords: [],
      maskedText: text,
      suggestion: ''
    };
  }

  const allWords = Array.from(
    new Set([
      ...DEFAULT_BAD_WORDS,
      ...(Array.isArray(customWords) ? customWords : [])
        .map((w) => String(w || '').trim().toLowerCase())
        .filter(Boolean)
    ])
  );

  const lowerRaw = text.toLowerCase();
  const normalized = normalizeForCheck(text);
  const collapsed = collapseRepeats(normalized);

  const matched = [];
  for (const word of allWords) {
    if (!word) continue;
    const normWord = normalizeForCheck(word);
    // 짧은 영어/초성은 원문 또는 정규화에서 정확히 검사
    if (word.length <= 2 && /^[ㄱ-ㅎ]+$/.test(word)) {
      if (lowerRaw.includes(word) || normalized.includes(word)) {
        matched.push(word);
      }
      continue;
    }
    if (
      lowerRaw.includes(word) ||
      (normWord.length >= 2 && (normalized.includes(normWord) || collapsed.includes(normWord)))
    ) {
      matched.push(word);
    }
  }

  if (matched.length === 0) {
    return {
      blocked: false,
      matchedWords: [],
      maskedText: text,
      suggestion: ''
    };
  }

  let maskedText = text;
  for (const word of matched) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    maskedText = maskedText.replace(new RegExp(escaped, 'gi'), '*'.repeat(Math.max(2, word.length)));
  }

  const suggestion = GENTLE_SUGGESTIONS[Math.floor(Math.random() * GENTLE_SUGGESTIONS.length)];

  return {
    blocked: true,
    matchedWords: matched,
    maskedText,
    suggestion
  };
}
