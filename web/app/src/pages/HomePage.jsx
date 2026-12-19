import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { searchTools, getCategories, getGoals, fmt, freeTextStatus } from '../api.js'
import PromptBox from '../components/PromptBox.jsx'

// 'YYYY-MM-DD' → '2026년 11월 30일'
const koDate = d => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return `${y}년 ${Number(m)}월 ${Number(dd)}일` }
const DEMO_IDS = ['superpowers', 'ecc', 'caveman']

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}

export default function HomePage() {
  const [q, setQ] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [box, setBox] = useState(getBox)
  const [allTools, setAllTools] = useState([])
  const [toolCount, setToolCount] = useState(0)
  const [catName, setCatName] = useState({})
  const [goals, setGoals] = useState([])
  const [ask, setAsk] = useState('')
  const [aiOn, setAiOn] = useState(null)   // 추천받기 글을 AI가 읽는지(키가 없으면 false → AI 안내 숨김)
  const inputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    searchTools('').then(tools => {
      setAllTools(tools)
      setToolCount(tools.length)
    })
    getGoals().then(setGoals)
    freeTextStatus().then(st => setAiOn(!!st?.enabled))
    getCategories().then(cats => {
      const map = {}
      cats.forEach(c => { map[c.id] = c.name })
      setCatName(map)
    })
  }, [])

  useEffect(() => {
    if (!q.trim()) { setSuggestions([]); return }
    searchTools(q).then(res => setSuggestions(res.slice(0, 6)))
  }, [q])

  function toggleBox(id) {
    const next = box.includes(id) ? box.filter(x => x !== id) : [...box, id]
    setBox(next)
    saveBox(next)
  }

  function fillDemo() {
    saveBox(DEMO_IDS)
    setBox(DEMO_IDS)
    navigate('/box')
  }

  // 목록을 마지막으로 고친 날(새 도구를 넣거나 별·버전을 다시 읽은 날 중 가장 늦은 날)과 그날 새로 들어온 도구
  const lastUpdate = allTools.flatMap(t => [t.added_at, t.refreshed_at, t.checked_at]).filter(Boolean).sort().pop()
  const lastAdded = allTools.map(t => t.added_at).filter(Boolean).sort().pop()
  const recent = allTools.filter(t => lastAdded && t.added_at === lastAdded)

  return (
    <main>
      <div className="c">
        {/* 12/13 형원: 처음이에요·추천받기가 위 메뉴에만 작게 있어서 홈이 메인 기능처럼 보임 → 맨 위에 시작할 곳 세 개 */}
        <h1 tabIndex={-1}>나에게 맞는 Claude Code 도구 찾기</h1>
        <p className="lead">직접 써 본 도구 중에서 골라 드리고, 같이 켜면 겹치는 도구도 알려 드려요. 어디서 시작할지 하나 고르세요.</p>
        <div className="doors">
          <Link className="door door-main" to="/start">
            <span className="door-who">Claude Code 도구가 처음이면</span>
            <b>처음이에요</b>
            <span className="door-what">직접 시험해서 빠르기·토큰·결과 중 하나라도 기본 기능보다 나았던 도구만 모았어요.</span>
            <span className="door-go">처음 쓸 도구 보기 →</span>
          </Link>
          <Link className="door" to="/guide">
            <span className="door-who">하려는 일이 정해져 있으면</span>
            <b>추천받기</b>
            <span className="door-what">하려는 일을 글로 적거나 질문 네 개에 답하면 맞는 도구와 기본 기능으로 충분한 일을 알려 드려요.</span>
            <span className="door-go">추천받기 →</span>
          </Link>
          <Link className="door" to="/box">
            <span className="door-who">이미 쓰는 도구가 있으면</span>
            <b>내 도구 점검</b>
            <span className="door-what">도구함에 담으면 같이 켰을 때 겹치는 짝과 드는 토큰을 보여 드려요.</span>
            <span className="door-go">도구함 열기 →</span>
          </Link>
        </div>

        <div className="hero" style={{ marginTop: 'var(--s12)' }}>
          <div>
            <h2>하려는 일로 바로 추천받기</h2>
            {/* 12/13 형원: Claude에 묻듯이 적으면 추천받기 화면이 그 글을 바로 읽는다(글은 주소에 넣지 않고 화면 사이로만 넘김) */}
            <PromptBox id="ask" value={ask} onChange={setAsk} onSubmit={text => navigate('/guide', { state: { text } })} aiNote={aiOn !== false} />
            <p className="mute" style={{ margin: 'var(--s6) 0 0', fontSize: 15 }}>또는 비슷한 상황을 골라도 돼요</p>
            <div className="paths" style={{ marginTop: 'var(--s3)', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))' }}>
              {goals.map(g => (
                <Link key={g.id} className="path" to={`/guide?goal=${g.id}`}>
                  <b>{g.label}</b>
                  <span>{g.desc}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="panel">
            <h2>이미 쓰는 도구가 있나요?</h2>
            <p className="mute" style={{ marginTop: 0 }}>담으면 같이 켰을 때 겹치는 도구와 드는 토큰을 보여 드려요.</p>
            <div className="bigsearch">
              <label htmlFor="q">도구 이름</label>
              <input
                id="q"
                ref={inputRef}
                type="search"
                role="combobox"
                aria-expanded={suggestions.length > 0}
                aria-controls="sugg"
                aria-autocomplete="list"
                placeholder="예: superpowers"
                autoComplete="off"
                value={q}
                onChange={e => setQ(e.target.value)}
              />
              {suggestions.length > 0 && (
                <ul className="sugg" id="sugg" role="listbox" aria-label="찾은 도구">
                  {suggestions.map((t, i) => (
                    <li key={t.id} role="option" id={`sg-${i}`} aria-selected="false">
                      <div>
                        <Link to={`/tool/${t.id}`}>{t.name}</Link>
                        <small>
                          {catName[t.category] || ''} ·{' '}
                          {t.tokens == null ? '측정 안 함' : `켜 두면 드는 토큰 +${fmt(t.tokens)}`}
                        </small>
                      </div>
                      <button
                        className="add"
                        aria-pressed={box.includes(t.id)}
                        onClick={() => toggleBox(t.id)}
                      >
                        {box.includes(t.id) ? '빼기' : '담기'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="hint">
                <Link to="/box">내 도구함 보기{box.length ? ` (${box.length}개)` : ''}</Link> · 구경만 하려면{' '}
                <button type="button" onClick={fillDemo}>예시 3개로 채워 보기</button>
              </p>
            </div>
            <div className="paths" style={{ marginTop: 'var(--s4)' }}>
              <Link className="path" to="/browse/1">
                <b>분야별로 둘러보기</b>
                <span>6개 분야, {toolCount}개 도구</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 1.9배 한 줄은 처음 보는 사람이 뜻을 알 수 없어서 빼고, 목록이 어떻게 새로 고쳐지는지 알려 준다(11/30 형원) */}
        <section className="fact update" aria-labelledby="upd">
          <div>
            <div className="mute" style={{ fontSize: 14 }}>목록을 마지막으로 고친 날</div>
            <div className="big n" style={{ fontSize: 28 }}>{koDate(lastUpdate)}</div>
            <div className="mute" style={{ fontSize: 14 }}>지금 도구 {toolCount}개 · 매주 월요일에 새 도구를 찾아요</div>
          </div>
          <div>
            <h2 id="upd" style={{ marginTop: 0 }}>도구 목록은 매주 새로 고쳐져요</h2>
            <ol className="flow">
              <li><b>새 도구 찾기</b> 매주 월요일, GitHub에서 Claude Code 도구 중 별이 500개 넘고 최근 3달 안에 고쳐진 것을 찾아요.</li>
              <li><b>분야마다 10개만 남기기</b> AI가 어느 분야 도구인지 가르고, 분야마다 별이 많은 10개만 남겨요. 우리가 직접 써 본 도구는 빠지지 않아요.</li>
              <li><b>토큰 재기</b> 새 도구도 다른 도구와 똑같은 방법으로 켜 두면 드는 토큰을 재요.</li>
              <li><b>겹치는지 보기</b> 다른 도구와 같이 켜면 겹치는지 AI가 세 번 따로 봐요. 답이 갈리거나 같은 분야 도구끼리면 팀원이 다시 확인하고, 그 전까지는 'AI 추정'으로 표시해요.</li>
              <li><b>확인하고 올리기</b> 팀원이 결과를 확인한 뒤 사이트에 올려요.</li>
            </ol>
            {recent.length > 0 && (
              <p style={{ margin: 'var(--s4) 0 0' }}>
                {koDate(lastAdded)}에 새로 들어온 도구:{' '}
                {recent.map((t, i) => <span key={t.id}>{i > 0 && ', '}<Link to={`/tool/${t.id}`}>{t.name}</Link></span>)}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
