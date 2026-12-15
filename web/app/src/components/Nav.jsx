import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useState } from 'react'

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}

export default function Nav() {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const boxCount = getBox().length

  function handleSearch(e) {
    e.preventDefault()
    if (q.trim()) navigate(`/find?q=${encodeURIComponent(q.trim())}`)
  }

  return (
    <nav className="nav">
      <div className="c">
        <Link to="/home" className="logo">
          <span>🔧</span>
          <span>툴핏</span>
        </Link>

        <form className="hsearch" onSubmit={handleSearch}>
          <label htmlFor="nav-search" className="sr">도구 검색</label>
          <input
            id="nav-search"
            type="search"
            placeholder="도구 찾기 (예: 테스트, 토큰)"
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </form>

        <div className="nav-links">
          {/* 12/13 형원: 추천받기·처음이에요가 작아서 홈이 메인처럼 보임 → 세 메뉴를 같은 무게로, 처음 온 사람 순서대로 */}
          <NavLink to="/start">처음이에요</NavLink>
          <NavLink to="/guide">추천받기</NavLink>
          {/* 둘러보기와 도구함은 한 화면(11/30 형원) */}
          <NavLink to="/box">
            둘러보기·도구함
            {boxCount > 0 && <span className="pill">{boxCount}</span>}
          </NavLink>
        </div>
      </div>
    </nav>
  )
}
