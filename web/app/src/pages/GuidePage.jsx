import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getGoals, getSituations, getCategories, getRecommend, judgeBox, getTools, getTool, fmt, PRIORITY_LABEL, plainFact, freeTextStatus, readFreeText, sessionShare } from '../api.js'
import InstallSteps from '../components/InstallSteps.jsx'

// 객관식 대화로 추천받기. 11/30 형원 "상황·목적만이 아니라 사용 기간·사용 분야·토큰 제한량으로 세분화".
// 엔진은 그대로 두고(상황 × 중요한 것 → 도구, 겹침 판정), 질문 네 개의 답을 엔진 입력으로 바꾼다:
//   사용 기간 → 기간에 맞는 상황을 미리 고름 / 사용 분야 → 보여 줄 상황을 분야로 좁힘(디자인은 특징만)
//   토큰 여유 → 무엇을 중요하게 고를지(아끼기·틀리지 않기·결과 품질·간단함) + 토큰이 빠듯하면 토큰 관련 상황을 미리 고름
// 버튼 답은 AI 없이 동작. 첫 화면 상황 카드(?goal=hackathon)로 오면 네 질문을 미리 채운다.
// '기타: 직접 적기'(12/4 형원)만 서버 AI가 글을 읽고 네 질문의 답을 고른다. 도구는 AI가 아니라 같은 엔진이 고른다.
// 서버 없이 도는 화면(Vercel)이나 키 없는 서버에서는 직접 적기 칸을 숨긴다
const DESIGN_CAT = 4
const DESIGN_TOOLS = ['ui-ux-pro-max-skill', 'taste-skill', 'impeccable', 'unslop-ui']
const PERIODS = [
  // 짧은 일은 미리 고를 상황 대신 '빨리 끝내기'를 중요하게 본다(토큰이 보통일 때). 아이디어·계획 상황은 근거가 제작자 설명뿐이라 화면에 없음
  { id: 'short', label: '며칠 안에 끝나요 (해커톤·과제)', sits: [] },
  { id: 'long', label: '몇 주 넘게 이어져요', sits: ['multi-day', 'resume', 'memory'] },
  { id: 'unknown', label: '아직 몰라요', sits: [] },
]
const TOKENS = [
  { id: 'tight', label: '자주 바닥나요', priority: 'save', sits: ['long-output', 'big-tool-output', 'usage-view'] },
  { id: 'normal', label: '보통이에요', priority: 'accurate', sits: [] },
  { id: 'plenty', label: '넉넉해요 (결과가 좋은 쪽으로)', priority: 'quality', sits: [] },
  { id: 'simple', label: '토큰보다 설치·관리가 간단한 게 중요해요', priority: 'simple', sits: [] },
]
const GOAL_PERIOD = { hackathon: 'short', 'long-project': 'long' }
const GOAL_TOKEN = { 'save-limit': 'tight' }
// 목적에 미리 켤 분야(상황에서 나오는 분야에 더함). 해커톤은 목적에 든 아이디어·계획 상황이 화면에 안 올라가서(블라인드 비교 대기)
// 분야가 토큰·코드·QA만 켜졌다 → 화면과 서버를 같이 만드는 일이 많아 디자인·백엔드를 켜 둠(12/8 검수, 형원 확인)
const GOAL_FIELDS = { hackathon: [DESIGN_CAT, 5] }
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
  // 직접 적기: ft = 서버 상태, ftNote = AI가 이해한 한 줄(답을 AI가 골랐다는 표시)
  const [ft, setFt] = useState({ enabled: false })
  const [ftText, setFtText] = useState('')
  const [ftBusy, setFtBusy] = useState(false)
  const [ftError, setFtError] = useState('')
  const [ftNote, setFtNote] = useState('')
  const [aiFilled, setAiFilled] = useState(false)   // 지금 답이 AI가 고른 그대로인지(버튼으로 하나라도 바꾸면 false)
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

  // 첫 화면 상황 카드(?goal=…)로 들어오면 그 목적의 상황으로 네 질문을 미리 채운다
  const goalParam = params.get('goal')
  useEffect(() => {
    const g = goals.find(x => x.id === goalParam)
    if (!g || !sits.length || appliedGoal.current === g.id) return
    appliedGoal.current = g.id
    ftReq.current++; setFtBusy(false); setFtNote(''); setAiFilled(false)
    getRecommend([], { work: '', shell: '', logs: '', goal: g.id }).then(rec => {
      const gs = (rec.goal?.situations || []).map(c => c.id).filter(id => visible.has(id))
      const p = GOAL_PERIOD[g.id] || 'unknown'
      const t = GOAL_TOKEN[g.id] || 'normal'
      setPeriod(p)
      setToken(t)
      setFields([...new Set([...gs.map(id => catOfSit[id]), ...(GOAL_FIELDS[g.id] || [])])].sort())
      setPicked([...new Set([...gs, ...defaults(p, t)])])
      setResult(null)
      setStep(4)
    })
  }, [goals, sits, goalParam])   // eslint-disable-line react-hooks/exhaustive-deps

  function choosePeriod(p) {
    setPeriod(p); setResult(null); setAiFilled(false)
    if (step < 2) setStep(2)
    if (step >= 4) setPicked(defaults(p, token))
  }
  function toggleField(id) {
    setResult(null); setAiFilled(false)
    setFields(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id].sort())
  }
  function chooseToken(t) {
    setToken(t); setResult(null); setAiFilled(false)
    setPicked(defaults(period, t))
    setStep(4)
  }
  const toggle = id => { setResult(null); setAiFilled(false); setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]) }

  // 직접 적은 글 → AI가 고른 답으로 네 질문을 채운다. 글에 없던 기간·토큰은 이미 고른 답(없으면 기본값)을 그대로 둔다
  async function readText() {
    const my = ++ftReq.current
    setFtBusy(true); setFtError(''); setFtNote('')
    try {
      const r = await readFreeText(ftText)
      if (my !== ftReq.current) return   // 기다리는 사이 처음부터·상황 링크를 눌렀으면 버림
      const aiSits = (r.situations || []).filter(id => visible.has(id))
      if (r.offTopic) { setFtError('Claude Code로 하려는 일을 적어 주세요. 예: 어떤 걸 만드는지, 얼마나 오래 하는지, 토큰이 어떤지'); return }
      if (!r.period && !r.token && !(r.fields || []).length && !aiSits.length) {
        setFtError('글에서 고를 답을 찾지 못했어요. 조금 더 자세히 적거나 아래 질문에 버튼으로 답해 주세요'); return
      }
      const p = r.period || period || 'unknown'
      const t = r.token || token || 'normal'
      const f = (r.fields || []).length ? r.fields : fields
      setPeriod(p); setToken(t); setFields(f)
      setPicked([...new Set([...aiSits, ...defaults(p, t)])])
      setResult(null)
      setStep(f.length ? 4 : 2)
      setFtNote(r.understood || '글을 읽고 답을 골랐어요.')
      setAiFilled(true)
    } catch (e) {
      if (my === ftReq.current) setFtError(e.message)
    } finally {
      if (my === ftReq.current) setFtBusy(false)
    }
  }

  // 4번 질문에 보여 줄 상황: 고른 분야의 상황 + 기간·토큰 답으로 미리 고른 상황
  const shown = sits.filter(s => fields.includes(s.category) || defaults(period, token).includes(s.id) || picked.includes(s.id))
  // 토큰 답이 기준. 토큰이 보통인데 며칠 안에 끝내야 하면 '빨리 끝내기'
  const priority = token === 'normal' && period === 'short' ? 'fast' : (TOKENS.find(x => x.id === token)?.priority || 'accurate')
  const wantDesign = fields.includes(DESIGN_CAT)

  async function recommend() {
    const ans = { work: '', shell: '', logs: '' }
    const chosen = []   // { id, name, why, inBox, cost, untested }
    const enough = []   // 기본 기능으로 충분한 상황
    // '중요한 것' 기준으로 따로 시험한 줄(situation_priority.csv)이 있는 상황 수 / 없어서 규칙의 결과로 고른 상황 수.
    // 결과 위 문장을 사실대로 쓰려고 센다(12/8 검수: '빨리 끝내기' 줄이 거의 없는데 "가장 중요하게 보고 골랐어요"라고 나왔음)
    let byPick = 0, byResult = 0
    for (const sid of picked) {
      const rec = await getRecommend(box, { ...ans, situation: sid, priority })
      const c = rec.situation
      if (!c) continue
      if (c.pick) byPick++; else byResult++
      const tools = c.pick ? (c.pick.base ? [] : c.pick.tools) : (c.resultType === '추가' ? c.tools.slice(0, 1) : [])
      if (!tools.length) { enough.push(c.label); continue }
      // '또는'으로 묶인 도구는 하나만. 대신 드는 것(규칙의 비용 칸)과 기본 기능과 비교 전인지도 같이 보여 준다.
      // 비용 칸은 규칙의 도구 목록 전체 이야기라, 중요한 것 기준으로 여러 도구 중 하나를 골랐을 때는 붙이지 않는다(엉뚱한 도구 비용이 붙지 않게)
      const costFits = !c.pick || c.tools.length === 1
      for (const t of tools.slice(0, 1)) if (!chosen.find(x => x.id === t.id)) chosen.push({ id: t.id, name: t.name, why: c.label, inBox: t.inBox,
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
    const design = wantDesign ? await Promise.all(DESIGN_TOOLS.map(id => getTool(id))) : []
    setResult({ final, dropped, enough, byPick, byResult, design: design.filter(Boolean), tokens: final.reduce((s, c) => s + (tok(c.id) || 0), 0) })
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
    setFtText(''); setFtError(''); setFtNote(''); setAiFilled(false)
  }

  const opt = (on, label, onClick, key) => (
    <button key={key || label} className={`btn ${on ? 'btn-p' : ''}`} aria-pressed={on} onClick={onClick} disabled={ftBusy}
      style={{ margin: '0 var(--s2) var(--s2) 0', textAlign: 'left' }}>{label}</button>
  )
  const panel = { marginBottom: 'var(--s4)' }

  return (
    <main>
      <div className="c" style={{ maxWidth: 760 }}>
        <h1 tabIndex={-1}>상황에 맞는 도구 추천받기</h1>
        <p className="lead">질문 네 개에 버튼으로 답하면, 우리가 직접 써 본 결과를 바탕으로 도구 조합을 골라 드려요.</p>
        {goals.length > 0 && step === 1 && (
          <p className="mute" style={{ fontSize: 14, marginTop: 0 }}>
            비슷한 상황이 있으면 바로 시작:{' '}
            {goals.map((g, i) => <span key={g.id}>{i > 0 && ' · '}<Link to={`/guide?goal=${g.id}`}>{g.label}</Link></span>)}
          </p>
        )}

        {ft.enabled && (
          <div className="panel freetext" style={panel}>
            <h2 style={{ marginTop: 0 }}>기타: 직접 적기 <span className="mute" style={{ fontSize: 15, fontWeight: 400 }}>(버튼에 맞는 답이 없으면)</span></h2>
            <p className="mute" style={{ marginTop: 0, fontSize: 15 }}>
              하려는 일을 글로 적으면 AI가 읽고 아래 질문의 답을 골라 드려요. 도구는 AI가 아니라 우리가 직접 써 본 결과로 골라요.
            </p>
            <label htmlFor="ft-text" className="mute" style={{ fontSize: 14 }}>하려는 일</label>
            <textarea
              id="ft-text" rows={3} maxLength={ft.maxChars || 300} value={ftText}
              placeholder="예: 이틀짜리 해커톤에서 쇼핑몰 화면을 만들어요. 토큰이 자꾸 바닥나요"
              onChange={e => setFtText(e.target.value)}
            />
            <div className="row-actions" style={{ marginTop: 'var(--s2)', alignItems: 'center' }}>
              <button className="btn btn-p" disabled={!ftText.trim() || ftBusy} onClick={readText}>
                {ftBusy ? 'AI가 읽는 중…' : 'AI로 답 고르기'}
              </button>
              <span className="mute n" style={{ fontSize: 13 }}>{ftText.length}/{ft.maxChars || 300}자</span>
            </div>
            {ftError && <p role="alert" style={{ margin: 'var(--s2) 0 0' }}>{ftError}</p>}
            {ftNote && (
              <p role="status" style={{ margin: 'var(--s2) 0 0' }}>
                <b>AI가 이렇게 이해했어요</b> · {ftNote}{' '}
                <span className="mute" style={{ fontSize: 14 }}>아래 답을 AI가 골라 뒀어요(글에 없던 건 기본값). 틀리면 버튼으로 고쳐 주세요.</span>
              </p>
            )}
          </div>
        )}

        <div className="panel" style={panel}>
          <h2 style={{ marginTop: 0 }}>1. 얼마나 오래 쓸 거예요?</h2>
          {PERIODS.map(p => opt(period === p.id, p.label, () => choosePeriod(p.id), p.id))}
        </div>

        {step >= 2 && (
          <div className="panel" style={panel}>
            <h2 style={{ marginTop: 0 }}>2. 어떤 일에 도움이 필요해요? <span className="mute" style={{ fontSize: 15, fontWeight: 400 }}>(여러 개 골라도 돼요)</span></h2>
            {cats.map(c => opt(fields.includes(c.id), c.id === DESIGN_CAT ? '화면 디자인 (디자이너가 없어요)' : c.name, () => toggleField(c.id), c.id))}
            {step === 2 && (
              <div className="row-actions" style={{ marginTop: 'var(--s2)' }}>
                <button className="btn btn-p" disabled={!fields.length || ftBusy} onClick={() => setStep(3)}>다음</button>
              </div>
            )}
          </div>
        )}

        {step >= 3 && (
          <div className="panel" style={panel}>
            <h2 style={{ marginTop: 0 }}>3. 토큰(사용 한도)은 어때요?</h2>
            {TOKENS.map(t => opt(token === t.id, t.label, () => chooseToken(t.id), t.id))}
          </div>
        )}

        {step >= 4 && (
          <div className="panel" style={panel}>
            <h2 style={{ marginTop: 0 }}>4. 이 중에 하려는 일을 골라 주세요</h2>
            <p className="mute" style={{ marginTop: 0, fontSize: 15 }}>앞의 답에 맞는 걸 미리 골라 뒀어요. 빼거나 더해도 돼요.</p>
            {shown.length === 0 && <p className="mute">고른 분야에는 따로 고를 일이 없어요.{wantDesign ? ' 디자인 도구는 결과에서 특징을 보여 드려요.' : ''}</p>}
            {shown.map(s => opt(picked.includes(s.id), s.label, () => toggle(s.id), s.id))}
            <div className="row-actions" style={{ marginTop: 'var(--s2)' }}>
              <button className="btn btn-p" disabled={(!picked.length && !wantDesign) || ftBusy} onClick={recommend}>추천 보기</button>
            </div>
          </div>
        )}

        {step >= 5 && result && (
          <div className="panel" style={{ borderColor: 'var(--primary)' }}>
            <h2 style={{ marginTop: 0 }}>이렇게 쓰면 좋아요</h2>
            <p className="mute" style={{ marginTop: 0, fontSize: 14 }}>
              {result.byPick + result.byResult > 0 && (
                result.byResult === 0 ? `'${PRIORITY_LABEL[priority]}'을(를) 가장 중요하게 보고 골랐어요.`
                  : result.byPick > 0 ? `'${PRIORITY_LABEL[priority]}' 기준으로 시험한 일은 그 기준으로, 나머지 일은 직접 써 본 결과로 골랐어요.`
                  : `직접 써 본 결과로 골랐어요('${PRIORITY_LABEL[priority]}' 기준으로 따로 시험한 일은 아직 없어요).`
              )}
              {aiFilled && ' 질문의 답은 직접 적은 글을 AI가 읽고 골랐고(글에 없던 건 기본값), 도구는 직접 써 본 결과로 골랐어요.'}
            </p>
            {result.final.length === 0 && picked.length > 0 && <p>고른 일은 Claude 기본 기능으로도 충분했어요. 따로 깔지 않아도 돼요.</p>}
            {result.final.map(c => (
              <div key={c.id} className="pair">
                <div style={{ flex: 1 }}>
                  <Link to={`/tool/${c.id}`}><b>{c.name}</b></Link>
                  <small>{c.why}{c.inBox ? ' · 이미 담겨 있어요' : ''}</small>
                  {c.cost && <small className="ev">대신 {c.cost}</small>}
                  {c.untested && <small className="ev">기본 기능과 비교한 시험은 아직 안 했어요.</small>}
                  <InstallSteps id={c.id} name={c.name} repo={c.repo} />
                </div>
              </div>
            ))}
            {result.final.length > 0 && (
              <p className="mute" style={{ fontSize: 14 }}>
                같이 켜 두면 대화를 시작할 때 Claude가 도구 설명을 약 {fmt(result.tokens)}토큰 더 읽어요
                (도구 없는 빈 대화의 {sessionShare(result.tokens)}, 하나씩 잰 값을 더한 참고값).
              </p>
            )}
            {result.dropped.map(d => (
              <p key={d.id} className="mute" style={{ fontSize: 14 }}>{d.name}은(는) {d.with}와 같은 일을 해서 하나만 추천했어요.</p>
            ))}
            {result.enough.length > 0 && (
              <p className="mute" style={{ fontSize: 14 }}>{result.enough.join(', ')}: 직접 써 보니 기본 기능으로 충분해서 따로 추천하지 않았어요.</p>
            )}
            {result.design.length > 0 && (
              <>
                <h3>화면 디자인은 직접 골라요</h3>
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
              <Link className="btn" to="/box">도구함에서 겹침 확인하기</Link>
              <button className="btn" onClick={restart}>처음부터</button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
