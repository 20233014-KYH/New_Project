import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getGoals, getSituations, getRecommend, judgeBox, getTools, getTool, fmt, PRIORITY_LABEL } from '../api.js'

// 객관식 대화로 추천받기(2026-11-30 형원 제안). 한 번에 질문 하나, 버튼으로 답한다.
// 고르는 건 우리 규칙(직접 시험한 상황별 규칙·중요한 것별 고르기)과 겹침 판정이 하고, AI는 쓰지 않는다(API 없이 동작).
const DESIGN = 'design'
const DESIGN_TOOLS = ['ui-ux-pro-max-skill', 'taste-skill', 'impeccable', 'unslop-ui']
const PRIORITIES = ['quality', 'save', 'simple', 'accurate']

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
  const [step, setStep] = useState(0)
  const [goal, setGoal] = useState(null)
  const [picked, setPicked] = useState([])
  const [priority, setPriority] = useState('quality')
  const [result, setResult] = useState(null)
  const [box, setBox] = useState(getBox)

  useEffect(() => {
    getGoals().then(setGoals)
    getSituations().then(setSits)
  }, [])

  // 첫 화면의 빠른 시작 버튼(?goal=hackathon)으로 들어오면 첫 질문을 건너뜀
  useEffect(() => {
    const g = goals.find(x => x.id === params.get('goal'))
    if (g && sits.length && !goal) chooseGoal(g)
  }, [goals, sits])   // eslint-disable-line react-hooks/exhaustive-deps

  const visible = new Set(sits.map(s => s.id))
  async function chooseGoal(g) {
    setGoal(g)
    setResult(null)
    setStep(1)
    if (!g) { setPicked([]); return }
    // 목적에 묶인 상황들은 목적 계획(getRecommend의 goal)에서 꺼낸다(로컬·서버 같은 규칙)
    const rec = await getRecommend([], { work: '', shell: '', logs: '', goal: g.id })
    setPicked((rec.goal?.situations || []).map(c => c.id).filter(id => visible.has(id)))
  }
  const toggle = id => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])

  async function recommend() {
    const ans = { work: '', shell: '', logs: '' }
    const chosen = []   // { id, name, why }
    const enough = []   // 기본 기능으로 충분한 상황
    for (const sid of picked.filter(s => s !== DESIGN)) {
      const rec = await getRecommend(box, { ...ans, situation: sid, priority })
      const c = rec.situation
      if (!c) continue
      const tools = c.pick ? (c.pick.base ? [] : c.pick.tools) : (c.resultType === '추가' ? c.tools.slice(0, 1) : [])
      if (!tools.length) { enough.push(c.label); continue }
      for (const t of tools) if (!chosen.find(x => x.id === t.id)) chosen.push({ id: t.id, name: t.name, why: c.label, inBox: t.inBox })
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
    const final = chosen.filter(c => !dropped.find(d => d.id === c.id))
    const tools = await getTools()
    const tok = id => tools.find(t => t.id === id)?.tokens
    const design = picked.includes(DESIGN) ? await Promise.all(DESIGN_TOOLS.map(id => getTool(id))) : []
    setResult({ final, dropped, enough, design: design.filter(Boolean), tokens: final.reduce((s, c) => s + (tok(c.id) || 0), 0) })
    setStep(3)
  }

  function addAll() {
    const next = [...new Set([...box, ...result.final.map(c => c.id)])]
    saveBox(next)
    setBox(next)
  }

  const opt = (on, label, onClick, key) => (
    <button key={key || label} className={`btn ${on ? 'btn-p' : ''}`} aria-pressed={on} onClick={onClick}
      style={{ margin: '0 var(--s2) var(--s2) 0', textAlign: 'left' }}>{label}</button>
  )

  return (
    <main>
      <div className="c" style={{ maxWidth: 760 }}>
        <h1 tabIndex={-1}>상황에 맞는 도구 추천받기</h1>
        <p className="lead">질문 세 개에 버튼으로 답하면, 우리가 직접 써 본 결과를 바탕으로 도구 조합을 골라 드려요.</p>

        <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
          <h2 style={{ marginTop: 0 }}>1. 어떤 상황이에요?</h2>
          {goals.map(g => opt(goal?.id === g.id, g.label, () => chooseGoal(g), g.id))}
          {opt(step >= 1 && !goal, '딱 맞는 게 없어요', () => chooseGoal(null), 'none')}
        </div>

        {step >= 1 && (
          <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
            <h2 style={{ marginTop: 0 }}>2. 필요한 걸 모두 골라 주세요</h2>
            {goal && <p className="mute" style={{ marginTop: 0 }}>'{goal.label}'에 자주 필요한 걸 미리 골라 뒀어요. 빼거나 더해도 돼요.</p>}
            {sits.map(s => opt(picked.includes(s.id), s.label, () => toggle(s.id), s.id))}
            {opt(picked.includes(DESIGN), '화면 디자인도 필요해요(디자이너가 없어요)', () => toggle(DESIGN), DESIGN)}
            <div className="row-actions" style={{ marginTop: 'var(--s2)' }}>
              <button className="btn btn-p" disabled={!picked.length} onClick={() => setStep(2)}>다음</button>
            </div>
          </div>
        )}

        {step >= 2 && (
          <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
            <h2 style={{ marginTop: 0 }}>3. 가장 중요한 건 뭐예요?</h2>
            {PRIORITIES.map(p => opt(priority === p, PRIORITY_LABEL[p], () => setPriority(p), p))}
            <div className="row-actions" style={{ marginTop: 'var(--s2)' }}>
              <button className="btn btn-p" onClick={recommend}>추천 보기</button>
            </div>
          </div>
        )}

        {step >= 3 && result && (
          <div className="panel" style={{ borderColor: 'var(--primary)' }}>
            <h2 style={{ marginTop: 0 }}>이렇게 쓰면 좋아요</h2>
            {result.final.length === 0 && <p>고른 일은 Claude 기본 기능으로도 충분했어요. 따로 깔지 않아도 돼요.</p>}
            {result.final.map(c => (
              <div key={c.id} className="pair">
                <div>
                  <Link to={`/tool/${c.id}`}><b>{c.name}</b></Link>
                  <small>{c.why}{c.inBox ? ' · 이미 담겨 있어요' : ''}</small>
                </div>
              </div>
            ))}
            {result.final.length > 0 && (
              <p className="mute" style={{ fontSize: 14 }}>
                같이 켜면 대화마다 약 {fmt(result.tokens)}토큰을 더 써요(하나씩 켜서 잰 값을 더한 참고값).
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
                    <div>
                      <Link to={`/tool/${t.id}`}><b>{t.name}</b></Link>
                      <small>{t.traits?.points?.[0] || t.summary_ko}</small>
                    </div>
                  </div>
                ))}
              </>
            )}
            <div className="row-actions">
              {result.final.length > 0 && <button className="btn btn-p" onClick={addAll}>추천 도구 도구함에 담기</button>}
              <Link className="btn" to="/box">도구함에서 겹침 확인하기</Link>
              <button className="btn" onClick={() => { setStep(0); setGoal(null); setPicked([]); setResult(null) }}>처음부터</button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
