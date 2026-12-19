// 추천받기 글 입력(12/13 형원 "클로드 쓰는 것처럼 텍스트 입력")에서 AI가 꺼져 있거나 답하지 못할 때 쓰는 낱말 읽기.
// AI가 아니라 정해 둔 낱말이 글에 있는지만 본다. 고른 답과 그 답을 고르게 한 낱말을 같이 돌려줘서 화면이 그대로 보여 준다.
// 답 모양은 서버 AI(api/_freetext.js cleanReading)와 같다: { period, fields, token, situations, understood }
// 낱말은 문자열이면 그대로, 정규식이면 그 모양만 찾는다(12/19 재검수: 'ui'가 build, 'db'가 feedback 안에서 걸렸음)

// 기간: '며칠'·'몇 주'처럼 기간을 바로 말하는 낱말(strong)을 먼저, 그다음 '하루'·'주말'(mid), 마지막에 '과제'·'해커톤' 같은 낱말(words)을 본다.
// 12/13 김용현 #62 리뷰: "과제로 몇 주 동안"을 '과제' 때문에 며칠로 읽었음
// 12/16 김용현 #75 리뷰: "주말마다 몇 달째", "하루에 한 시간씩 몇 주 동안"을 며칠로 읽었음('하루'·'주말'은 기간보다 '얼마나 자주'일 때가 많음)
const PERIOD = [
  { id: 'short', to: '며칠 안에 끝나요', strong: ['며칠', '이틀', '사흘'], mid: ['하루', '주말'], words: ['해커톤', '과제', '마감', '급해', '급한', '시간이 부족', '시간이 없'] },
  { id: 'long', to: '몇 주 넘게 이어져요', strong: ['몇 주', '몇주', '몇 달', '몇달', '개월'], mid: [], words: ['장기', '오래 쓸', '오래 할', '꾸준히', '유지보수', '운영 중'] },
]
// 토큰: near 낱말('부족'·'넉넉' 등)은 같은 문장 안, 앞뒤 가까이에 토큰을 뜻하는 말이 있을 때만 센다.
// 12/13 김용현 #62 리뷰: "시간이 부족해요"를 토큰이 바닥나는 걸로 읽었음
// 12/16 김용현 #75 리뷰: "시간이 부족해요. 토큰은 넉넉해요"(마침표 너머를 봄), "토큰 한도는 여유 있어요"('한도'만으로 부족)를 바닥난다고 읽었음.
//   "토큰이 너무 많이 들어요"·"토큰을 줄이고 싶어요"·"토큰 낭비가 심해요"는 아끼고 싶다는 말이라 바닥나요(아끼기)로 읽는다
const TOKEN_NOUNS = ['토큰', '사용량', '컨텍스트', '요금', '한도']
// 3번 질문(무엇이 가장 중요한지)의 답. 12/18 형원: '빨리 끝내기'·'실수로 망가뜨리지 않기'를 더함.
// 먼저 맞는 하나만 고른다: 토큰이 바닥난다는 말이 가장 분명하고, 그다음 망가뜨리면 안 된다는 말(위험), 빨리 끝내기 순.
// '빨리'만 보면 "토큰이 빨리 줄어요"도 걸려서 '빨리 끝'·'빨리 찾'처럼 일을 빨리 한다는 말만 본다
// to는 3번 버튼 글(GuidePage TOKENS label에서 괄호 뺀 것)과 같게 쓴다(12/19 재검수: 이유 한 줄과 버튼 글이 달랐음)
const TOKEN = [
  // negNear: 토큰 말 가까이의 넉넉·여유가 부정되면 아끼기로 읽는다(12/19 재검수: "토큰은 넉넉하지 않아요"를 넉넉하다고 읽었음)
  { id: 'tight', to: '토큰을 아끼고 싶어요', words: ['바닥'], near: ['부족', '모자라', '아끼', '아껴', '절약', '비싸', '초과', '많이 들', '많이 써', '많이 먹', '줄이', '줄여', '덜 쓰', '낭비', '빨리 줄', '금방 줄', '닳'], skipNeg: true, negRe: /지 않(?!게|도록)/, negNear: ['넉넉', '여유'] },
  { id: 'safe', to: '실수로 망가뜨리면 안 돼요', words: ['망가뜨', '망가지', '망가질', '지우면 안', '지워지면 안', '삭제되면 안', '날아가면 안', '실수로', '운영 db', '운영 디비'] },
  // 12/19 재검수: "기획서를 빨리 쓰고 싶어요"를 못 읽었음. '빠르게'도 "토큰이 빠르게 줄어요"가 걸리지 않게 일하는 말과 붙은 것만 본다
  { id: 'fast', to: '빨리 끝내는 게 중요해요', words: ['빨리 끝', '빨리 찾', '빨리 만들', '빨리 쓰', '빨리 하', '빠르게 끝', '빠르게 찾', '빠르게 만들', '빠르게 쓰', '빠르게 하', '서둘러', '오래 걸', '급하게'] },
  { id: 'plenty', to: '결과가 좋은 쪽으로', words: ['품질', '퀄리티', '결과가 좋'], near: ['넉넉', '여유', '상관없'], skipNeg: true },
  { id: 'simple', to: '설치·관리가 간단한 게 좋아요', words: ['간단', '관리가 쉬', '설치가 쉬', '복잡한 건 싫'] },
]
const DB = /\bdb|db\b/g   // 12/19 재검수: feedback 속 db는 빼고 mongodb·dbhub처럼 앞이나 끝에 붙은 건 센다
// 분야 번호는 rules.js CATEGORIES
const FIELD = [
  { id: 1, words: ['기획', '계획', 'prd', '요구사항', '순서', '설계'] },
  { id: 2, words: ['컨텍스트', '맥락', '대화가 길'] },   // '토큰'은 아래 readWords에서 따로 본다(넉넉하다고 읽으면 켜지 않음, #62·#75 리뷰)
  { id: 3, words: ['큰 코드', '남이 만든', '낯선', '레거시', '코드 찾', '라이브러리', '문서'] },
  { id: 4, words: ['화면', '디자인', /\bui\b/g, /\bux\b/g, '프론트', '웹', '랜딩', '페이지', '쇼핑몰'] },
  { id: 5, words: ['서버', DB, '디비', '데이터베이스', 'sql', '백엔드', '인프라', '클라우드', '배포', 'api', '테라폼', 'terraform'] },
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
  { id: 'code-find', words: ['어디 있', '함수 찾', '함수 위치', '코드 위치', '파일 위치'] },   // 12/19 재검수: '위치'만으로는 "위치 기반 앱"이 걸렸음
  { id: 'code-flow', words: ['흐름', '어떻게 돌아가', '코드 구조', '프로젝트 구조'] },   // 12/19 재검수: '구조'만으로는 "자료구조 과제"가 걸렸음
  { id: 'db-ask', words: [DB, '디비', '데이터베이스', 'sql', '쿼리', '테이블'] },
  { id: 'long-output', words: ['로그', '긴 출력', '명령 출력'] },
  { id: 'big-tool-output', words: ['mcp', '연결한 도구', '큰 결과'] },
  { id: 'usage-view', words: ['사용량', '남은 토큰', '얼마나 썼'] },
  { id: 'terraform', words: ['terraform', '테라폼', '인프라 설정'] },
]

// 12/19 재검수: 다른 말 속에 든 낱말('로그인'·'블로그'·'프로그램'의 '로그', HTML 표, 웹 크롤러, 느린 페이지)은 같은 길이의 빈칸으로 지우고 읽는다
const NOT_WORDS = ['로그인', '로그아웃', '블로그', '프로그', '카탈로그', '다이얼로그', '백로그', '아날로그', 'html 테이블', '웹 크롤', '웹크롤', '웹 스크래', /페이지[^.,!?\n]{0,6}(느려|느리|느림|속도|로딩)/g]
const blank = t => NOT_WORDS.reduce((s, w) => s.replaceAll(w, m => ' '.repeat(m.length)), t)
const CUT = /[.,!?。\n]/   // 마디 끝: 부정은 같은 마디 안에서만 본다
const SENT = /[.!?。\n]/   // 문장 끝: 토큰 말과 묶는 건 같은 문장 안에서만 본다
// 12/19 재검수: 부정하는 말. '~지 않게·않도록'은 막고 싶다는 뜻이라 빼고, '없'은 "테스트가 없어서"(그래서 필요함)가 걸려서 '필요 없'·'상관없'만 본다
const NEG = /않(?!게|도록)|(?:필요|상관) ?없|(?:^|\s)(?:안|못) /
const NEG_PLENTY = /않|없|(?:^|\s)(?:안|못) /   // 넉넉·여유는 "여유가 없어요"처럼 '없'도 부정
// "사이트가 안 열려요"·"테스트가 통과하지 않아요"는 그 일을 안 한다는 게 아니라 고장 났다는 말이라 부정으로 보지 않는다
const BROKEN = /(?:안|못) (?:돼|되|열|나와|나오|보여|보이|떠|뜨|켜|맞|돌아)|(?:되|열리|나오|보이|뜨|켜지|맞|돌아가|작동하|동작하|통과하)지 않/
// 낱말 뒤가 조사뿐이면 낱말만 보여 준다('토큰이' → '토큰', '이틀짜리' → '이틀')
const JOSA = /^(?:은|는|이|가|을|를|도|에|에서|으로|로|와|과|랑|이랑|만|의|까지|부터|처럼|보다|마다|짜리|째|씩|예요|이에요)*$/

const wordEnd = (t, k) => k + t.slice(k).search(/[\s.,!?。/()]|$/)
function spots(t, w) {
  if (typeof w !== 'string') return [...t.matchAll(w)].map(m => [m.index, m.index + m[0].length])
  const out = []
  for (let i = t.indexOf(w); i !== -1; i = t.indexOf(w, i + 1)) out.push([i, i + w.length])
  return out
}
// 12/19 재검수: 이유 한 줄에는 잘린 말('많이 들') 대신 글에 적힌 말('많이 들어요')을 보여 준다
function phrase(t, i, end) {
  if (/ (안|못)$/.test(t.slice(i, end))) return t.slice(i, wordEnd(t, end + 1))   // '지우면 안' → '지우면 안 돼요'
  const k = wordEnd(t, end)
  return JOSA.test(t.slice(end, k)) ? t.slice(i, end) : t.slice(i, k)
}
// 12/19 재검수: 낱말 바로 앞('안 '·'못 ')이나 같은 마디 안 바로 뒤 8글자에 부정하는 말이 있으면 부정까지의 [시작, 끝], 없으면 null
function negSpan(t, i, end, neg = NEG) {
  if (/(^|\s)(안|못) $/.test(t.slice(0, i).split(CUT).pop())) return [i - 2, wordEnd(t, end)]
  const after = t.slice(end).split(CUT)[0]
  const m = after.slice(0, 8).match(neg)
  if (!m || BROKEN.test(after.slice(0, m.index + m[0].length + 2))) return null
  return [i, wordEnd(t, end + m.index + m[0].length)]
}
// noNeg면 바로 부정된 곳("DB는 안 써요")은 세지 않는다
function found(t, words = [], noNeg = false) {
  const out = []
  for (const w of words) {
    const at = spots(t, w).find(([i, end]) => !noNeg || !negSpan(t, i, end))
    if (at && !out.includes(phrase(t, ...at))) out.push(phrase(t, ...at))
  }
  return out.filter(p => !out.some(q => q !== p && q.includes(p)))   // '웹페이지'와 '페이지'는 한 번만
}
// 같은 문장 안에서 w 바로 앞 10글자나 바로 뒤 6글자 안에 토큰을 뜻하는 말이 있으면 '토큰·부족'처럼 둘을 같이 돌려준다
// neg를 안 주면 부정을 보지 않고, false면 부정된 곳은 빼고, true면 부정된 곳만("넉넉하지 않아요") 돌려준다(12/19 재검수)
function foundNear(t, words = [], neg, negRe = NEG_PLENTY) {
  const out = []
  for (const w of words) {
    for (const [i, end] of spots(t, w)) {
      const around = t.slice(0, i).split(SENT).pop().slice(-10) + ' ' + t.slice(end).split(SENT)[0].slice(0, 6)
      const noun = TOKEN_NOUNS.find(n => around.includes(n))
      const span = neg === undefined ? null : negSpan(t, i, end, negRe)
      if (!noun || (neg !== undefined && Boolean(span) !== neg)) continue
      out.push(noun, span ? t.slice(...span) : phrase(t, i, end))
      break
    }
  }
  return [...new Set(out)]
}

// sits: 화면 4번 질문 보기 [{ id, category, label }], cats: [{ id, name }]
export function readWords(text, sits, cats) {
  const t = blank(String(text || '').toLowerCase())
  const hits = []   // [{ words: ['해커톤'], to: ['며칠 안에 끝나요'] }]
  // 12/19 재검수: 같은 낱말 묶음은 한 번만 적고 고른 답을 이어 붙인다("'토큰'·'많이 들' → …, '토큰'·'많이 들' → …"처럼 되풀이했음)
  const add = (words, to) => {
    const h = hits.find(x => x.words.join() === words.join())
    if (h) h.to.push(to); else hits.push({ words, to: [to] })
  }
  const first = (list, look) => {
    for (const x of list) {
      const w = look(x)
      if (w.length) { add(w, x.to); return x.id }
    }
    return ''
  }
  const period = first(PERIOD, x => found(t, x.strong)) || first(PERIOD, x => found(t, x.mid)) || first(PERIOD, x => found(t, x.words))
  const lookToken = x => [...found(t, x.words), ...foundNear(t, x.near, x.skipNeg ? false : undefined, x.negRe), ...foundNear(t, x.negNear, true)]
  const token = first(TOKEN, lookToken)

  const catName = Object.fromEntries((cats || []).map(c => [c.id, c.name]))
  const visible = new Map((sits || []).map(s => [s.id, s]))
  const situations = []
  for (const s of SITUATION) {
    const w = found(t, s.words, true)
    if (w.length && visible.has(s.id)) { situations.push(s.id); add(w, visible.get(s.id).label) }
  }
  const fields = new Set(situations.map(id => visible.get(id).category))
  // 토큰 분야: 바닥난다고 읽었거나, '토큰'을 말했는데 넉넉하다·설치가 더 중요하다고 하지 않았을 때 켠다(#75 리뷰: "토큰이 너무 많이 들어요")
  const tokenWord = found(t, ['토큰'], true)
  if (token === 'tight') { fields.add(2); add(lookToken(TOKEN[0]), catName[2] || '분야 2') }
  else if (tokenWord.length && token !== 'plenty' && token !== 'simple' && !foundNear(t, TOKEN.find(x => x.id === 'plenty').near, false).length) {
    // "토큰은 상관없고 빨리 끝내고 싶어요"처럼 다른 답을 골랐어도 토큰이 넉넉하다고 했으면 켜지 않음
    fields.add(2); add(tokenWord, catName[2] || '분야 2')
  }
  for (const f of FIELD) {
    const w = found(t, f.words, true)
    if (w.length && !fields.has(f.id)) { fields.add(f.id); add(w, catName[f.id] || `분야 ${f.id}`) }
  }
  const src = String(text || '')
  const asTyped = w => { const i = t.indexOf(w); return i >= 0 && t.length === src.length ? src.slice(i, i + w.length) : w }
  const understood = hits.map(h => `${h.words.map(w => `'${asTyped(w)}'`).join('·')} → ${h.to.join(' / ')}`).join(', ')
  return { period, token, fields: [...fields].sort((a, b) => a - b), situations, understood }
}
