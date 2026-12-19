import { useState, useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getTools, getCategories, judgeBox, searchTools, fmt } from '../api.js'
import Steps from '../components/Steps.jsx'
import { PairRow } from '../components/Reason.jsx'
import ToolItem from '../components/ToolItem.jsx'

// 도구함 + 둘러보기 한 화면(11/30 형원): 위에 내 도구함(같이 켜면 알아 둘 것), 바로 아래에 분야별 둘러보기.
// /box 와 /browse/:categoryId 둘 다 이 화면이고, /browse/3 으로 들어오면 그 분야를 펴고 둘러보기로 내려간다
const DEMO_IDS = ['superpowers', 'ecc', 'caveman']
// 펼쳐 둘 판정(꼭 알아야 할 것): 겹침(하나만 켜도 됨)·보완(같이 쓰면 좋음). 상황따라·관계 없음·정보 없음은 접어 둔다
const IMPORTANT = ['overlap', 'complement']
// 12/13 형원 "겹침 1 · 보완 0 · 상황따라 2 · 관계 없음 0 이 뭘 뜻하는지 모르겠음": 판정마다 뜻을 붙이고, 0쌍인 판정은 뺀다.
// 뜻은 낱말 풀이(HelpPage)와 같은 말
const REL_MEANING = [
  ['overlap', 'ov', '겹쳐요', '비슷한 일을 해요. 같이 켜면 토큰만 늘어서, 하는 일에 맞는 하나를 골라 켜면 돼요'],
  ['complement', 'co', '같이 쓰면 좋아요', '서로 다른 일을 해서 같이 쓰면 좋아요'],
  ['situational', 'si', '일부 겹쳐요', '기능이 일부 겹쳐요. 하는 일에 따라 둘 다 쓰거나 하나만 써요'],
  ['none', 'no', '안 겹쳐요', '하는 일이 겹치지 않아요'],
  ['no_info', 'no', '확인된 정보 없음', '아직 판정하지 않았어요. 안전하다는 뜻은 아니에요'],
]
const EV_FROM_LABEL = { '직접 시험': 'tested', '사람 검토': 'human_review', 'AI 추정': 'ai_estimate', 'AI 한 번 추정': 'ai_single' }
const SORTS = [
  ['stars', 'GitHub 별 많은 순'],
  ['tokens', '켜 두면 드는 토큰 적은 순'],
  ['pushed', '최근 업데이트 순'],
  ['name', '이름 순'],
]
const SORTER = {
  stars: (a, b) => (b.stars || 0) - (a.stars || 0),
  tokens: (a, b) => (a.tokens ?? 1e9) - (b.tokens ?? 1e9),
  pushed: (a, b) => (b.pushed_at || '').localeCompare(a.pushed_at || ''),
  name: (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
}

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}
// 툴핏 플러그인(plugins/toolfit)이 알려 주는 주소 /box?ids=a,b,c 로 오면 그 도구들로 도구함을 채운다(12/15).
// 한 번 읽고 주소에서 지워서, 새로 고침해도 그 뒤에 고친 도구함이 유지되게 한다. 요청당 40개까지(서버와 같은 한도)
function boxFromUrl(search) {
  const raw = new URLSearchParams(search).get('ids')
  if (!raw) return null
  return [...new Set(raw.split(',').map(s => s.trim()).filter(Boolean))].slice(0, 40)
}
function initialBox() {
  const fromUrl = boxFromUrl(window.location.search)
  if (!fromUrl) return getBox()
  saveBox(fromUrl)
  window.history.replaceState(window.history.state, '', window.location.pathname)
  return fromUrl
}

export default function BoxPage() {
  const { categoryId } = useParams()
  const [box, setBox] = useState(initialBox)
  const [tools, setTools] = useState([])
  const [byId, setById] = useState({})
  const [categories, setCategories] = useState([])
  const [pairs, setPairs] = useState([])
  const [archived, setArchived] = useState([])   // 카탈로그에서 보관돼서 도구함에서 뺀 도구
  const [catId, setCatId] = useState(Number(categoryId) || 1)
  const [q, setQ] = useState('')
  const [found, setFound] = useState([])
  const [sort, setSort] = useState('stars')
  const browseRef = useRef(null)

  useEffect(() => {
    getTools().then(list => {
      const map = Object.fromEntries(list.map(t => [t.id, t]))
      setTools(list)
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

  // 메뉴·다른 화면에서 /browse/3 으로 오면 그 분야를 펴고 둘러보기 칸으로 내려감
  useEffect(() => {
    if (!categoryId) return
    setCatId(Number(categoryId) || 1)
    requestAnimationFrame(() => browseRef.current?.scrollIntoView({ block: 'start' }))
  }, [categoryId])

  useEffect(() => {
    if (box.length < 2) { setPairs([]); return }
    judgeBox(box).then(setPairs)
  }, [box])

  useEffect(() => {
    if (!q.trim()) { setFound([]); return }
    searchTools(q.trim()).then(setFound)
  }, [q])

  function toggleBox(id) {
    const next = box.includes(id) ? box.filter(x => x !== id) : [...box, id]
    setBox(next)
    saveBox(next)
  }
  function clearBox() { saveBox([]); setBox([]) }
  function fillDemo() { saveBox(DEMO_IDS); setBox(DEMO_IDS) }
  function showCat(id) {
    setCatId(id)
    setQ('')
    browseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const catName = Object.fromEntries(categories.map(c => [c.id, c.name]))
  const totalTokens = box.reduce((s, id) => s + (byId[id]?.tokens || 0), 0)
  const unmeasured = box.filter(id => byId[id] && byId[id].tokens == null).length   // 못 잰 도구는 합계에서 빠짐
  const rel = p => p.state === 'no_info' ? 'no_info' : p.relation
  const count = k => pairs.filter(p => rel(p) === k).length
  // 판정마다 근거가 무엇인지 쌍 수로(12/8 검수: 직접 시험이 적다는 걸 숨기지 않고 먼저 보여 줌). 누가 확인했는지는 적지 않음(11/30 형원)
  const evOf = p => p.review_state || EV_FROM_LABEL[p.review]
  const evCount = k => pairs.filter(p => p.state !== 'no_info' && evOf(p) === k).length
  const clashMap = {}
  pairs.filter(p => p.relation === 'overlap').forEach(p => {
    clashMap[p.a] = (clashMap[p.a] || []).concat(byId[p.b]?.name || p.b)
    clashMap[p.b] = (clashMap[p.b] || []).concat(byId[p.a]?.name || p.a)
  })
  const nameOf = id => byId[id]?.name || id
  const title = p => <>{nameOf(p.a)} × {nameOf(p.b)}</>

  const cat = categories.find(c => c.id === catId)
  const searching = q.trim().length > 0
  const list = (searching ? found : tools.filter(t => t.category === catId)).slice().sort(SORTER[sort])

  return (
    <main>
      <div className="c">
        <Steps current={1} />
        <h1 tabIndex={-1}>내 도구함</h1>
        <p className="lead">지금 켜 둔 도구를 담으면, 같이 켰을 때 겹치는 도구와 켜 두기만 해도 드는 토큰을 보여 드려요. 아래 목록에서 바로 담을 수 있어요.</p>

        {box.length === 0 ? (
          <div className="empty">
            <b style={{ color: 'var(--text)' }}>아직 담은 도구가 없어요.</b> 아래 둘러보기에서 지금 켜 둔 도구를 담아 보세요.
            <div className="row-actions" style={{ marginTop: 'var(--s3)' }}>
              <button className="btn btn-sm" onClick={fillDemo}>예시 3개로 채워 보기</button>
            </div>
          </div>
        ) : (
          <>
            <div className="status">
              <span>도구함 <b className="n">{box.length}</b>개</span>
              <span className="n">같이 켜 두면 대화 시작에 최대 +{fmt(totalTokens)}토큰{unmeasured > 0 && <span className="mute"> (못 잰 도구 {unmeasured}개 빼고)</span>}</span>
              {count('overlap') > 0 && <span style={{ color: 'var(--accent)', fontWeight: 600 }}>겹쳐요 {count('overlap')}쌍</span>}
              {archived.length > 0 && <span className="mute">{archived.join(', ')}은(는) 목록에서 빠져서 도구함에서도 뺐어요</span>}
            </div>
            <details style={{ margin: '0 0 var(--s6)' }}>
              <summary>"켜 두면 드는 토큰"이 뭐예요?</summary>
              <p>도구를 켜 두면 Claude가 대화를 시작할 때 도구 설명을 먼저 읽어요. 메시지를 보낼 때마다 그만큼씩 더 쌓이는 건 아니고, 대화 내내 그 설명이 자리를 차지해요. 도구를 하나씩만 켜고 첫 응답에서 늘어난 양을 우리가 직접 쟀어요.</p>
              <p>늘어나는 양은 Claude 앱에서 쓰든 터미널에서 쓰든 같아요. '최대'는 하나씩 잰 값을 더한 것이라, 실제로 같이 켜면 이보다 적거나 같아요.</p>
            </details>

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
                                  <Link to={`/tool/${id}`}>{nameOf(id)}</Link>
                                  <span>
                                    <span className="n mute" style={{ fontSize: 14 }}>
                                      {byId[id]?.tokens == null ? '토큰 안 잼' : `+${fmt(byId[id].tokens)}`}
                                    </span>{' '}
                                    <button className="add" aria-pressed="true" aria-label={`${nameOf(id)} 빼기`} onClick={() => toggleBox(id)}>빼기</button>
                                  </span>
                                </div>
                              ))
                            : <span className="slot-empty">비어 있음 · <button type="button" className="linkbtn" onClick={() => showCat(c.id)}>이 분야 보기</button></span>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div>
                <h2>같이 켜면 알아 둘 것</h2>
                {pairs.length === 0
                  ? <p className="mute">도구가 하나라 비교할 짝이 없어요.</p>
                  : (() => {
                      const main = pairs.filter(p => IMPORTANT.includes(rel(p))).sort((x, y) => IMPORTANT.indexOf(rel(x)) - IMPORTANT.indexOf(rel(y)))
                      const situ = pairs.filter(p => rel(p) === 'situational')
                      const rest = pairs.filter(p => !IMPORTANT.includes(rel(p)) && rel(p) !== 'situational')
                      return <>
                        <p style={{ fontSize: 15, margin: '0 0 var(--s2)' }}>담은 도구 {box.length}개를 둘씩 짝지으면 <b className="n">{pairs.length}쌍</b>이에요.</p>
                        <ul className="rel-sum">
                          {REL_MEANING.filter(([k]) => count(k) > 0).map(([k, cls, label, mean]) => (
                            <li key={k}>
                              <span className={`tag ${cls}`}>{label}</span>
                              <b className="n">{count(k)}쌍</b>
                              <span className="mute">{mean}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="n mute" style={{ fontSize: 14, margin: '0 0 var(--s3)' }}>
                          어떻게 판정했나: 직접 시험 {evCount('tested')}쌍 · 사람 검토 {evCount('human_review')}쌍 · AI 추정 {evCount('ai_estimate')}쌍
                          {evCount('ai_single') > 0 && ` · AI 한 번 추정 ${evCount('ai_single')}쌍`} <Link to="/help">근거 뜻</Link>
                        </p>
                        {main.length === 0 && <p className="mute">하나만 켜도 되는 짝이나 같이 쓰면 좋은 짝은 없어요.</p>}
                        {main.map(p => <PairRow key={`${p.a}-${p.b}`} p={p} title={title(p)} />)}
                        {situ.length > 0 && (
                          <details style={{ marginTop: 'var(--s3)' }}>
                            <summary>일부 겹쳐요 {situ.length}쌍 · 하는 일에 따라 둘 다 쓰거나 하나만 써요</summary>
                            <p className="note" style={{ margin: 'var(--s2) 0' }}>토큰 비교는 켜 두면 처음 읽는 양이에요. 훅이나 MCP 도구가 일하는 동안 늘리거나 줄이는 양은 빠져 있어요.</p>
                            {situ.map(p => <PairRow key={`${p.a}-${p.b}`} p={p} title={title(p)} />)}
                          </details>
                        )}
                        {rest.length > 0 && (
                          <details style={{ marginTop: 'var(--s3)' }}>
                            <summary>안 겹쳐요 {count('none')}쌍{count('no_info') > 0 && ` · 확인된 정보 없음 ${count('no_info')}쌍`}</summary>
                            {rest.map(p => <PairRow key={`${p.a}-${p.b}`} p={p} title={title(p)} />)}
                          </details>
                        )}
                        {count('no_info') > 0 && (
                          <p className="note" style={{ marginTop: 'var(--s4)' }}>"확인된 정보 없음"은 안전하다는 뜻이 아니에요. <Link to="/help">낱말 풀이</Link></p>
                        )}
                      </>
                    })()}
              </div>
            </div>

            <div className="row-actions">
              <Link className="btn btn-p" to="/ask/situation">다음: 질문 네 가지 →</Link>
              <button className="btn" onClick={clearBox}>도구함 비우기</button>
            </div>
          </>
        )}

        <section ref={browseRef} id="browse" style={{ marginTop: 'var(--s12)', scrollMarginTop: 'var(--s6)' }}>
          <h2 style={{ fontSize: 24 }}>도구 둘러보기</h2>
          <p className="mute" style={{ marginTop: 0 }}>분야를 고르고 지금 켜 둔 도구나 써 보고 싶은 도구를 담으세요. 담으면 위 도구함에 바로 들어가요.</p>
          <div className="choice" role="group" aria-label="분야" style={{ marginBottom: 'var(--s4)' }}>
            {categories.map(c => (
              <button key={c.id} type="button" className="opt" aria-pressed={!searching && c.id === catId} onClick={() => showCat(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
          {!searching && cat && <p style={{ margin: '0 0 var(--s4)' }}>{cat.desc}. <span className="mute">이럴 때 찾으세요: {cat.when}</span></p>}

          <div className="toolbar">
            <label htmlFor="bq">찾기</label>
            <input id="bq" type="search" value={q} onChange={e => setQ(e.target.value)} autoComplete="off" placeholder="예: 테스트, 토큰, 디자인, DB" />
            <label htmlFor="bs">정렬</label>
            <select id="bs" value={sort} onChange={e => setSort(e.target.value)}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <span className="count n" aria-live="polite">{searching ? `전체에서 ${list.length}개` : `${list.length}개`}</span>
          </div>

          <div className="list">
            {list.length === 0
              ? <div className="empty" style={{ marginTop: 'var(--s4)' }}>"{q}"와 맞는 도구가 없어요. 다른 말로 찾아보세요(예: 테스트, 화면, 보안).</div>
              : list.map(t => (
                  <ToolItem key={t.id} t={t} box={box} onToggle={toggleBox}
                    catName={searching ? catName[t.category] : null}
                    clash={box.includes(t.id) ? clashMap[t.id] : null} />
                ))}
          </div>
        </section>
      </div>
    </main>
  )
}
