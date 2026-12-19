import { useState } from 'react'
import { installOf } from '../api.js'

// 설치하는 법 3단계(12/8 검수: 입문자가 추천을 받아도 "어떻게 까는지" 몰라서 멈춤).
// 명령은 각 도구 GitHub README에서 글자 그대로 옮겼다(data/install_ko.json). 정리해 둔 게 없는 도구는 README 안내 한 줄만
const WHERE = { claude: 'Claude Code 입력창', terminal: '터미널(PowerShell 등)' }
const shortDate = d => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')

function Cmd({ c, prevWhere }) {
  const [copied, setCopied] = useState(false)
  if (!c?.cmd) return null
  function copy() {
    navigator.clipboard?.writeText(c.cmd).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {})
  }
  return (
    <>
      {c.where && c.where !== prevWhere && <div className="cmd-where">{WHERE[c.where]}에 입력</div>}
      <div className="cmd">
        <code>{c.cmd}</code>
        <button type="button" className="linkbtn" onClick={copy} aria-label={`${c.cmd} 복사`}>{copied ? '복사됨' : '복사'}</button>
      </div>
    </>
  )
}

export default function InstallSteps({ id, name, repo, folded = true }) {
  const ins = installOf(id)
  const readme = repo ? `https://github.com/${repo}` : ''
  if (!ins) {
    return (
      <p className="mute" style={{ fontSize: 14 }}>
        설치 방법은 <a href={readme} target="_blank" rel="noopener noreferrer">GitHub의 {name} 페이지</a> 첫 화면 설명(README)을 따라 주세요.
      </p>
    )
  }
  const steps = (
    <>
      <ol className="install">
        <li>
          <b>깔기</b>
          {ins.needs && <div className="mute">먼저 있어야 해요: {ins.needs}</div>}
          {ins.install.map((c, i) => <Cmd key={i} c={c} prevWhere={ins.install[i - 1]?.where} />)}
          {ins.note && <div className="mute">{ins.note}</div>}
        </li>
        <li>
          <b>켜졌는지 보기</b>
          <Cmd c={ins.check} />
          {ins.check.text && <div>{ins.check.text}</div>}
        </li>
        <li>
          <b>끄기</b>
          <Cmd c={ins.off} />
          {ins.off.text && <div>{ins.off.text}</div>}
        </li>
      </ol>
      <p className="mute" style={{ fontSize: 13, margin: 'var(--s2) 0 0' }}>
        명령은 <a href={ins.source} target="_blank" rel="noopener noreferrer">{name}의 GitHub 설치 안내</a>에서 글자 그대로 옮겼어요({shortDate(ins.checked_at)} 확인). 이 화면의 명령을 그대로 따라 해 보는 확인은 따로 하지 않았어요.
        {ins.docs && <> README에 없는 {ins.off_source ? '켜졌는지 보기' : '켜졌는지 보기·끄기'}는 <a href={ins.docs} target="_blank" rel="noopener noreferrer">Claude Code 공식 안내</a>를 따랐어요.</>}
        {ins.off_source && <> 끄기는 <a href={ins.off_source.url} target="_blank" rel="noopener noreferrer">{ins.off_source.name}</a>를 따랐어요.</>}
      </p>
    </>
  )
  return folded
    ? <details className="install-box"><summary>설치하는 법</summary>{steps}</details>
    : <div className="install-box"><h2 style={{ fontSize: 16, margin: '0 0 var(--s2)' }}>설치하는 법</h2>{steps}</div>
}
