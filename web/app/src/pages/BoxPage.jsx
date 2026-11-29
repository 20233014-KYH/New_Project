import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getTools, getCategories, judgeBox, fmt } from '../api.js'
import Steps from '../components/Steps.jsx'
import Reason from '../components/Reason.jsx'

const KO = { overlap: 'ov', situational: 'si', complement: 'co', none: 'no', no_info: 'no' }
const KO_LABEL = { overlap: '겹침', situational: '상황따라', complement: '보완', none: '관계 없음', no_info: '확인된 정보 없음' }
const DEMO_IDS = ['superpowers', 'ecc', 'caveman']
// 펼쳐 둘 판정(꼭 알아야 할 것): 겹침(하나만 켜도 됨)·보완(같이 쓰면 좋음). 상황따라·관계 없음·정보 없음은 접어 둔다
const IMPORTANT = ['overlap', 'complement']

// 사람이 확인한 판정은 '확인 날짜', AI만 본 판정은 '판정 날짜'(ToolPage와 같음)
function dateLabel(p) {
  if (!p.judged_at) return ''
  return ['ai_estimate', 'ai_single'].includes(p.review_state) ? ` · 판정 ${p.judged_at}` : ` · 확인 ${p.judged_at}`
}

function PairRow({ p, byId }) {
  return (
    <div className="pair">
      <div>
        {byId[p.a]?.name || p.a} × {byId[p.b]?.name || p.b}
        <small>{p.review}{dateLabel(p)}</small>
        <Reason p={p} />
      </div>
      <span className={`tag ${KO[p.relation] || 'no'}`}>{KO_LABEL[p.relation] || p.label}</span>
    </div>
  )
}

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}

export default function BoxPage() {
  const [box, setBox] = useState(getBox)
  const [byId, setById] = useState({})
  const [categories, setCategories] = useState([])
  const [pairs, setPairs] = useState([])
  const [archived, setArchived] = useState([])   // 카탈로그에서 보관돼서 도구함에서 뺀 도구
  const navigate = useNavigate()

  useEffect(() => {
    getTools().then(tools => {
      const map = {}
      tools.forEach(t => { map[t.id] = t })
      setById(map)
      // 분야별 상위 10개 유지(auto_top.py)로 보관된 도구가 예전 도구함에 남아 있으면 도구함에서 빼고 한 번 알려 줌
      const cur = getBox()
      const gone = cur.filter(id => !map[id])
      if (gone.length) {
        const kept = cur.filter(id => map[id])
        saveBox(kept)
        setBox(kept)
        setArchived(gone)
      }
    })
    getCategories().then(setCategories)
  }, [])

  useEffect(() => {
    if (box.length < 2) { setPairs([]); return }
    judgeBox(box).then(setPairs)
  }, [box])

  function toggleBox(id) {
    const next = box.includes(id) ? box.filter(x => x !== id) : [...box, id]
    setBox(next)
    saveBox(next)
  }

  function clearBox() {
    saveBox([])
    setBox([])
  }

  function fillDemo() {
    saveBox(DEMO_IDS)
    setBox(DEMO_IDS)
  }

  const totalTokens = box.reduce((s, id) => s + (byId[id]?.tokens || 0), 0)
  const unmeasured = box.filter(id => byId[id] && byId[id].tokens == null).length   // 안 잰 도구는 합계에서 빠짐
  const overlapCount = pairs.filter(p => p.relation === 'overlap').length

  if (!box.length) {
    return (
      <main>
        <div className="c">
          <Steps current={1} />
          <h1 tabIndex={-1}>내 도구함</h1>
          <p className="lead">지금 켜 둔 도구를 담으면, 같이 켰을 때 켜 두기만 해도 드는 토큰과 겹치는 쌍을 보여 드려요.</p>
          <div className="empty">
            <b style={{ color: 'var(--text)' }}>아직 담은 도구가 없어요.</b><br />
            이름을 알면 위 검색창에, 모르면{' '}
            <Link to="/start">하는 일로 고르기</Link>나{' '}
            <Link to="/browse/1">분야별 둘러보기</Link>에서 담으세요.
            <div className="row-actions" style={{ marginTop: 'var(--s4)' }}>
              <button className="btn btn-sm" onClick={fillDemo}>예시 3개로 채워 보기</button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main>
      <div className="c">
        <Steps current={1} />
        <h1 tabIndex={-1}>내 도구함</h1>
        <p className="lead">담은 도구를 같이 켰을 때를 미리 봐요. 다 담았으면 조건 두 가지에 답해 주세요.</p>

        <div className="status">
          <span>도구함 <b className="n">{box.length}</b>개</span>
          <span className="n">같이 켜면 최대 +{fmt(totalTokens)}토큰{unmeasured > 0 && <span className="mute"> (못 잰 도구 {unmeasured}개 빼고)</span>}</span>
          {overlapCount > 0 && <span style={{ color: 'var(--accent)', fontWeight: 600 }}>겹침 {overlapCount}쌍</span>}
          {archived.length > 0 && <span className="mute">{archived.join(', ')}은(는) 카탈로그에서 보관돼서 도구함에서 뺐어요</span>}
        </div>

        <div className="split">
          <div>
            <h2>분야별로 담은 도구</h2>
            <div className="slots">
              {categories.map(c => {
                const inC = box.filter(id => byId[id]?.category === c.id)
                return (
                  <div key={c.id} className="slot">
                    <div className="slot-name">{c.name}</div>
                    <div className="slot-tools">
                      {inC.length
                        ? inC.map(id => (
                            <div key={id} className="slot-tool">
                              <Link to={`/tool/${id}`}>{byId[id]?.name || id}</Link>
                              <span>
                                <span className="n mute" style={{ fontSize: 14 }}>
                                  {byId[id]?.tokens == null ? '측정 안 함' : `+${fmt(byId[id].tokens)}`}
                                </span>{' '}
                                <button
                                  className="add"
                                  aria-pressed="true"
                                  aria-label={`${byId[id]?.name || id} 빼기`}
                                  onClick={() => toggleBox(id)}
                                >빼기</button>
                              </span>
                            </div>
                          ))
                        : <span className="slot-empty">비어 있음 · <Link to={`/browse/${c.id}`}>이 분야 둘러보기</Link></span>
                      }
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div>
            <h2>같이 켜면 알아 둘 것</h2>
            {pairs.length === 0
              ? <p className="mute">도구가 하나라 비교할 쌍이 없어요.</p>
              : (() => {
                  const rel = p => p.state === 'no_info' ? 'no_info' : p.relation
                  const main = pairs.filter(p => IMPORTANT.includes(rel(p)))
                    .sort((x, y) => IMPORTANT.indexOf(rel(x)) - IMPORTANT.indexOf(rel(y)))
                  const situ = pairs.filter(p => rel(p) === 'situational')
                  const rest = pairs.filter(p => !IMPORTANT.includes(rel(p)) && rel(p) !== 'situational')
                  const count = k => pairs.filter(p => rel(p) === k).length
                  return <>
                    <p className="mute" style={{ fontSize: 14, margin: '0 0 var(--s3)' }}>
                      담은 도구 {box.length}개를 둘씩 짝지은 {pairs.length}쌍 중 꼭 알아 둘 것만 펼쳐 둬요.
                      <b> 겹침</b>은 같은 일을 해서 하나만 켜도 되는 쌍, <b>보완</b>은 같이 쓰면 서로 빈 곳을 채우는 쌍이에요.
                    </p>
                    <p className="n" style={{ fontSize: 14, margin: '0 0 var(--s3)' }}>
                      겹침 {count('overlap')} · 보완 {count('complement')} · 상황따라 {count('situational')} · 관계 없음 {count('none')}
                      {count('no_info') > 0 && ` · 확인된 정보 없음 ${count('no_info')}`}
                    </p>
                    {main.length === 0 && <p className="mute">겹치거나 같이 쓰면 좋은 쌍은 없어요.</p>}
                    {main.map(p => <PairRow key={`${p.a}-${p.b}`} p={p} byId={byId} />)}
                    {situ.length > 0 && (
                      <details style={{ marginTop: 'var(--s3)' }}>
                        <summary>상황따라 {situ.length}쌍 보기 (기능이 일부 겹쳐서, 하는 일에 따라 하나를 고르면 돼요)</summary>
                        {situ.map(p => <PairRow key={`${p.a}-${p.b}`} p={p} byId={byId} />)}
                      </details>
                    )}
                    {rest.length > 0 && (
                      <details style={{ marginTop: 'var(--s3)' }}>
                        <summary>나머지 {rest.length}쌍 보기 (관계 없음{count('no_info') > 0 ? '·확인된 정보 없음' : ''})</summary>
                        {rest.map(p => <PairRow key={`${p.a}-${p.b}`} p={p} byId={byId} />)}
                      </details>
                    )}
                  </>
                })()
            }
            <p className="note" style={{ marginTop: 'var(--s4)' }}>
              "확인된 정보 없음"은 안전하다는 뜻이 아니에요. <Link to="/help">낱말 풀이</Link>
            </p>
          </div>
        </div>

        <div className="row-actions">
          <Link className="btn btn-p" to="/ask/situation">다음: 질문 세 가지 →</Link>
          <button className="btn" onClick={clearBox}>도구함 비우기</button>
        </div>
      </div>
    </main>
  )
}
