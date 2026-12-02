import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { searchTools, getCategories, getGoals, fmt } from '../api.js'

const HIGHLIGHT = {
  a: 'superpowers', b: 'ecc',
  text: '둘 다 켜도 결과는 같았지만 토큰은 약 1.9배, 시간은 약 1.5배 더 들었어요. ECC의 겹치는 기능은 한 번도 쓰이지 않았어요.',
}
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
  const inputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    searchTools('').then(tools => {
      setAllTools(tools)
      setToolCount(tools.length)
    })
    getGoals().then(setGoals)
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

  const measured = allTools.filter(t => t.tokens != null).length

  return (
    <main>
      <div className="c">
        <div className="hero">
          <div>
            <h1 tabIndex={-1}>어떤 일을 하려고 하나요?</h1>
            <p className="lead">
              상황을 고르면 우리가 직접 써 본 결과로 Claude Code 도구 조합을 추천해 드려요. 같이 켜면 겹치는 도구도 알려 드려요.
            </p>
            <div className="paths" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))' }}>
              {goals.map(g => (
                <Link key={g.id} className="path" to={`/guide?goal=${g.id}`}>
                  <b>{g.label}</b>
                  <span>{g.desc}</span>
                </Link>
              ))}
            </div>
            <div className="row-actions" style={{ marginTop: 'var(--s4)' }}>
              <Link className="btn btn-p" to="/guide">질문에 답하고 추천받기 →</Link>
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

        <section className="fact">
          <div>
            <div className="mute" style={{ fontSize: 14 }}>직접 써 본 결과</div>
            <div className="big n">약 1.9배</div>
            <div className="mute" style={{ fontSize: 14 }}>둘 다 켰을 때 토큰</div>
          </div>
          <div>
            <h2>{HIGHLIGHT.a}와 {HIGHLIGHT.b}를 같이 켜면</h2>
            <p className="mute" style={{ margin: 0 }}>{HIGHLIGHT.text}</p>
            <p style={{ margin: 'var(--s4) 0 0' }}>
              <Link to={`/tool/${HIGHLIGHT.b}`}>{HIGHLIGHT.b} 자세히 보기</Link>
            </p>
            <details style={{ marginTop: 'var(--s4)' }}>
              <summary>"켜 두면 드는 토큰"이 뭐예요?</summary>
              <p>도구를 켜 두면 Claude가 대화를 시작할 때마다 도구 설명을 먼저 읽어요. 그만큼 매번 토큰을 더 써요. 도구 하나만 켜고 늘어난 양을 쟀어요({measured}/{toolCount}개).</p>
            </details>
          </div>
        </section>
      </div>
    </main>
  )
}
