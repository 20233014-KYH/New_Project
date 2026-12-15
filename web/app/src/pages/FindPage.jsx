import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { searchTools, getCategories } from '../api.js'
import ToolItem from '../components/ToolItem.jsx'

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}

export default function FindPage() {
  const [searchParams] = useSearchParams()
  const q = searchParams.get('q') || ''
  const [results, setResults] = useState([])
  const [box, setBox] = useState(getBox)
  const [catName, setCatName] = useState({})
  const [total, setTotal] = useState(0)

  useEffect(() => {
    getCategories().then(cats => setCatName(Object.fromEntries(cats.map(c => [c.id, c.name]))))
    searchTools('').then(all => setTotal(all.length))
  }, [])

  useEffect(() => {
    if (!q) { setResults([]); return }
    searchTools(q).then(setResults)
  }, [q])

  function toggleBox(id) {
    const next = box.includes(id) ? box.filter(x => x !== id) : [...box, id]
    setBox(next)
    saveBox(next)
  }

  return (
    <main>
      <div className="c">
        <h1 tabIndex={-1}>"{q}" 찾은 결과 {results.length}개</h1>
        <p className="lead">도구 이름과 한국어 소개, 분야 이름에서 찾았어요. 한국어로도 찾을 수 있어요(예: 테스트, 토큰, 화면).</p>

        {results.length === 0
          ? <div className="empty">
              맞는 도구가 없어요. 다른 말로 찾거나 지금 있는 {total}개를{' '}
              <Link to="/browse/1">분야별로 둘러보세요</Link>.
            </div>
          : <div className="list">
              {results.map(t => <ToolItem key={t.id} t={t} box={box} onToggle={toggleBox} catName={catName[t.category]} />)}
            </div>
        }
      </div>
    </main>
  )
}
