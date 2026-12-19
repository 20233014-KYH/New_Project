// 이름 뒤 조사(이/가, 와/과, 을/를, 은/는)를 받침에 맞춰 붙인다(12/19 허준서 검수 뒤 다시 보기: '빨리 끝내기이 중요하면'처럼 틀린 조사).
// 한글로 끝나면 받침을 보고, 영어 이름(ECC, context7, headroom 등)은 한국어로 읽을 때의 끝소리를 어림한다.
const DIGIT_BATCHIM = { 0: true, 1: true, 2: false, 3: true, 4: false, 5: false, 6: true, 7: true, 8: true, 9: false }
const LETTER_NAME_BATCHIM = new Set(['l', 'm', 'n', 'r'])   // 엘·엠·엔·알: 약자로 읽을 때 받침이 있는 글자

export function hasBatchim(word) {
  const w = String(word || '').trim().replace(/[)\]'"’”.\s]+$/, '')
  if (!w) return false
  const ch = w[w.length - 1]
  const code = ch.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0
  if (/[0-9]/.test(ch)) return DIGIT_BATCHIM[ch]
  const lower = w.toLowerCase()
  const lastWord = lower.split(/[^a-z]+/).filter(Boolean).pop() || ''
  // 약자(ECC, rtk, mcp처럼 모음 없는 짧은 덩어리)는 글자 이름으로 읽는다
  if (lastWord.length <= 4 && !/[aeiou]/.test(lastWord)) return LETTER_NAME_BATCHIM.has(lastWord[lastWord.length - 1])
  if (/(ng|m|n|l|le|ck)$/.test(lastWord)) return true    // 룸·맨·킬·블(-ble)·스택
  return false                                            // 트·프·스·드·어 등 모음으로 끝나게 읽는 경우
}

const PAIRS = { '이': ['이', '가'], '가': ['이', '가'], '와': ['과', '와'], '과': ['과', '와'], '을': ['을', '를'], '를': ['을', '를'], '은': ['은', '는'], '는': ['은', '는'] }

// josa('빨리 끝내기', '이') → '빨리 끝내기가', josa('context7', '와') → 'context7과'
export function josa(word, particle) {
  const [withB, withoutB] = PAIRS[particle] || [particle, particle]
  return `${word}${hasBatchim(word) ? withB : withoutB}`
}

// 여러 이름을 ', '로 잇고 마지막 이름에 맞춰 조사를 붙인다
export function joinJosa(names, particle) {
  const list = (names || []).filter(Boolean)
  if (!list.length) return ''
  return josa(list.join(', '), particle)
}
