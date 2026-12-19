import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams, useLocation, useNavigate } from 'react-router-dom'
import { getGoals, getSituations, getCategories, getRecommend, judgeBox, getTools, getTool, fmt, PRIORITY_LABEL, plainFact, freeTextStatus, readFreeText, otherPicks } from '../api.js'
import InstallSteps from '../components/InstallSteps.jsx'
import PromptBox, { PROMPT_MAX } from '../components/PromptBox.jsx'
import { readWords } from '../readWords.js'
import { josa, joinJosa } from '../josa.js'
import skipWhyRaw from '../data/skip_why.json'

const SKIP_WHY = skipWhyRaw.why || {}

// 객관식 대화로 추천받기. 11/30 형원 "상황·목적만이 아니라 사용 기간·사용 분야·토큰 제한량으로 세분화".
// 엔진은 그대로 두고(상황 × 중요한 것 → 도구, 겹침 판정), 질문 네 개의 답을 엔진 입력으로 바꾼다:
//   사용 기간 → 기간에 맞는 상황을 미리 고름 / 사용 분야 → 보여 줄 상황을 분야로 좁힘(디자인은 특징만)
//   토큰 여유 → 무엇을 중요하게 고를지(아끼기·틀리지 않기·결과 품질·간단함) + 토큰이 빠듯하면 토큰 관련 상황을 미리 고름
// 버튼 답은 AI 없이 동작. 첫 화면 상황 카드(?goal=hackathon)로 오면 네 질문을 미리 채우고 추천까지 바로 보여 준다.
// 글로 적기(12/4 형원 '기타: 직접 적기' → 12/13 "클로드 쓰는 것처럼" 맨 위 입력 칸): 서버 AI가 글을 읽고 네 질문의 답을 고른다.
// 도구는 AI가 아니라 같은 엔진이 고른다. AI가 꺼져 있거나(키 없음) 답하지 못하면 정해 둔 낱말로 고르고(readWords.js) 그렇다고 보여 준다.
// 홈의 입력 칸에서 적고 오면(state.text) 바로 읽는다
const DESIGN_CAT = 4
const DESIGN_TOOLS = ['ui-ux-pro-max-skill', 'taste-skill', 'impeccable', 'unslop-ui']
// 2번 질문 버튼은 분야 이름 대신 하는 일로 적는다(12/18 형원 "추천받기가 쓰기 어렵다": '기획·작업 방식', 'QA' 같은 이름이 처음 온 사람에게 낯섦)
const FIELD_LABEL = { 1: '일 순서·계획 잡기', 2: '토큰 아끼기·긴 대화 이어 가기', 3: '큰 코드·문서 찾아 읽기', [DESIGN_CAT]: '화면 디자인 (디자이너가 없어요)', 5: '서버·DB·클라우드', 6: '테스트·리뷰·보안 점검' }
const PERIODS = [
  // 짧은 일은 미리 고를 상황 대신 '빨리 끝내기'를 중요하게 본다(토큰이 보통일 때). 아이디어·계획 상황은 근거가 제작자 설명뿐이라 화면에 없음
  { id: 'short', label: '며칠 안에 끝나요 (해커톤·과제)', sits: [] },
  // sits = 4번에 보여 줄 일, check = 그중 미리 ✓할 일. 12/19 허준서 검수: 말하지 않은 일(끊긴 작업·기억)까지 ✓하지 않게 '여러 날 작업'만 미리 고름
  { id: 'long', label: '몇 주 넘게 이어져요', sits: ['multi-day', 'resume', 'memory'], check: ['multi-day'] },
  { id: 'unknown', label: '아직 몰라요', sits: [] },
]
// 3번 질문 = 무엇을 가장 중요하게 보고 고를지. 12/18 형원 "안 깔아도 돼요가 자주 보임": 토큰만 물어서 '빨리 끝내기'·'실수로 망가뜨리지 않기'처럼
// 시험에서 도구가 나았던 기준을 고를 수가 없었음 → 두 답을 더함. 값 이름(token)은 AI(api/_freetext.js)·서버(AiGuideService)와 맞추려고 그대로 둔다
const TOKENS = [
  // 12/19 허준서 검수: '토큰이 많이 들어요'만 적어도 세 가지(긴 출력·연결한 도구의 큰 결과·사용량)를 다 ✓해서, MCP 얘기가 없는데도 headroom을 추천했음
  // → 셋은 4번에 보여만 주고, 어디서 토큰이 드는지는 사용자가 고르게(글에 적힌 일은 AI·낱말 읽기가 따로 ✓함)
  { id: 'tight', label: '토큰을 아끼고 싶어요 (자주 바닥나요)', priority: 'save', sits: ['long-output', 'big-tool-output', 'usage-view'], check: [] },
  { id: 'fast', label: '빨리 끝내는 게 중요해요', priority: 'fast', sits: [] },
  { id: 'safe', label: '실수로 망가뜨리면 안 돼요 (회사 DB·운영 중인 서비스)', priority: 'safe', sits: [] },
  { id: 'plenty', label: '결과가 좋은 쪽으로 (토큰은 넉넉해요)', priority: 'quality', sits: [] },
  { id: 'simple', label: '설치·관리가 간단한 게 좋아요', priority: 'simple', sits: [] },
  { id: 'normal', label: '딱히 없어요', priority: 'accurate', sits: [] },
]
// 딱히 없는데 며칠 안에 끝내야 하면 '빨리 끝내기', 아니면 '틀리지 않는 것'
const priorityOf = (t, p) => t === 'normal' && p === 'short' ? 'fast' : (TOKENS.find(x => x.id === t)?.priority || 'accurate')
// 글로 적었는데 처음이라고 하면 '처음이에요'로 안내한다('처음부터 끝까지', '처음 받았는데'는 빼려고 붙여 쓴 말만 봄)
const BEGINNER = /처음이라|처음이에요|처음인데|처음 써|처음 쓰|입문|초보|뭐부터|무엇부터|어디서부터/
// 글에서 답을 못 찾았을 때 눌러서 넣어 보는 예시. AI가 꺼져 있어도 정해 둔 낱말로 도구까지 나오는 글로 고름
const EXAMPLES = [
  '배포된 사이트가 고장 났어요. 원인을 빨리 찾고 싶어요',
  '회사 DB에 어떤 테이블이 있는지 물어보고 싶어요. 실수로 지우면 안 돼요',
  '남이 만든 큰 코드에서 결제 기능이 어디 있는지 빨리 찾고 싶어요',
]
const GOAL_PERIOD = { hackathon: 'short', 'long-project': 'long' }
const GOAL_TOKEN = { 'save-limit': 'tight' }
// 목적에 미리 켤 분야(상황에서 나오는 분야에 더함). 해커톤은 목적에 든 아이디어·계획 상황이 화면에 안 올라가서(블라인드 비교 대기)
// 분야가 토큰·코드·QA만 켜졌다 → 화면과 서버를 같이 만드는 일이 많아 디자인·백엔드를 켜 둠(12/8 검수, 형원 확인)
const GOAL_FIELDS = { hackathon: [DESIGN_CAT, 5] }
// 상황 카드로 왔을 때 미리 ✓할 일(12/19 허준서 검수 뒤 다시 보기: 목적에 든 일을 전부 ✓해서 해커톤에도 MCP 결과 줄이기(headroom)·사용량 보기가 붙었음).
// 목적의 나머지 일은 4번에 보여만 주고 사용자가 고른다. 토큰 아끼기는 어디서 토큰이 드는지 사람마다 달라서 미리 고르지 않는다
const GOAL_CHECK = { hackathon: ['lib-new', 'e2e-test'], 'long-project': ['multi-day'], legacy: ['code-find', 'code-flow'],
  backend: ['db-ask', 'terraform'], 'save-limit': [], release: ['security', 'e2e-test'] }
const TOKEN_SITS = TOKENS.find(x => x.id === 'tight').sits
const shortLabel = s => (s || '').replace(/ \(.*\)$/, '')
// 규칙의 '기본 기능으로도' 칸이 아직 비교 전이라고 적힌 상황(예: 사용량 보기). 이런 상황의 추천 도구에는 시험 전이라고 붙인다
const UNTESTED = /시험하지 않았/

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}

export default function GuidePage() {
  const [params] = useSearchParams()
  const [goals, setGoals] = useState([])
  const [sits, setSits] = useState([])
  const [cats, setCats] = useState([])
  const [step, setStep] = useState(1)
  const [period, setPeriod] = useState(null)
  const [fields, setFields] = useState([])
  const [token, setToken] = useState(null)
  const [picked, setPicked] = useState([])
  const [result, setResult] = useState(null)
  const [box, setBox] = useState(getBox)
  const appliedGoal = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()
  const fromHome = useRef(location.state?.text || '')
  // 글로 적기: ft = 서버 상태(불러오기 전 null), ftNote = 글을 어떻게 읽었는지 한 줄, filledBy = 지금 답을 누가 골랐는지('ai' | 'words' | '')
  const [ft, setFt] = useState(null)
  const [ftText, setFtText] = useState('')
  const [ftBusy, setFtBusy] = useState(false)
  const [ftError, setFtError] = useState('')
  const [ftNote, setFtNote] = useState('')
  const [filledBy, setFilledBy] = useState('')   // 'ai' | 'words' | 'goal'(첫 화면 상황 카드). 버튼으로 하나라도 바꾸면 ''
  const [fellBack, setFellBack] = useState(false)   // AI가 켜져 있었지만 답하지 못해 낱말로 골랐는지
  const [askOpen, setAskOpen] = useState(false)   // 질문 네 개는 접어 두고, 글·상황 카드로 답을 채우거나 직접 펼치면 보여 준다(12/18: 시작하는 길이 세 개라 어디부터 할지 몰랐음)
  const [readNo, setReadNo] = useState(0)   // 글을 읽어 답을 채운 횟수. 채우면 추천까지 바로 보여 준다(클로드에 묻듯 적으면 답이 나오게)
  const [beginner, setBeginner] = useState(false)   // 적은 글에 '처음이라' 같은 말이 있었는지
  const [ftHint, setFtHint] = useState(false)   // 글에서 답을 못 찾았을 때 예시 글을 보여 줄지
  const [ftDefaults, setFtDefaults] = useState('')   // 글에 없어서 기본값으로 채운 답 한 줄
  const resultHead = useRef(null)
  const resultRef = useRef(null)
  const scrollToResult = useRef(false)
  const ftReq = useRef(0)   // 늦게 온 AI 답 버리기: 기다리는 사이 처음부터·상황 링크를 누르면 번호가 바뀜

  useEffect(() => {
    getGoals().then(setGoals)
    getSituations().then(setSits)
    getCategories().then(setCats)
    freeTextStatus().then(setFt)
  }, [])

  const visible = new Set(sits.map(s => s.id))
  const catOfSit = Object.fromEntries(sits.map(s => [s.id, s.category]))
  const defaults = (p, t) => [...new Set([...(PERIODS.find(x => x.id === p)?.sits || []), ...(TOKENS.find(x => x.id === t)?.sits || [])])].filter(id => visible.has(id))
  const prechecked = (p, t) => [...new Set([...(PERIODS.find(x => x.id === p)?.check || []), ...(TOKENS.find(x => x.id === t)?.check || [])])].filter(id => visible.has(id))

  // 첫 화면 상황 카드(?goal=…)로 들어오면 그 목적의 상황으로 네 질문을 미리 채우고, 글로 적었을 때처럼 추천까지 바로 보여 준다
  // (12/18 형원: 카드를 눌러도 화면 위쪽이 똑같고 '추천 보기'를 또 눌러야 해서 무엇을 눌러도 같은 화면으로 보였음)
  const goalParam = params.get('goal')
  useEffect(() => {
    const g = goals.find(x => x.id === goalParam)
    if (!g || !sits.length || appliedGoal.current === g.id) return
    appliedGoal.current = g.id
    ftReq.current++; setFtBusy(false); setFtNote(''); setFilledBy(''); setFtError(''); setFtHint(false); setBeginner(false)
    getRecommend([], { work: '', shell: '', logs: '', goal: g.id }).then(rec => {
      const gs = (rec.goal?.situations || []).map(c => c.id).filter(id => visible.has(id))
      const p = GOAL_PERIOD[g.id] || 'unknown'
      const t = GOAL_TOKEN[g.id] || 'normal'
      setPeriod(p)
      setToken(t)
      const chk = GOAL_CHECK[g.id] ? gs.filter(id => GOAL_CHECK[g.id].includes(id)) : gs
      // 12/19 재검수: 분야도 미리 ✓한 일에서만 켠다(해커톤에 말하지 않은 토큰 분야까지 켜졌음). ✓할 일이 없는 카드(한도 바닥)는 목적의 일 전체로
      setFields([...new Set([...(chk.length ? chk : gs).map(id => catOfSit[id]), ...(GOAL_FIELDS[g.id] || [])])].sort())
      setPicked([...new Set([...chk, ...prechecked(p, t)])])
      setResult(null)
      setStep(4)
      setFtDefaults('')
      setFilledBy('goal')
      setAskOpen(true)
      setReadNo(n => n + 1)
    })
  }, [goals, sits, goalParam])   // eslint-disable-line react-hooks/exhaustive-deps

  // 답을 바꿔도 4번에서 직접 고른 일은 지우지 않는다(12/19 다시 보기: 전엔 1·3번 답을 바꾸면 고른 일이 다 지워졌음).
  // 이전 답 때문에 미리 ✓된 일만 빼고, 새 답의 미리 ✓할 일을 더한다
  const reprecheck = (oldP, oldT, newP, newT) => setPicked(prev => {
    const before = prechecked(oldP, oldT), after = prechecked(newP, newT)
    return [...new Set([...prev.filter(id => !before.includes(id) || after.includes(id)), ...after])]
  })
  function choosePeriod(p) {
    if (p === period) { if (step < 2) setStep(2); return }   // 같은 답을 다시 누르면 아무것도 바꾸지 않음
    setPeriod(p); setResult(null); setFilledBy(''); setFtDefaults('')
    if (step < 2) setStep(2)
    if (step >= 4) reprecheck(period, token, p, token)
  }
  function toggleField(id) {
    setResult(null); setFilledBy(''); setFtDefaults('')
    const off = fields.includes(id)
    setFields(f => off ? f.filter(x => x !== id) : [...f, id].sort())
    // 분야를 끄면 그 분야에서 고른 일도 뺀다(기간·중요한 것 답으로 미리 고른 일은 남김)
    if (off) setPicked(p => p.filter(s => catOfSit[s] !== id || defaults(period, token).includes(s)))
    // 1·3번처럼 고르면 바로 다음 질문이 열린다. 3번까지 답했으면 4번을 연다. 여러 개 더 골라도 됨
    else if (token && step < 4) setStep(4)
    else if (step < 3) setStep(3)
  }
  function chooseToken(t) {
    if (t === token) { if (step < 4) setStep(4); return }
    setToken(t); setResult(null); setFilledBy(''); setFtDefaults('')
    reprecheck(period, token, period, t)
    setStep(4)
  }
  const toggle = id => { setResult(null); setFilledBy(''); setFtDefaults(''); setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]) }

  // 적은 글 → AI(꺼져 있거나 실패하면 낱말)가 고른 답으로 네 질문을 채운다. 글에 없던 기간·토큰은 이미 고른 답(없으면 기본값)을 그대로 둔다
  async function readText(text = ftText) {
    const my = ++ftReq.current
    // 지금 답이 상황 카드나 앞서 적은 글로 채워진 채 그대로면 새 글을 읽을 때 처음 상태에서 시작한다(12/19 다시 보기: 해커톤 카드 뒤에 글을 적으면
    // 글에 없던 기간·분야가 카드의 답으로 남았음). 버튼으로 직접 고친 답은 그대로 둔다
    const keep = filledBy === ''
    setFtBusy(true); setFtError(''); setFtNote(''); setFellBack(false); setFtHint(false); setFilledBy(''); setFtDefaults('')
    setBeginner(BEGINNER.test(text))
    try {
      let r = null, by = 'words', failed = false
      if (ft?.enabled) {
        try { r = await readFreeText(text); by = 'ai' } catch { failed = true }
      }
      if (my !== ftReq.current) return   // 기다리는 사이 처음부터·상황 링크를 눌렀으면 버림
      // 낱말로 고른 이유 한 줄에도 2번 버튼과 같은 말을 쓴다(괄호 설명은 뺌)
      if (!r) r = readWords(text, sits, cats.map(c => ({ ...c, name: (FIELD_LABEL[c.id] || c.name).replace(/ \(.*\)$/, '') })))
      const aiSits = (r.situations || []).filter(id => visible.has(id))
      if (r.offTopic) { setFtError('Claude Code로 하려는 일을 적어 주세요. 어떤 걸 만드는지, 얼마나 오래 하는지, 무엇이 중요한지 적으면 돼요.'); setFtHint(true); return }
      if (!r.period && !r.token && !(r.fields || []).length && !aiSits.length) {
        setFtError('글에서 고를 답을 찾지 못했어요. 무엇을 하려는지, 얼마나 오래 하는지, 무엇이 중요한지 적거나 아래 질문에 버튼으로 답해 주세요.'); setFtHint(true); setAskOpen(true); return
      }
      const p = r.period || (keep && period) || 'unknown'
      const t = r.token || (keep && token) || 'normal'
      const f = (r.fields || []).length ? r.fields : keep ? fields : []
      // 글에 없어서 채운 답을 바로 말해 준다(전엔 '글에 없던 건 기본값'이라고만 적어서 무엇이 기본값인지 몰랐음)
      const kept = [], dflt = []
      if (!r.period) (keep && period ? kept : dflt).push(`기간 '${shortLabel(PERIODS.find(x => x.id === p)?.label)}'`)
      if (!r.token) (keep && token ? kept : dflt).push(`중요한 것 '${shortLabel(TOKENS.find(x => x.id === t)?.label)}'`)
      setFtDefaults([kept.length && `글에 없던 ${joinJosa(kept, '은')} 전에 고른 답 그대로예요.`, dflt.length && `글에 없던 ${joinJosa(dflt, '은')} 기본값으로 뒀어요.`].filter(Boolean).join(' '))
      setPeriod(p); setToken(t); setFields(f)
      setPicked([...new Set([...aiSits, ...prechecked(p, t)])])
      setResult(null)
      setStep(f.length ? 4 : 2)
      setFtNote(r.understood || '글을 읽고 답을 골랐어요.')
      setFilledBy(by)
      setFellBack(failed)
      setAskOpen(true)
      setReadNo(n => n + 1)
    } catch (e) {
      if (my === ftReq.current) setFtError(e.message)
    } finally {
      if (my === ftReq.current) setFtBusy(false)
    }
  }

  // 홈 입력 칸에서 적고 왔으면 보기(상황·분야)와 AI 상태를 불러온 뒤 한 번 읽는다. 새로 고침해도 다시 읽지 않게 state를 비운다
  useEffect(() => {
    if (!fromHome.current || ft === null || !sits.length || !cats.length) return
    const text = fromHome.current
    fromHome.current = ''
    setFtText(text)
    navigate('/guide', { replace: true, state: null })
    readText(text)
  }, [ft, sits, cats])   // eslint-disable-line react-hooks/exhaustive-deps

  // 글이나 상황 카드로 답을 채웠으면(4번까지 왔으면) 추천을 바로 보여 주고 결과로 내려간다. 위 답은 그대로라 버튼으로 고치면 결과가 지워진다
  useEffect(() => {
    if (!readNo || step !== 4 || (!picked.length && !fields.includes(DESIGN_CAT))) return
    scrollToResult.current = true
    recommend()
  }, [readNo])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!result || !scrollToResult.current) return
    scrollToResult.current = false
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    resultRef.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
    resultHead.current?.focus({ preventScroll: true })   // 화면 읽기 프로그램도 결과가 나온 걸 알게(12/19 다시 보기)
  }, [result])

  // 4번 질문에 보여 줄 상황: 고른 분야의 상황 + 기간·토큰 답으로 미리 고른 상황
  const shown = sits.filter(s => fields.includes(s.category) || defaults(period, token).includes(s.id) || picked.includes(s.id))
  const priority = priorityOf(token, period)
  const wantDesign = fields.includes(DESIGN_CAT)
  // 토큰을 아끼고 싶다고 했는데 어디서 토큰이 드는지는 아직 안 골랐을 때 알려 준다(디자인을 같이 골라도)
  const tokenHint = token === 'tight' && !picked.some(id => TOKEN_SITS.includes(id))
  // 결과 머리글의 기준 이름: '딱히 없어요'를 골랐는데 '틀리지 않는 것' 기준이라고만 하면 고르지 않은 답처럼 보여서 이유를 붙인다
  const basisLine = pr => token === 'normal'
    ? (pr === 'fast' ? ' 며칠 안에 끝나는 일이라 빨리 끝나는 쪽을 먼저 봤어요.' : " 3번이 '딱히 없어요'라서 결과가 정확한 쪽을 먼저 봤어요.")
    : ` ('${PRIORITY_LABEL[pr]}' 기준 시험도 반영)`
  // 결과의 '이 기준으로 다시 보기': 3번 답 하나로 그 기준이 되는 경우만 버튼을 보여 준다(며칠 안에 끝내는 일의 '딱히 없어요'는 빨리 끝내기가 됨)
  const tokenFor = pr => TOKENS.find(x => x.priority === pr)?.id
  const canSwitch = pr => Boolean(tokenFor(pr)) && priorityOf(tokenFor(pr), period) === pr
  function switchPriority(pr) {
    if (!canSwitch(pr)) return
    setToken(tokenFor(pr)); setFilledBy('')
    scrollToResult.current = true
    recommend(pr)   // 4번에서 고른 일은 그대로 두고 기준만 바꿔 다시 고른다
  }

  async function recommend(pr = priority) {
    const ans = { work: '', shell: '', logs: '' }
    const chosen = []   // { id, name, why, inBox, cost, untested }
    // 기본 기능으로 충분한 상황. 12/18 형원 "안 깔아도 돼요만 보이면 의미 없어 보임": 이름만 두지 않고 시험 자료를 같이 담는다 —
    // 기본 기능으로 한 결과(base), 깔아 본 결과(better, '기본충분' 줄만)·깔면 드는 것(cost), 이번 기준으로 기본 기능을 고른 이유(basePick),
    // 다른 기준에서는 도구가 나았던 줄(alts)
    const enough = []
    // '중요한 것' 기준으로 따로 시험한 줄(situation_priority.csv)이 있는 상황 수 / 없어서 규칙의 결과로 고른 상황 수.
    // 결과 위 문장을 사실대로 쓰려고 센다(12/8 검수: '빨리 끝내기' 줄이 거의 없는데 "가장 중요하게 보고 골랐어요"라고 나왔음)
    let byPick = 0, byResult = 0
    // 12/20 형원 "추천해 주고 안 깔아도 된다고 하면 이상하다" → 2차 "고민 2개를 봤는데 어떤 고민에 어떤 도구인지 모름":
    // 고른 고민마다 무엇을 하면 되는지(깔 도구 / 안 깔아도 돼요) 짝지어 결과 맨 위에 보여 주려고 순서대로 모은다
    const concerns = []   // { id, label, toolId }  toolId가 없으면 안 깔아도 되는 고민
    for (const sid of picked) {
      const rec = await getRecommend(box, { ...ans, situation: sid, priority: pr })
      const c = rec.situation
      if (!c) continue
      if (c.pick) byPick++; else byResult++
      const tools = c.pick ? (c.pick.base ? [] : c.pick.tools) : (c.resultType === '추가' ? c.tools.slice(0, 1) : [])
      concerns.push({ id: c.id, label: c.label, toolId: tools[0]?.id || '' })
      if (!tools.length) {
        const skipCost = c.resultType !== '기본충분' || !c.cost || c.cost.trim() === '-'
        enough.push({ id: c.id, label: c.label, base: c.base, better: c.resultType === '기본충분' ? c.better : '',
          cost: skipCost ? '' : c.cost, basePick: c.pick?.base ? c.pick.reason : '', alts: otherPicks(c.id, pr) })
        continue
      }
      // '또는'으로 묶인 도구는 하나만. 대신 드는 것(규칙의 비용 칸)과 기본 기능과 비교 전인지도 같이 보여 준다.
      // 비용 칸은 규칙의 도구 목록 전체 이야기라, 중요한 것 기준으로 여러 도구 중 하나를 골랐을 때는 붙이지 않는다(엉뚱한 도구 비용이 붙지 않게)
      const costFits = !c.pick || c.tools.length === 1
      // 12/19 재검수: 카드에 상황 이름과 '대신'만 있어서 왜 골랐는지(예: 읽기 전용이라 지우기를 막음)가 안 보였음 → 고른 기준의 시험 결과(없으면 규칙의 '깔면 더 좋아요' 칸)
      const good = plainFact(c.pick ? c.pick.reason : (c.resultType === '추가' ? c.better : ''))
      for (const t of tools.slice(0, 1)) if (!chosen.find(x => x.id === t.id)) chosen.push({ id: t.id, name: t.name, why: c.label, inBox: t.inBox, good,
        cost: costFits && c.cost && c.cost.trim() !== '-' ? plainFact(c.cost) : '', untested: UNTESTED.test(c.base || '') })
    }
    // 추천끼리, 또는 도구함과 겹치면 하나만(먼저 고른 상황의 도구를 남김)
    const all = [...new Set([...box, ...chosen.map(c => c.id)])]
    const pairs = all.length > 1 ? await judgeBox(all) : []
    const dropped = []
    for (const p of pairs.filter(p => p.relation === 'overlap')) {
      const a = chosen.findIndex(c => c.id === p.a), b = chosen.findIndex(c => c.id === p.b)
      const lose = a >= 0 && b >= 0 ? Math.max(a, b) : (a >= 0 && box.includes(p.b) ? a : (b >= 0 && box.includes(p.a) ? b : -1))
      if (lose >= 0 && !chosen[lose].inBox && !dropped.find(d => d.id === chosen[lose].id)) dropped.push({ ...chosen[lose], with: p.a === chosen[lose].id ? p.b : p.a })
    }
    const tools = await getTools()
    const tok = id => tools.find(t => t.id === id)?.tokens
    const final = chosen.filter(c => !dropped.find(d => d.id === c.id)).map(c => ({ ...c, repo: tools.find(t => t.id === c.id)?.repo }))
    const nameOf = id => tools.find(t => t.id === id)?.name || id
    enough.forEach(e => { e.alts = e.alts.map(a => ({ ...a, names: a.tools.map(nameOf) })) })
    // 겹쳐서 빠진 도구의 고민은 남긴 도구(같은 일을 하는 도구)로 잇는다
    const map = concerns.map(x => {
      if (!x.toolId) return x
      const id = dropped.find(d => d.id === x.toolId)?.with || x.toolId
      return { ...x, toolId: id, toolName: nameOf(id), inBox: box.includes(id) }
    })
    const design = wantDesign ? await Promise.all(DESIGN_TOOLS.map(id => getTool(id))) : []
    setResult({ final, dropped, enough, concerns: map, byPick, byResult, priority: pr, design: design.filter(Boolean), tokens: final.reduce((s, c) => s + (tok(c.id) || 0), 0) })
    setStep(5)
  }

  function addAll() {
    const next = [...new Set([...box, ...result.final.map(c => c.id)])]
    saveBox(next)
    setBox(next)
  }
  function restart() {
    setStep(1); setPeriod(null); setFields([]); setToken(null); setPicked([]); setResult(null)
    ftReq.current++; setFtBusy(false)
    setFtText(''); setFtError(''); setFtNote(''); setFilledBy(''); setFellBack(false); setFtHint(false); setBeginner(false); setFtDefaults('')
    setAskOpen(false); appliedGoal.current = null
    if (goalParam) navigate('/guide', { replace: true })   // 같은 상황 카드를 다시 눌러도 채워지게
  }

  const opt = (on, label, onClick, key) => (
    <button key={key || label} className={`btn ${on ? 'btn-p' : ''}`} aria-pressed={on} onClick={onClick} disabled={ftBusy}
      style={{ margin: '0 var(--s2) var(--s2) 0', textAlign: 'left' }}>{on && <span aria-hidden="true">✓ </span>}{label}</button>
  )
  const panel = { marginBottom: 'var(--s4)' }

  return (
    <main>
      <div className="c" style={{ maxWidth: 760 }}>
        <h1 tabIndex={-1}>상황에 맞는 도구 추천받기</h1>
        <p className="lead">하려는 일을 적거나 비슷한 상황을 고르면, 우리가 직접 써 본 도구 중에서 골라 드려요.</p>

        <div className="panel freetext" style={panel}>
          <h2 style={{ marginTop: 0 }}>하려는 일을 적어 주세요</h2>
          <p className="mute" style={{ marginTop: 0, fontSize: 15 }}>
            {ft?.enabled
              ? 'AI가 글을 읽고 질문 네 개의 답을 골라 드려요. 도구는 AI가 아니라 우리가 직접 써 본 결과로 골라요.'
              : '글에서 기간·하려는 일·중요한 것을 알려 주는 낱말을 찾아 질문 네 개의 답을 골라 드려요. 도구는 우리가 직접 써 본 결과로 골라요.'}
          </p>
          <PromptBox id="ft-text" value={ftText} onChange={setFtText} onSubmit={readText} busy={ftBusy} max={ft?.maxChars || PROMPT_MAX} aiNote={ft?.enabled !== false} />
          {ftError && <p role="alert" style={{ margin: 'var(--s3) 0 0' }}>{ftError}</p>}
          {beginner && !ftBusy && (
            <p role="note" style={{ margin: 'var(--s3) 0 0' }}>
              Claude Code 도구가 처음이면 <Link to="/start"><b>처음이에요</b></Link> 화면부터 보세요. 직접 시험해서 기본 기능만큼 해내면서 더 빠르거나, 토큰이 적거나, 결과가 더 좋았던  도구만 모아 뒀어요.
            </p>
          )}
          {ftHint && !ftBusy && (
            <div style={{ marginTop: 'var(--s3)' }}>
              <p className="mute" style={{ margin: '0 0 var(--s2)', fontSize: 14 }}>이렇게 적어 보세요. 누르면 바로 넣어서 골라 드려요.</p>
              {EXAMPLES.map(ex => (
                <button key={ex} type="button" className="btn" onClick={() => { setFtText(ex); readText(ex) }}
                  style={{ margin: '0 var(--s2) var(--s2) 0', textAlign: 'left', fontSize: 14 }}>{ex}</button>
              ))}
            </div>
          )}
          {ftNote && (filledBy === 'ai' || filledBy === 'words') && (
            <div role="status" style={{ margin: 'var(--s3) 0 0' }}>
              <p style={{ margin: 0 }}>
                <b>{filledBy === 'ai' ? 'AI가 이렇게 이해했어요' : '글에서 찾은 낱말로 골랐어요'}</b> · {ftNote}
                {filledBy === 'words' && <span className="mute" style={{ fontSize: 14 }}> {fellBack ? 'AI가 답하지 못해서 ' : ''}글에 있는 낱말을 보고 골랐어요.</span>}
              </p>
              {/* 12/20 형원 2차: '아래 질문에서 ✓ 표시된 답'은 질문이 화면 아래에 있어서 무슨 말인지 모름 → 고른 답을 여기 바로 보여 줌 */}
              <ul className="ft-answers">
                <li><span className="k">1. 기간</span>{shortLabel(PERIODS.find(x => x.id === period)?.label) || '아직 안 골랐어요'}</li>
                <li><span className="k">2. 도움받을 일</span>{fields.length ? fields.map(id => shortLabel(FIELD_LABEL[id] || cats.find(c => c.id === id)?.name)).join(' · ') : '아직 안 골랐어요'}</li>
                <li><span className="k">3. 중요한 것</span>{shortLabel(TOKENS.find(x => x.id === token)?.label) || '아직 안 골랐어요'}</li>
                <li><span className="k">4. 하려는 일</span>{picked.length ? picked.map(id => sits.find(s => s.id === id)?.label || id).join(' · ') : '아직 안 골랐어요'}</li>
              </ul>
              <p className="mute" style={{ margin: 'var(--s2) 0 0', fontSize: 14 }}>
                아래 질문 네 개에도 이 답에 ✓를 해 뒀어요. 틀리면 그 질문에서 다른 답을 눌러 바꿔 주세요.{ftDefaults && ` ${ftDefaults}`}
              </p>
            </div>
          )}
          {(filledBy === 'ai' || filledBy === 'words') && !picked.length && (
            <p role="status" style={{ margin: 'var(--s2) 0 0', fontSize: 15 }}>
              {/* 12/20 형원: 이 줄이 어렵다 → 할 일 하나만 말함. 디자인은 따로 보여 준다는 것, 토큰 도구는 어디서 토큰이 드는지에 따라 다르다는 것만 */}
              {wantDesign ? '디자인 도구는 결과 아래에 따로 보여 드려요. ' : ''}
              {tokenHint
                ? <>토큰을 아끼는 도구는 토큰이 어디서 많이 드는지에 따라 달라요. 아래 <b>{fields.length ? '4번' : '2번'}</b>에서 그곳을 눌러 주세요.</>
                : <>아래 <b>{fields.length ? '4번' : '2번'}</b>에서 하려는 일을 눌러 주시면 맞는 도구를 골라 드려요.</>}
            </p>
          )}
        </div>
        {goals.length > 0 && (
          <div style={{ marginBottom: 'var(--s6)' }}>
            <h2 style={{ fontSize: 18, margin: 'var(--s6) 0 var(--s3)' }}>또는 비슷한 상황을 골라 주세요</h2>
            <div className="paths" style={{ marginTop: 0, maxWidth: 'none', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))' }}>
              {goals.map(g => {
                const on = filledBy === 'goal' && goalParam === g.id
                return (
                  <Link key={g.id} className="path" to={`/guide?goal=${g.id}`} aria-current={on ? 'true' : undefined}
                    style={on ? { borderColor: 'var(--primary)', boxShadow: 'inset 0 0 0 1px var(--primary)' } : undefined}>
                    <b>{on && <span aria-hidden="true">✓ </span>}{g.label}</b>
                    <span>{g.desc}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        <button type="button" className="btn" aria-expanded={askOpen} aria-controls="ask-steps" onClick={() => setAskOpen(o => !o)}
          style={{ marginBottom: 'var(--s4)' }}>{askOpen ? '질문 접기 ▴' : '질문 네 개에 답해서 고르기 ▾'}</button>

        {askOpen && (<div id="ask-steps">
        <div className="panel" style={panel}>
          <h2 style={{ marginTop: 0 }}>1. 얼마나 오래 쓸 거예요?</h2>
          {PERIODS.map(p => opt(period === p.id, p.label, () => choosePeriod(p.id), p.id))}
        </div>

        {step >= 2 && (
          <div className="panel" style={panel}>
            <h2 style={{ marginTop: 0 }}>2. 어떤 일에 도움이 필요해요? <span className="mute" style={{ fontSize: 15, fontWeight: 400 }}>(여러 개 골라도 돼요)</span></h2>
            {cats.map(c => opt(fields.includes(c.id), FIELD_LABEL[c.id] || c.name, () => toggleField(c.id), c.id))}
          </div>
        )}

        {step >= 3 && (
          <div className="panel" style={panel}>
            <h2 style={{ marginTop: 0 }}>3. 무엇이 가장 중요해요?</h2>
            {TOKENS.map(t => opt(token === t.id, t.label, () => chooseToken(t.id), t.id))}
            {token === 'normal' && period === 'short' && <p className="mute" style={{ fontSize: 14, margin: 'var(--s2) 0 0' }}>며칠 안에 끝나는 일이라 '빨리 끝내기'를 기준으로 골라요.</p>}
          </div>
        )}

        {step >= 4 && (
          <div className="panel" style={panel}>
            <h2 style={{ marginTop: 0 }}>4. 하려는 일이 맞는지 봐 주세요</h2>
            <p className="mute" style={{ marginTop: 0, fontSize: 15 }}>
              {shown.some(x => picked.includes(x.id))
                ? '✓ 표시한 일로 추천해요. 아닌 건 눌러서 빼고, 더 할 일은 눌러서 더해 주세요.'
                : '이 중에 하려는 일을 눌러 주세요. 여러 개 골라도 돼요.'}
            </p>
            {shown.length === 0 && <p className="mute">고른 분야에는 따로 고를 일이 없어요.</p>}
            {wantDesign && <p className="mute" style={{ fontSize: 15 }}>화면 디자인 도구는 좋아하는 게 사람마다 달라서, 결과 아래에 따로 보여 드려요.</p>}
            {tokenHint && <p style={{ fontSize: 15 }}>토큰을 아끼려면 어디서 토큰이 많이 드는지 골라 주세요. 그 일에 맞는 도구를 골라 드려요.</p>}
            {shown.map(s => opt(picked.includes(s.id), s.label, () => toggle(s.id), s.id))}
            <div className="row-actions" style={{ marginTop: 'var(--s2)' }}>
              <button className="btn btn-p" disabled={(!picked.length && !wantDesign) || ftBusy} onClick={() => { scrollToResult.current = true; recommend() }}>추천 보기</button>
            </div>
          </div>
        )}

        </div>)}

        {step >= 5 && result && (
          <div ref={resultRef} className="panel" style={{ borderColor: 'var(--primary)', scrollMarginTop: 'var(--s6)' }}>
            <h2 ref={resultHead} tabIndex={-1} style={{ marginTop: 0 }}>이렇게 쓰면 좋아요</h2>
            <p className="mute" style={{ marginTop: 0, fontSize: 14 }}>
              {/* 12/18 형원 "쓰기 어렵다": 기준 설명이 길어서 한 줄로. 중요한 것 기준으로 따로 시험한 일이 있을 때만 그 기준을 덧붙인다(12/8 검수: 시험 안 한 기준을 썼다고 하지 않기) */}
              {result.byPick + result.byResult > 0 && (token === 'normal' && result.byPick > 0 ? `직접 써 본 결과로 골랐어요.${basisLine(result.priority)}` : `직접 써 본 결과로 골랐어요${result.byPick > 0 ? basisLine(result.priority) : ''}.`)}
              {filledBy === 'ai' && ' 질문의 답은 적은 글을 AI가 읽고 골랐어요.'}
              {filledBy === 'words' && ' 질문의 답은 적은 글의 낱말로 골랐어요.'}
              {(filledBy === 'ai' || filledBy === 'words') && ftDefaults && ` ${ftDefaults}`}
              {filledBy === 'goal' && ` 질문의 답은 '${goals.find(g => g.id === goalParam)?.label || '고른 상황'}'에 맞춰 골라 뒀어요.`}
            </p>
            {tokenHint && <p style={{ fontSize: 15 }}>토큰을 아끼는 도구는 어디서 토큰이 많이 드는지에 따라 달라서 아직 고르지 않았어요. 위 4번에서 골라 주세요.</p>}
            {/* 12/20 형원: 도구를 추천하면서 안 깔아도 된다고 하면 헷갈림 → 2차: 개수만 말하지 말고 고민마다 무엇을 하면 되는지 짝지어 보여 줌 */}
            {result.concerns.length > 1 && (
              <div className="concern-map">
                <p style={{ margin: '0 0 var(--s2)', fontSize: 16 }}>고른 고민 {result.concerns.length}개를 하나씩 봤어요.</p>
                <ul>
                  {result.concerns.map(x => (
                    <li key={x.id}>
                      <span className="concern">{x.label}</span>
                      <span className="answer">
                        {x.toolId
                          ? <>→ <Link to={`/tool/${x.toolId}`}><b>{x.toolName}</b></Link>{x.inBox ? ' (이미 담겨 있어요)' : ' 깔기'}</>
                          : <>→ <b>안 깔아도 돼요</b> (Claude만으로 충분)</>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* 12/16 가시성 검수: 깔 도구·토큰·안 깔아도 되는 일이 같은 회색 글로 섞여 있어서 세 덩어리로 나눔 */}
            {result.final.length === 0 && picked.length > 0 && (
              <p>고른 일은 Claude 기본 기능으로도 충분했어요. 따로 깔지 않아도 돼요.
                {result.enough.some(e => e.alts.length) && ' 기준을 바꾸면 깔 만한 도구는 아래에 적어 뒀어요.'}</p>
            )}
            {result.final.length > 0 && (
              <div className="result-block">
                <h3 className="result-h">깔 도구 {result.final.length}개</h3>
                {result.final.map(c => (
                  <div key={c.id} className="pair">
                    <div style={{ flex: 1 }}>
                      <Link to={`/tool/${c.id}`}><b>{c.name}</b></Link>
                      {/* 12/20 형원: 고민 문장만 있으면 이 도구가 토큰을 빨리 줄인다는 말로 읽힘 → 2차: '이 고민에 연결한 도구가…'로 이어 읽혀서 '고른 고민'과 따옴표로 끊음 */}
                      <small><b>고른 고민</b> ‘{c.why}’{c.inBox ? ' · 이미 담겨 있어요' : ''}</small>
                      {c.good && <small className="ev"><b>깔면 좋은 점</b> {c.good}</small>}
                      {c.cost && <small className="ev"><b>알아 둘 점</b> {c.cost}</small>}
                      {c.untested && <small className="ev">기본 기능과 비교한 시험은 아직 안 했어요.</small>}
                      <InstallSteps id={c.id} name={c.name} repo={c.repo} />
                    </div>
                  </div>
                ))}
                {result.dropped.map(d => (
                  <p key={d.id} className="mute" style={{ fontSize: 14 }}>{josa(d.name, '은')} {josa(d.with, '와')} 같은 일을 해서 하나만 추천했어요.</p>
                ))}
                <div className="result-tok">
                  <span className="result-tok-n n">+{fmt(result.tokens)}토큰</span>
                  <span className="mute">{result.final.length > 1 ? '같이 켜 두면 대화를 시작할 때 Claude가 도구 설명을 이만큼 더 읽어요(하나씩 잰 값을 더한 참고값).' : '켜 두면 대화를 시작할 때 Claude가 도구 설명을 이만큼 더 읽어요.'} 훅이나 MCP 도구가 일하는 동안 늘리거나 줄이는 양은 빠져 있어요.</span>
                </div>
              </div>
            )}
            {result.enough.length > 0 && (
              <div className="result-skip">
                {/* 12/19 형원: '토큰이 빨리 줄어요'만 보이면 왜 안 깔아도 되는지 모름 → 고민 + "안 깔아도 돼요" 결론 한 줄을 먼저, 시험 숫자는 접어 둠 */}
                <h3 className="result-h" style={{ marginTop: 0 }}>지금 상황에선 안 깔아도 되는 고민</h3>
                <p className="mute" style={{ margin: 0, fontSize: 14 }}>같은 일을 직접 시켜 보니 Claude 기본 기능으로 해결됐어요.</p>
                {result.enough.map(e => {
                  const why = (SKIP_WHY[e.id] || plainFact(e.basePick) || plainFact(e.base)).replace(/([^.])$/, '$1.')
                  return (
                  <div key={e.id} className="skip-item">
                    <b>{e.label}</b>
                    <p className="skip-why"><strong>안 깔아도 돼요.</strong> {why}</p>
                    {(e.base || e.better || e.cost) && (
                      <details className="skip-more">
                        <summary>시험 결과 자세히</summary>
                        {e.base && <small><span className="k">기본 기능으로</span>{plainFact(e.base)}</small>}
                        {e.better && <small><span className="k">깔아 보니</span>{plainFact(e.better)}</small>}
                        {e.basePick && SKIP_WHY[e.id] && <small><span className="k">이번 기준</span><span><b>{PRIORITY_LABEL[result.priority]}</b>: {plainFact(e.basePick)}</span></small>}
                        {e.cost && <small><span className="k">깔면</span>{plainFact(e.cost)}</small>}
                      </details>
                    )}
                    {e.alts.length > 0 && (
                      <div className="skip-alt">
                        <small className="skip-alt-h">이럴 땐 깔아 보세요</small>
                        {e.alts.map(a => (
                          <small key={a.priority}>
                            <b>{a.label}</b> 기준이면{' '}
                            {a.tools.map((id, i) => <span key={id}>{i > 0 && ' 또는 '}<Link to={`/tool/${id}`}>{a.names[i]}</Link></span>)}
                            {': '}{plainFact(a.reason)}
                            {canSwitch(a.priority) && <>{' '}<button type="button" className="linkbtn" onClick={() => switchPriority(a.priority)}>이 기준으로 다시 보기</button></>}
                          </small>
                        ))}
                      </div>
                    )}
                  </div>
                  )
                })}
              </div>
            )}
            {result.design.length > 0 && (
              <>
                <h3 className="result-h" style={{ marginTop: 'var(--s8)' }}>화면 디자인은 직접 골라요</h3>
                <p className="mute" style={{ fontSize: 14, marginTop: 0 }}>디자인은 좋아하는 게 사람마다 달라서, 직접 써 본 특징만 보여 드려요.</p>
                {result.design.map(t => (
                  <div key={t.id} className="pair">
                    <div style={{ flex: 1 }}>
                      <Link to={`/tool/${t.id}`}><b>{t.name}</b></Link>
                      <small>{plainFact(t.traits?.points?.[0]) || t.summary_ko}</small>
                      <InstallSteps id={t.id} name={t.name} repo={t.repo} />
                    </div>
                  </div>
                ))}
              </>
            )}
            <div className="row-actions">
              {result.final.length > 0 && <button className="btn btn-p" onClick={addAll}>추천 도구 도구함에 담기</button>}
              <Link className="btn" to="/box">도구함에서 겹치는지 확인하기</Link>
              <button className="btn" onClick={restart}>처음부터</button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
