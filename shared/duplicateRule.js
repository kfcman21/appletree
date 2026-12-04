// 클라이언트·서버 공용: 같은 항목 / 같은 문구 중복 전송 방지 규칙

export function normalizeDuplicateText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s!@#$%^&*()_\-+=[\]{};:'",.<>/?\\|`~·•★☆♥♡🍎💛💧🤝✨🌱🌸]+/g, '');
}

/**
 * 감정 편지 중복 검사
 * 1) 같은 친구 + 같은 감정 유형 + 같은 마음 스티커(항목) 중복 차단
 * 2) 내가 이미 보낸 편지와 똑같은 내용(공백/기호 제외) 복사·붙여넣기 중복 차단
 */
export function checkDuplicateMessage(existingOutbox = [], { toNumber, type, tag, content }) {
  const targetTo = Number(toNumber);
  const cleanTag = String(tag || '').trim();
  const normContent = normalizeDuplicateText(content);

  for (const prev of existingOutbox) {
    if (!prev || prev.hiddenByTeacher) continue;

    // 규칙 1: 같은 친구에게 같은 항목(감정 유형 + 스티커 태그) 중복 방지
    if (
      Number(prev.toNumber) === targetTo &&
      prev.type === type &&
      String(prev.tag || '').trim() === cleanTag
    ) {
      return {
        isDuplicate: true,
        reason: 'same_item',
        message: `${targetTo}번 친구에게는 이미 "${cleanTag}" 항목으로 마음을 보냈어요! 다른 항목이나 다른 친구에게 마음을 전해 볼까요? 🌱`
      };
    }

    // 규칙 2: 똑같은 문구 반복 복붙 방지
    if (normContent.length >= 2 && normalizeDuplicateText(prev.content) === normContent) {
      return {
        isDuplicate: true,
        reason: 'same_content',
        message: '이전에 보냈던 편지와 똑같은 내용이에요! 친구에게 전하는 새로운 진심을 담아 적어 볼까요? ✨'
      };
    }
  }

  return { isDuplicate: false, reason: null, message: '' };
}

/**
 * 광장 채팅 연속 동일 문구 도배 방지
 */
export function checkDuplicateChat(recentChats = [], studentNumber, text) {
  const norm = normalizeDuplicateText(text);
  if (!norm) return { isDuplicate: false, message: '' };
  const myLast = recentChats.find((c) => Number(c.studentNumber) === Number(studentNumber));
  if (myLast && normalizeDuplicateText(myLast.text) === norm) {
    return {
      isDuplicate: true,
      message: '방금 보낸 말과 똑같은 내용이에요! 다른 따뜻한 말을 나눠 볼까요? 😊'
    };
  }
  return { isDuplicate: false, message: '' };
}
