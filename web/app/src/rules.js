// 화면(api.js)과 Vercel 함수(api/guide-free-text.js)가 같이 쓰는 분야 목록·상황 규칙 읽기.
// Vite 전용 import(?raw)가 없어서 Node(Vercel 함수)에서도 그대로 불러 쓸 수 있다

// 분야 6개 (data.js·서버 categories.json과 같은 목록)
export const CATEGORIES = [
  { id: 1, name: '기획·작업 방식', desc: 'Claude가 일하는 순서와 계획을 정해 줘요', when: 'Claude가 매번 제멋대로 일해서 순서와 규칙을 잡고 싶을 때' },
  { id: 2, name: '토큰·컨텍스트', desc: '토큰을 아끼고 맥락을 이어 줘요', when: '토큰이 너무 빨리 줄거나, 대화가 길어져 앞 내용을 잊을 때' },
  { id: 3, name: '코드 이해·검색', desc: '코드와 기술 문서를 찾고 이해하게 도와줘요', when: '큰 프로젝트에서 코드나 라이브러리 문서를 잘 찾게 하고 싶을 때' },
  { id: 4, name: '디자인·프론트엔드', desc: '화면을 만들고 다듬어 줘요', when: '화면을 만들거나 디자인 품질을 높이고 싶을 때' },
  { id: 5, name: '백엔드·인프라', desc: '서버·DB·클라우드 작업을 도와줘요', when: 'DB나 서버, 클라우드 작업을 Claude에게 시키고 싶을 때' },
  { id: 6, name: 'QA·테스트', desc: '테스트·리뷰·보안을 점검해 줘요', when: '테스트와 코드 리뷰, 보안 점검을 빠뜨리지 않고 싶을 때' },
]

// --- 상황별 추천 규칙 (data/situation_rules.csv = 용현 규칙 v1, 서버와 같은 파일) ---
// 결과 종류: 추가(깔면 더 좋아요) / 기본충분(시험해 보니 기본 기능으로 충분) / 주의(같은 상황 카드에 붙는 주의).
// 화면에서 빼는 줄: 근거가 제작자 설명(doc)뿐이거나 표시 수준에 '화면에 안 올림'이 있는 줄(팀 원칙 11-08, 블라인드 비교 대기)
export const hiddenRule = r => r.evidenceType === 'doc' || (r.display || '').includes('화면에 안 올림')
export function splitCsv(line) {
  const out = []; let cur = ''; let q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out
}
// CSV 글 → 화면에 올리는 규칙 줄
export function parseRules(csvText) {
  const lines = csvText.replace(/﻿/g, '').split(/\r?\n/).filter(l => l.trim())
  return lines.slice(1).map(l => {
    const c = splitCsv(l)
    return { ruleId: c[0], category: Number(c[1]), id: c[2], label: c[3], base: c[4], tools: c[5], better: c[6],
      cost: c[7], evidenceType: c[8], source: c[9], review: c[10], resultType: c[11] || '추가', display: c[13] || '' }
  }).filter(r => !hiddenRule(r))
}
// 상황마다 대표 줄 하나(주의 줄 제외)
export const mainRulesOf = rules => rules.filter(r => r.resultType !== '주의')
// 추천받기 4번 질문의 선택지
export const situationOptions = rules => mainRulesOf(rules).map(r => ({ id: r.id, category: r.category, label: r.label }))
