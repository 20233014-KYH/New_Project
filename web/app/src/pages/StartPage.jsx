import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { getCategories, getStarters, fmt, plainFact, tokenRank } from '../api.js'
import AddButton from '../components/AddButton.jsx'
import InstallSteps from '../components/InstallSteps.jsx'

// 12/8 검수: "대화마다"가 메시지마다로 읽혀서 '켜 두면 드는 양'으로 바꿈. 많은 편인지는 빈 대화의 %가 아니라 잰 도구들 사이 순서로(12/13)
const tokenLine = n => n == null ? '켜 두면 드는 토큰: 못 잼' : `켜 두면 드는 토큰 +${fmt(n)}${tokenRank(n) ? ` (${tokenRank(n)})` : ''}`

// 처음이에요(11/30 형원 "입문용 추천 목록 + 사용 예시"): 우리가 직접 시험해서 기본 기능보다 나았던 도구만 모아,
// 그 도구를 어떤 일에 써 봤고 어땠는지(사용 예시)를 같이 보여 준다. 고르는 규칙은 api.js getStarters
function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}

export default function StartPage() {
  const [categories, setCategories] = useState([])
  const [starters, setStarters] = useState({ tools: [], design: [] })
  const [box, setBox] = useState(getBox)

  useEffect(() => {
    getCategories().then(setCategories)
    getStarters().then(setStarters)
  }, [])

  function toggleBox(id) {
    const next = box.includes(id) ? box.filter(x => x !== id) : [...box, id]
    setBox(next)
    saveBox(next)
  }

  const groups = categories.map(c => ({ ...c, tools: starters.tools.filter(t => t.category === c.id) })).filter(g => g.tools.length)

  return (
    <main>
      <div className="c">
        <Link className="back" to="/home">← 처음으로</Link>
        <h1 tabIndex={-1}>처음이라면 이 도구부터</h1>
        <p className="lead">
          우리가 직접 시험해서 빠르기·토큰·결과 중 하나라도 Claude 기본 기능보다 나았던 도구만 모았어요. 무엇이 나았고 대신 무엇을 내줘야 하는지 같이 보여 드려요.
          나머지 일은 직접 써 보니 기본 기능으로도 충분했어요.
        </p>

        {groups.map(g => (
          <section key={g.id} style={{ marginTop: 'var(--s8)' }}>
            <h2 style={{ marginBottom: 'var(--s1)' }}>{g.name}</h2>
            <p className="mute" style={{ margin: '0 0 var(--s4)', fontSize: 15 }}>{g.desc}</p>
            <div className="starter">
              {g.tools.map(t => (
                <div key={t.id} className="panel starter-card">
                  <h3><Link to={`/tool/${t.id}`} style={{ textDecoration: 'none' }}>{t.name}</Link></h3>
                  <p style={{ margin: 0, fontSize: 15 }}>{t.summary_ko || t.desc_en}</p>
                  {t.uses.map(u => (
                    <div key={u.situation} className="use">
                      {u.situation === 'tested'
                        ? <>{u.label && <><b>이럴 때 쓰세요</b><div style={{ marginBottom: 'var(--s2)' }}>{u.label}</div></>}<b>써 보니</b></>
                        : <b>써 본 일: {u.label}</b>}
                      <div>{u.result}</div>
                      {u.cost && <div className="mute" style={{ fontSize: 13.5 }}>대신 {u.cost}</div>}
                    </div>
                  ))}
                  <p className="n mute" style={{ fontSize: 13.5, margin: 'var(--s3) 0 var(--s3)' }}>
                    {tokenLine(t.tokens)}
                  </p>
                  <AddButton id={t.id} box={box} onToggle={toggleBox} />
                  <InstallSteps id={t.id} name={t.name} repo={t.repo} />
                </div>
              ))}
            </div>
          </section>
        ))}

        {starters.design.length > 0 && (
          <section style={{ marginTop: 'var(--s8)' }}>
            <h2 style={{ marginBottom: 'var(--s1)' }}>화면 디자인</h2>
            <p className="mute" style={{ margin: '0 0 var(--s4)', fontSize: 15 }}>디자인은 좋아하는 게 사람마다 달라서 하나를 추천하지 않고, 직접 써 본 쓰는 법과 특징을 보여 드려요.</p>
            <div className="starter">
              {starters.design.map(t => (
                <div key={t.id} className="panel starter-card">
                  <h3><Link to={`/tool/${t.id}`} style={{ textDecoration: 'none' }}>{t.name}</Link></h3>
                  <p style={{ margin: 0, fontSize: 15 }}>{t.summary_ko || t.desc_en}</p>
                  <div className="use">
                    <b>쓰는 법</b>
                    <div>{t.traits.how}</div>
                  </div>
                  {t.traits.points?.[0] && (
                    <div className="use">
                      <b>써 보니</b>
                      <div>{plainFact(t.traits.points[0])}</div>
                    </div>
                  )}
                  <p className="n mute" style={{ fontSize: 13.5, margin: 'var(--s3) 0 var(--s3)' }}>
                    {tokenLine(t.tokens)}
                  </p>
                  <AddButton id={t.id} box={box} onToggle={toggleBox} />
                  <InstallSteps id={t.id} name={t.name} repo={t.repo} />
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="row-actions" style={{ marginTop: 'var(--s8)' }}>
          <Link className="btn btn-p" to="/guide">내 상황에 맞게 추천받기</Link>
          <Link className="btn" to="/box">담은 도구 보기·더 둘러보기</Link>
        </div>
      </div>
    </main>
  )
}
