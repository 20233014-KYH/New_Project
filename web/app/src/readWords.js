// 추천받기 글 입력(12/13 형원 "클로드 쓰는 것처럼 텍스트 입력")에서 AI가 꺼져 있거나 답하지 못할 때 쓰는 낱말 읽기.
// AI가 아니라 정해 둔 낱말이 글에 있는지만 본다. 고른 답과 그 답을 고르게 한 낱말을 같이 돌려줘서 화면이 그대로 보여 준다.
// 답 모양은 서버 AI(api/_freetext.js cleanReading)와 같다: { period, fields, token, situations, understood }

const PERIOD = [
  { id: 'short', to: '며칠 안에 끝나요', words: ['해커톤', '과제', '며칠', '하루', '이틀', '사흘', '주말', '마감', '급해', '급한'] },
  { id: 'long', to: '몇 주 넘게 이어져요', words: ['몇 주', '몇주', '몇 달', '몇달', '장기', '오래 쓸', '오래 할', '꾸준히', '유지보수', '운영 중'] },
]
const TOKEN = [
  { id: 'tight', to: '토큰이 자주 바닥나요', words: ['바닥', '한도', '부족', '모자라', '아끼', '아껴', '절약', '비싸'] },
  { id: 'plenty', to: '토큰이 넉넉해요', words: ['넉넉', '여유', '품질', '결과가 좋'] },
  { id: 'simple', to: '설치·관리가 간단한 게 중요해요', words: ['간단', '관리가 쉬', '설치가 쉬', '복잡한 건 싫'] },
]
// 분야 번호는 rules.js CATEGORIES
const FIELD = [
  { id: 1, words: ['기획', '계획', 'prd', '요구사항', '순서', '설계'] },
  { id: 2, words: ['토큰', '컨텍스트', '맥락', '대화가 길'] },
  { id: 3, words: ['큰 코드', '남이 만든', '낯선', '레거시', '코드 찾', '라이브러리', '문서'] },
  { id: 4, words: ['화면', '디자인', 'ui', 'ux', '프론트', '웹', '랜딩', '페이지', '쇼핑몰'] },
  { id: 5, words: ['서버', 'db', '디비', '데이터베이스', 'sql', '백엔드', '인프라', '클라우드', '배포', 'api', '테라폼', 'terraform'] },
  { id: 6, words: ['테스트', '리뷰', '보안', '버그', 'qa', '점검', '출시'] },
]
// 할 일(situation_rules.csv 상황ID). 화면에 안 올라간 상황은 sits에 없어서 걸러진다
const SITUATION = [
  { id: 'prd', words: ['기획서', 'prd', '요구사항'] },
  { id: 'resume', words: ['끊긴', '이어서 하', '다시 이어'] },
  { id: 'multi-day', words: ['여러 날', '몇 주', '몇주', '장기'] },
  { id: 'memory', words: ['기억', '잊어', '까먹', '앞에서 정한'] },
  { id: 'site-debug', words: ['배포된', '고장', '안 열려', '에러 원인'] },
  { id: 'e2e-test', words: ['화면 테스트', 'e2e', '클릭 테스트'] },
  { id: 'security', words: ['보안'] },
  { id: 'variant', words: ['같은 버그', '비슷한 버그'] },
  { id: 'lib-new', words: ['라이브러리', '새 버전'] },
  { id: 'code-find', words: ['어디 있', '위치', '함수 찾'] },
  { id: 'code-flow', words: ['흐름', '어떻게 돌아가', '구조'] },
  { id: 'db-ask', words: ['db', '디비', '데이터베이스', 'sql', '쿼리', '테이블'] },
  { id: 'long-output', words: ['로그', '긴 출력', '명령 출력'] },
  { id: 'big-tool-output', words: ['mcp', '연결한 도구', '큰 결과'] },
  { id: 'usage-view', words: ['사용량', '남은 토큰', '얼마나 썼'] },
  { id: 'terraform', words: ['terraform', '테라폼', '인프라 설정'] },
]

const found = (t, words) => words.filter(w => t.includes(w))

// sits: 화면 4번 질문 보기 [{ id, category, label }], cats: [{ id, name }]
export function readWords(text, sits, cats) {
  const t = String(text || '').toLowerCase()
  const hits = []   // [{ words: ['해커톤'], to: '며칠 안에 끝나요' }]
  const first = list => {
    for (const x of list) {
      const w = found(t, x.words)
      if (w.length) { hits.push({ words: w, to: x.to }); return x.id }
    }
    return ''
  }
  const period = first(PERIOD)
  const token = first(TOKEN)

  const catName = Object.fromEntries((cats || []).map(c => [c.id, c.name]))
  const visible = new Map((sits || []).map(s => [s.id, s]))
  const situations = []
  for (const s of SITUATION) {
    const w = found(t, s.words)
    if (w.length && visible.has(s.id)) { situations.push(s.id); hits.push({ words: w, to: visible.get(s.id).label }) }
  }
  const fields = new Set(situations.map(id => visible.get(id).category))
  for (const f of FIELD) {
    const w = found(t, f.words)
    if (w.length && !fields.has(f.id)) { fields.add(f.id); hits.push({ words: w, to: catName[f.id] || `분야 ${f.id}` }) }
  }
  const understood = hits.map(h => `${h.words.map(w => `'${w}'`).join('·')} → ${h.to}`).join(', ')
  return { period, token, fields: [...fields].sort((a, b) => a - b), situations, understood }
}
