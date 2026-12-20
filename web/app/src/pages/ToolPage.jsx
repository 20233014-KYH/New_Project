import { useState, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getTool, getTools, getCategories, fmt, tokenRank, workCostNote } from '../api.js'
import InstallSteps from '../components/InstallSteps.jsx'
import { PairRow, evidenceWord } from '../components/Reason.jsx'
import { owner, githubUrl } from '../components/ToolItem.jsx'
import { josa, joinJosa } from '../josa.js'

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

// 버전 표시(12/19 다시 보기): 'chrome-devtools-mcp-v1.11.0'처럼 패키지 이름이 붙은 태그는 번호만 보여 주고,
// 다른 패키지 태그끼리(ctx7@… vs @upstash/context7-mcp@…)는 비교하지 않는다. 우리 버전이 없으면 '새로 나왔어요'라고 하지 않는다
function splitVer(s) {
  const m = /^(.*?)(v?\d+(?:\.\d+)+(?:-[\w.]+)?)$/.exec(String(s || '').trim())
  return m ? { pkg: m[1].replace(/[-@_]+$/, ''), num: m[2] } : null
}
function newerVer(a, b) {
  const pa = a.replace(/^v/, '').split('-')[0].split('.').map(Number)
  const pb = b.replace(/^v/, '').split('-')[0].split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0)
  }
  return false
}

export default function ToolPage() {
  const { id } = useParams()
  const [tool, setTool] = useState(undefined)   // undefined = 불러오는 중, null = 없는 도구
  const [catName, setCatName] = useState({})
  const [box, setBox] = useState(getBox)
  const [catOf, setCatOf] = useState({})
  const [nameOf, setNameOf] = useState({})

  useEffect(() => {
    setTool(undefined)
    getTool(id).then(t => setTool(t || null), () => setTool(null))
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

  if (tool === undefined) return <main><div className="c"><p className="mute" role="status">불러오는 중…</p></div></main>
  if (!tool) return (
    <main><div className="c">
      <h1 tabIndex={-1}>찾는 도구가 없어요</h1>
      <p className="mute">주소가 틀렸거나 목록에서 빠진 도구예요. <Link to="/box">둘러보기</Link>에서 다시 찾아 주세요.</p>
    </div></main>
  )

  const inBox = box.includes(tool.id)
  const scope = tool.scope || {}
  // 12/20 형원 "역할 범위가 무슨 말인지, 아래 것들도 무슨 말인지 모름" → 이름 아래에 한 줄 뜻(낱말 풀이와 같은 말)
  // 2차 "들어 있어서 어떻게 쓰고 어떻게 이해하면 되는지 모름" → 뜻 + 누가 어떻게 부르는지까지
  const parts = [
    ['스킬', scope.skills, '일하는 방법을 적은 설명서예요. 일에 맞으면 Claude가 알아서 꺼내 써요'],
    ['명령', scope.commands, '입력창에 /를 치면 목록이 나와요. 골라서 직접 불러요'],
    ['에이전트', scope.agents, '일을 나눠 맡는 도우미 AI예요. Claude가 알아서 맡기거나, 이름을 말해 부탁해요'],
    ['MCP 도구', scope.mcp, 'Claude가 브라우저·DB 같은 다른 프로그램을 쓰게 해 줘요. 필요할 때 Claude가 불러요'],
    ['훅', scope.hooks_total, '정해진 순간(예: 파일을 고친 뒤)에 저절로 도는 작은 프로그램이에요. 따로 부르지 않아요'],
  ]
  const pm = Math.max(1, ...parts.map(p => p[1] || 0))
  const ourVer = splitVer(tool.version), latestVer = splitVer(tool.latest_release)
  const showLatest = latestVer && tool.latest_release !== tool.version && (!ourVer || ourVer.pkg === latestVer.pkg)
  const isNewer = ourVer && latestVer && ourVer.pkg === latestVer.pkg && newerVer(latestVer.num, ourVer.num)
  const zeroNote = tool.tokens === 0 && (/-(\d[\d,]*)토큰/.exec(tool.token_note || '') || /(\d[\d,]*)토큰 줄었/.exec(tool.token_note || ''))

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
                  {/* 12/20 3차 형원 "쓰는 사람은 뭘 잘하고 어떨 때 쓰면 좋은지만 알면 충분" → 둘 다 맨 위에 */}
                  {tool.vs_base?.gain && <p className="vs-gain"><b>Claude만 쓸 때보다</b> {tool.vs_base.gain}</p>}
                  {tool.when_ko && <p className="vs-gain"><b>이럴 때 쓰세요</b> {tool.when_ko}</p>}
                  <p className="mute" lang="en" style={{ fontSize: 13, margin: 'var(--s1) 0 0' }}>GitHub 원문: {tool.desc_en}</p>
                  <p className="mute" style={{ fontSize: 13, margin: 0 }}>
                    {tool.summary_draft ? '한국어 소개는 AI가 GitHub 원문을 읽고 쉽게 옮긴 거예요.' : '한국어 소개는 GitHub 원문을 바탕으로 쉬운 말로 다시 쓴 거예요.'}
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
            <b>도구함의 {joinJosa(clashes.map(p => nameOf[p.otherId] || p.otherId), '와')} 겹쳐요.</b> 같이 켜면 비슷한 일을 하는 설명을 둘 다 읽어요.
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
                  <dt style={{ fontWeight: 600 }}>알아 둘 점</dt><dd style={{ margin: 0 }}>{s.cost && s.cost.trim() !== '-' ? s.cost : '따로 없어요'}</dd>
                </dl>
                {s.picks.length > 0 && (
                  <ul style={{ margin: 'var(--s2) 0 0', paddingLeft: '1.2em' }}>
                    {s.picks.map(p => (
                      <li key={p.priority}><b>{p.label}</b>{josa(p.label, '이').slice(p.label.length)} 중요하면 → {p.chosen === tool.name ? <b>{p.chosen}</b> : p.chosen} · {p.reason}</li>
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
            {otherNone > 0 && <p className="mute">{otherPairs.some(p => p.relation !== 'none') ? '나머지 ' : ''}다른 분야 도구 {otherNone}개와는 하는 일이 겹치지 않아요{otherNoneAi > 0 && (otherNoneAi === otherNone ? ' (모두 AI 추정)' : ` (그중 ${otherNoneAi}개는 AI 추정)`)}.</p>}
            <p className="note">
              'AI 추정'은 Claude와 Codex가 따로(새 도구는 Claude가 세 번) 도구 문서를 읽고 모두 같은 답을 낸 판정이에요. 같은 분야 도구끼리는 모두 팀원이 확인하거나 직접 써 봤고, AI 판정만으로 올린 건 분야가 다른 짝뿐이에요. 팀원이 다시 보고 고친 짝이 몇 쌍인지는 낱말 풀이에 적어 두었어요.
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
                ? `재지 않은 이유: ${tool.token_note || '기록 없음'}`
                : <>
                    대화를 시작하면 Claude가 이 도구 설명을 먼저 읽느라 늘어나는 양이에요(이 도구 하나만 켜고 첫 응답에서 직접 잼).
                    {tokenRank(tool.tokens) && ` ${tokenRank(tool.tokens)}.`} 빈 대화 크기는 Claude 앱·터미널마다 달라서, 여기엔 이 도구가 더하는 양만 적었어요.
                    {zeroNote && ' 재 보니 늘지 않아서 0으로 적었어요.'}
                    {measuredOn(tool.token_note) && ` 잰 때: ${measuredOn(tool.token_note)}.`}
                    {workCostNote(tool) && ` ${workCostNote(tool)}`}
                  </>}
            </div>

            {/* 12/20 3차 형원 "쓰는 입장에서 기능 개수까지 알아야 하나" → 무엇을 잘하고 언제 쓰는지는 맨 위에 두고, 개수는 궁금한 사람만 펼쳐 봄 */}
            {tool.scope
              ? <details className="scope-more">
                  <summary>들어 있는 기능 개수 보기</summary>
                  <p className="mute" style={{ fontSize: 13, margin: 'var(--s1) 0 0' }}>이 도구를 켜면 Claude Code에 더해지는 기능의 개수예요(직접 켜서 셈). 쓰는 데 꼭 알아야 하는 건 아니에요. <Link to="/help">낱말 뜻</Link></p>
                  {parts.map(([k, v, d]) => (
                    <div key={k}>
                      <div className="sb-row">
                        <span>{k}</span>
                        <div className="sb-track">
                          <div className="sb-fill" style={{ width: `${(v || 0) / pm * 100}%` }} />
                        </div>
                        <span className="n">{v || 0}</span>
                      </div>
                      <div className="mute" style={{ fontSize: 12.5, marginTop: 2 }}>{d}</div>
                    </div>
                  ))}
                  {tool.scope_note && <p className="mute" style={{ fontSize: 13 }}>{tool.scope_note}</p>}
                </details>
              : <p className="mute">켜 두면 불러오는 것도 재지 않았어요(이유는 위에 적었어요)</p>
            }

            <dl style={{ marginTop: 'var(--s6)' }}>
              <dt>GitHub 주소</dt>
              <dd>
                <a href={githubUrl(tool.repo)} target="_blank" rel="noopener noreferrer">{tool.repo}</a>
                <div className="mute" style={{ fontSize: 12.5 }}>앞부분({owner(tool.repo)})은 만든 사람·팀, 뒷부분({(tool.repo || '').split('/')[1]})은 저장소 이름이에요. 눌러서 설치 방법을 볼 수 있어요.</div>
              </dd>
              {/* 12/19 다시 보기: '우리가 확인한 버전'은 짝 시험 버전(caveman 4.1.0)과 헷갈려서, 토큰을 잰 도구는 무엇을 잰 버전인지 적는다 */}
              <dt>{tool.tokens != null ? '토큰을 잰 버전' : '우리가 확인한 버전'}</dt><dd className="n">{ourVer && (!latestVer || ourVer.pkg === latestVer.pkg) ? ourVer.num : (tool.version || '기록 없음')}</dd>
              {showLatest && <>
                <dt>GitHub 최신 버전</dt><dd className="n">{latestVer.num}{isNewer && <span className="mute" style={{ fontSize: 12.5 }}> (우리가 잰 뒤 새로 나왔어요)</span>}</dd>
              </>}
              <dt>라이선스</dt>
              <dd>
                {tool.license || (tool.license_unknown ? 'GitHub가 종류를 알아보지 못했어요. 저장소의 LICENSE 파일을 확인해 주세요' : '확인 안 됨')}
                {tool.license && <span className="mute" style={{ fontSize: 12.5 }}> (이 도구를 쓰고 고쳐도 되는 조건)</span>}
                {tool.license_note && <div className="mute" style={{ fontSize: 12.5 }}>{tool.license_note}</div>}
              </dd>
              <dt>GitHub 별</dt><dd className="n">{fmt(tool.stars)} <span className="mute" style={{ fontSize: 12.5 }}>(관심 있는 사람 수)</span></dd>
              <dt>최근 업데이트</dt><dd className="n">{tool.pushed_at ? tool.pushed_at.slice(0, 10) : '—'}</dd>
            </dl>
          </aside>
        </div>
      </div>
    </main>
  )
}
