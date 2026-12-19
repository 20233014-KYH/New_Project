import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { getCategories, getStarters, fmt, plainFact, tokenRank } from '../api.js'
import { josa } from '../josa.js'
import AddButton from '../components/AddButton.jsx'
import InstallSteps from '../components/InstallSteps.jsx'

// 12/8 검수: "대화마다"가 메시지마다로 읽혀서 '켜 두면 드는 양'으로 바꿈. 많은 편인지는 빈 대화의 %가 아니라 잰 도구들 사이 순서로(12/13)
function TokenLine({ n }) {
  const rank = tokenRank(n)
  return (
    <p className="sc-tok">
      <span className="mute">켜 두면 드는 토큰</span>
      <b className="n">{n == null ? '안 잼' : `+${fmt(n)}`}</b>
      {rank && <span className="mute">{rank}</span>}
    </p>
  )
}
// 12/13 형원 "설명이 길어서 안 보임": 카드에는 도구 설명 첫 문장만(나머지는 도구 상세에 그대로)
const firstSentence = s => (String(s || '').match(/^.*?[요다]\.(?=\s|$)/) || [s])[0]

// 도구 한 줄(12/13 형원 "오른쪽 여백이 많아서 가로로 긴 직사각형"): 이름·한 줄 설명 | 써 본 일과 결과 | 토큰·담기, 아래에 설치하는 법
function StarterRow({ t, uses, box, onToggle }) {
  return (
    <div className="panel starter-card">
      <div className="sc-head">
        <h3><Link to={`/tool/${t.id}`} style={{ textDecoration: 'none' }}>{t.name}</Link></h3>
        <p>{firstSentence(t.summary_ko || t.desc_en)}</p>
      </div>
      <div className="sc-uses">
        {uses.map(u => (
          <div key={u.key} className="use">
            <b>{u.head}</b>
            <div>{u.body}</div>
            {u.cost && <div className="mute" style={{ fontSize: 13.5 }}>알아 둘 점: {u.cost}</div>}
          </div>
        ))}
      </div>
      <div className="sc-side">
        <TokenLine n={t.tokens} />
        <AddButton id={t.id} box={box} onToggle={onToggle} />
      </div>
      <div className="sc-install"><InstallSteps id={t.id} name={t.name} repo={t.repo} /></div>
    </div>
  )
}
const usesOf = t => t.uses.map(u => ({
  key: u.situation,
  // 12/19 허준서 검수: caveman만 '이럴 때 / 시험:' 모양이라 다른 도구와 같은 '써 본 일' 모양으로 맞춤
  head: u.label ? `써 본 일: ${u.label}${u.basis ? ` · ${josa(u.basis, '을')} 가장 중요하게 볼 때` : ''}` : '써 보니',
  body: u.result,
  cost: u.cost,
}))
const designUses = t => [
  { key: 'how', head: '쓰는 법', body: t.traits.how },
  ...(t.traits.points?.[0] ? [{ key: 'pt', head: '써 보니', body: plainFact(t.traits.points[0]) }] : []),
]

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
          우리가 직접 시험해서 Claude 기본 기능만큼 해내면서 더 빠르거나, 토큰이 적거나, 결과가 더 좋았던 도구만 모았어요. 무엇이 나았고 무엇을 알아 둬야 하는지 같이 보여 드려요.
          나머지 일은 직접 써 보니 기본 기능으로도 충분했어요.
        </p>

        {groups.map(g => (
          <section key={g.id} style={{ marginTop: 'var(--s8)' }}>
            <h2 style={{ marginBottom: 'var(--s1)' }}>{g.name}</h2>
            <p className="mute" style={{ margin: '0 0 var(--s4)', fontSize: 15 }}>{g.desc}</p>
            <div className="starter">
              {g.tools.map(t => <StarterRow key={t.id} t={t} uses={usesOf(t)} box={box} onToggle={toggleBox} />)}
            </div>
          </section>
        ))}

        {starters.design.length > 0 && (
          <section style={{ marginTop: 'var(--s8)' }}>
            <h2 style={{ marginBottom: 'var(--s1)' }}>화면 디자인</h2>
            <p className="mute" style={{ margin: '0 0 var(--s4)', fontSize: 15 }}>디자인은 좋아하는 게 사람마다 달라서 하나를 추천하지 않고, 직접 써 본 쓰는 법과 특징을 보여 드려요.</p>
            <div className="starter">
              {starters.design.map(t => <StarterRow key={t.id} t={t} uses={designUses(t)} box={box} onToggle={toggleBox} />)}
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
