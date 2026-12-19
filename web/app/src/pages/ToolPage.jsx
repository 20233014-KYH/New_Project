import { useState, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getTool, getTools, getCategories, fmt, tokenRank, workCostNote } from '../api.js'
import InstallSteps from '../components/InstallSteps.jsx'
import { PairRow, evidenceWord } from '../components/Reason.jsx'
import { owner, githubUrl } from '../components/ToolItem.jsx'

function getBox() {
  try { return JSON.parse(sessionStorage.getItem('inv-box') || '[]') } catch { return [] }
}
function saveBox(ids) {
  try { sessionStorage.setItem('inv-box', JSON.stringify(ids)) } catch {}
}

// 토큰을 잰 날·Claude Code 버전(token_note 안에 있음). 12/15 검수 "숫자에 잰 조건이 안 보여요"
function measuredOn(note) {
  const m = /(\d{4}-\d{2}-\d{2}),\s*Claude Code ([\d.]+)/.exec(note || '')
  return m ? `${m[1]} · Claude Code ${m[2]}` : ''
}

export default function ToolPage() {
  const { id } = useParams()
  const [tool, setTool] = useState(null)
  const [catName, setCatName] = useState({})
  const [box, setBox] = useState(getBox)
  const [catOf, setCatOf] = useState({})
  const [nameOf, setNameOf] = useState({})

  useEffect(() => {
    getTool(id).then(setTool)
    getTools().then(ts => {
      setCatOf(Object.fromEntries(ts.map(t => [t.id, t.category])))
      setNameOf(Object.fromEntries(ts.map(t => [t.id, t.name])))
    })
    getCategories().then(cats => {
      const map = {}
      cats.forEach(c => { map[c.id] = c.name })
      setCatName(map)
    })
  }, [id])

  function toggleBox(tid) {
    const next = box.includes(tid) ? box.filter(x => x !== tid) : [...box, tid]
    setBox(next)
    saveBox(next)
  }

  if (!tool) return <main><div className="c"><p className="mute">불러오는 중…</p></div></main>

  const inBox = box.includes(tool.id)
  const scope = tool.scope || {}
  const parts = [
    ['스킬', scope.skills],
    ['명령', scope.commands],
    ['에이전트', scope.agents],
    ['MCP 도구', scope.mcp],
    ['훅', scope.hooks_total],
  ]
  const pm = Math.max(1, ...parts.map(p => p[1] || 0))

  const samePairs = (tool.pairs || []).filter(p => !catOf[p.otherId] || catOf[p.otherId] === tool.category)
  const otherPairs = (tool.pairs || []).filter(p => catOf[p.otherId] && catOf[p.otherId] !== tool.category)
  const otherNone = otherPairs.filter(p => p.relation === 'none').length
  const otherNoneAi = otherPairs.filter(p => p.relation === 'none' && evidenceWord(p) === 'AI 추정').length
  const clashes = (tool.pairs || []).filter(p => p.relation === 'overlap' && box.includes(p.otherId))

  return (
    <main>
      <div className="c">
        <p className="crumb">
          <Link to={`/browse/${tool.category}`}>{catName[tool.category] || ''}</Link> › {tool.name}
        </p>

        <div className="toolhead">
          <div>
            <h1 tabIndex={-1}>{tool.name}</h1>
            {tool.added_at && (
              <p className="mute" style={{ margin: 'var(--s1) 0 0', fontSize: 14 }}>매주 하는 새 도구 찾기로 최근에 새로 들어온 도구예요.</p>
            )}
            {tool.summary_ko
              ? <>
                  <p className="lead" style={{ marginTop: 'var(--s2)' }}>{tool.summary_ko}</p>
                  {/* 12/19 형원: '이럴 때 쓰세요'만으론 그냥 Claude와 뭐가 다른지 모름 → Claude만 쓸 때보다 나은 점 한 줄(data/vs_base.json) */}
                  {tool.vs_base?.gain
                    ? <p className="vs-gain"><b>Claude만 쓸 때보다</b> {tool.vs_base.gain}</p>
                    : tool.when_ko && <p style={{ margin: 'var(--s1) 0 0' }}><b>이럴 때 쓰세요</b> · {tool.when_ko}</p>}
                  <p className="mute" lang="en" style={{ fontSize: 13, margin: 'var(--s1) 0 0' }}>GitHub 원문: {tool.desc_en}</p>
                  <p className="mute" style={{ fontSize: 13, margin: 0 }}>
                    {tool.summary_draft ? '한국어 소개는 AI가 GitHub 원문을 읽고 쉽게 옮긴 거예요.' : '한국어 소개는 GitHub 원문을 쉬운 말로 옮긴 거예요.'}
                  </p>
                </>
              : <>
                  <p className="lead" lang="en" style={{ marginTop: 'var(--s2)' }}>{tool.desc_en}</p>
                  <p className="mute" style={{ fontSize: 13, margin: 'var(--s1) 0 0' }}>설명은 저장소 원문(영어)이에요.</p>
                </>}
          </div>
          <button
            className={`btn ${inBox ? '' : 'btn-p'}`}
            onClick={() => toggleBox(tool.id)}
          >
            {inBox ? '도구함에서 빼기' : '도구함에 담기'}
          </button>
        </div>

        {clashes.length > 0 && (
          <div className="banner" role="status">
            <b>도구함의 {clashes.map(p => p.otherId).join(', ')}와 겹쳐요.</b> 같이 켜면 비슷한 일을 하는 설명을 둘 다 읽어요.
          </div>
        )}

        <div className="split">
          <div>
            {tool.traits && (
              <>
                <h2>직접 써 본 특징</h2>
                <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
                  <p style={{ marginTop: 0 }}><b>쓰는 법</b> · {tool.traits.how}</p>
                  <ul style={{ paddingLeft: '1.2em', listStyle: 'disc' }}>
                    {tool.traits.points.map((p, i) => <li key={i}>{p.replace(/,?\s*\d{1,2}\/\d{1,2} 시험 기준/g, '')}</li>)}
                  </ul>
                  <p><b>알아 둘 점</b> · {tool.traits.cost}</p>
                  <p className="mute" style={{ fontSize: 13, marginBottom: 0 }}>{tool.traits.note} 우리가 같은 과제로 직접 만들어 보고 비교했어요.</p>
                </div>
              </>
            )}

            {((tool.situations || []).length > 0 || !tool.traits) && <h2 style={{ marginTop: tool.traits ? 'var(--s12)' : 0 }}>Claude 기본 기능과 비교</h2>}
            {(tool.situations || []).length === 0 && !tool.traits && (tool.vs_base?.compare
              ? <div className="panel">
                  <dl>
                    <dt style={{ fontWeight: 600 }}>기본 기능으로도</dt><dd style={{ margin: '0 0 var(--s2)' }}>{tool.vs_base.compare.base}</dd>
                    <dt style={{ fontWeight: 600 }}>이 도구를 깔면</dt><dd style={{ margin: '0 0 var(--s2)' }}>{tool.vs_base.compare.adds}</dd>
                    <dt style={{ fontWeight: 600 }}>알아 둘 점</dt><dd style={{ margin: 0 }}>{tool.vs_base.compare.cost}</dd>
                  </dl>
                  <p className="mute" style={{ fontSize: 13, marginBottom: 0 }}>도구 문서와 Claude Code 공식 문서를 나란히 놓고 비교했어요.</p>
                </div>
              : <div className="panel">이 도구는 아직 기본 기능과 비교해 시험하지 않았어요.</div>
            )}
            {(tool.situations || []).map(s => (
              <div key={s.id} className="panel" style={{ marginBottom: 'var(--s4)' }}>
                <h3 style={{ marginTop: 0 }}>{s.label}</h3>
                <dl>
                  <dt style={{ fontWeight: 600 }}>기본 기능으로도</dt><dd style={{ margin: "0 0 var(--s2)" }}>{s.base}</dd>
                  <dt style={{ fontWeight: 600 }}>{s.resultType === '기본충분' ? '시험 결과: 기본 기능으로 충분했어요' : s.resultType === '주의' ? '주의 (직접 시험)' : '이 도구를 깔면 더 좋은 때'}</dt><dd style={{ margin: "0 0 var(--s2)" }}>{s.better}</dd>
                  <dt style={{ fontWeight: 600 }}>알아 둘 점</dt><dd style={{ margin: 0 }}>{s.cost}</dd>
                </dl>
                {s.picks.length > 0 && (
                  <ul style={{ margin: 'var(--s2) 0 0', paddingLeft: '1.2em' }}>
                    {s.picks.map(p => (
                      <li key={p.priority}><b>{p.label}</b>이 중요하면 → {p.chosen === tool.name ? <b>{p.chosen}</b> : p.chosen} · {p.reason}</li>
                    ))}
                  </ul>
                )}
                <p className="mute" style={{ fontSize: 13, margin: 'var(--s2) 0 0' }}>근거: {(s.evidence || '').replace(/\s*\(.*\)\s*$/, '')}</p>
              </div>
            ))}
            {/* 12/16 가시성 검수: 직접 시험한 결과가 짝 목록 20여 줄 아래에 묻혀 있어서 위로 올림 */}
            <h2 style={{ marginTop: 'var(--s12)' }}>같은 분야 도구와 같이 켜면</h2>
            {samePairs.map(p => (
              <PairRow key={p.otherId} p={p} title={<Link to={`/tool/${p.otherId}`}>{nameOf[p.otherId] || p.otherId}</Link>} />
            ))}
            <h2 style={{ marginTop: 'var(--s8)' }}>다른 분야 도구와 같이 켜면</h2>
            {otherPairs.filter(p => p.relation !== 'none').map(p => (
              <PairRow key={p.otherId} p={p} extra={catName[catOf[p.otherId]] || ''}
                title={<Link to={`/tool/${p.otherId}`}>{nameOf[p.otherId] || p.otherId}</Link>} />
            ))}
            {otherNone > 0 && <p className="mute">나머지 다른 분야 도구 {otherNone}개와는 하는 일이 겹치지 않아요{otherNoneAi > 0 && ` (그중 ${otherNoneAi}개는 AI 추정)`}.</p>}
            <p className="note">
              'AI 추정'은 Claude와 Codex가 따로(새 도구는 Claude가 세 번) 도구 문서를 읽고 모두 같은 답을 낸 판정이에요. 같은 분야 도구끼리는 모두 팀원이 확인하거나 직접 써 봤고, AI 판정만으로 올린 건 분야가 다른 짝뿐이에요. 팀원이 다시 본 158쌍에서 겹치는 짝을 AI가 '안 겹쳐요'라고 한 적은 없었어요.
              토큰 비교는 켜 두면 처음 읽는 양이에요. 훅이나 MCP 도구가 일하는 동안 늘리거나 줄이는 양은 빠져 있어요.{' '}
              <Link to="/help">판정 낱말 풀이</Link>
            </p>

            <InstallSteps id={tool.id} name={tool.name} repo={tool.repo} folded={false} />
          </div>

          <aside className="spec panel">
            <div className="mute" style={{ fontSize: 14 }}>켜 두면 드는 토큰(실측)</div>
            <div className="big n">
              {tool.tokens == null ? '측정 안 함' : `+${fmt(tool.tokens)}`}
            </div>
            <div className="mute" style={{ fontSize: 13, margin: 'var(--s2) 0 var(--s6)' }}>
              {tool.tokens == null
                ? `못 잰 이유: ${tool.token_note || '확인 안 됨'}`
                : <>
                    대화를 시작하면 Claude가 이 도구 설명을 먼저 읽느라 늘어나는 양이에요(이 도구 하나만 켜고 첫 응답에서 직접 잼).
                    {tokenRank(tool.tokens) && ` ${tokenRank(tool.tokens)}.`} 빈 대화 크기는 Claude 앱·터미널마다 달라서, 여기엔 이 도구가 더하는 양만 적었어요.
                    {measuredOn(tool.token_note) && ` 잰 때: ${measuredOn(tool.token_note)}.`}
                    {workCostNote(tool) && ` ${workCostNote(tool)}`}
                  </>}
            </div>

            <h2 style={{ fontSize: 16 }}>역할 범위 <Link to="/help" style={{ fontSize: 13, fontWeight: 400 }}>낱말 뜻</Link></h2>
            {tool.scope
              ? parts.map(([k, v]) => (
                  <div key={k} className="sb-row">
                    <span>{k}</span>
                    <div className="sb-track">
                      <div className="sb-fill" style={{ width: `${(v || 0) / pm * 100}%` }} />
                    </div>
                    <span className="n">{v || 0}</span>
                  </div>
                ))
              : <p className="mute">측정하지 않아서 확인 안 됨</p>
            }

            <dl style={{ marginTop: 'var(--s6)' }}>
              <dt>GitHub 주소</dt>
              <dd>
                <a href={githubUrl(tool.repo)} target="_blank" rel="noopener noreferrer">{tool.repo}</a>
                <div className="mute" style={{ fontSize: 12.5 }}>앞부분({owner(tool.repo)})은 만든 사람·팀, 뒷부분({(tool.repo || '').split('/')[1]})은 저장소 이름이에요. 눌러서 설치 방법을 볼 수 있어요.</div>
              </dd>
              <dt>우리가 확인한 버전</dt><dd className="n">{tool.version || '확인 안 됨'}</dd>
              {tool.latest_release && tool.latest_release !== tool.version && <>
                <dt>지금 최신 버전</dt><dd className="n">{tool.latest_release} <span className="mute" style={{ fontSize: 12.5 }}>(우리가 확인한 뒤 새로 나왔어요)</span></dd>
              </>}
              <dt>라이선스</dt><dd>{tool.license || '확인 안 됨'}</dd>
              <dt>GitHub 별</dt><dd className="n">{fmt(tool.stars)} <span className="mute" style={{ fontSize: 12.5 }}>(관심 있는 사람 수)</span></dd>
              <dt>최근 업데이트</dt><dd className="n">{tool.pushed_at ? tool.pushed_at.slice(0, 10) : '—'}</dd>
            </dl>
          </aside>
        </div>
      </div>
    </main>
  )
}
