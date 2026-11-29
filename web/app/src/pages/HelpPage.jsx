import { useState, useEffect } from 'react'
import { getTools } from '../api.js'

export default function HelpPage() {
  const [toolCount, setToolCount] = useState(0)

  useEffect(() => {
    getTools().then(t => setToolCount(t.length))
  }, [])

  return (
    <main>
      <div className="c">
        <h1 tabIndex={-1}>용어 풀이</h1>
        <p className="lead">화면에 나오는 낱말을 한곳에 모았어요.</p>

        <dl className="terms">
          <dt>켜 두면 드는 토큰</dt>
          <dd>도구를 켜면 대화를 시작할 때 Claude가 도구 설명을 먼저 읽어요. 도구 하나만 켜고 첫 응답에서 늘어난 토큰을 쟀어요(실측).</dd>

          <dt>최대 +n토큰</dt>
          <dd>하나씩 잰 값을 더한 계산이에요. 실제로 같이 켜면 이보다 적거나 같아요.</dd>

          <dt><span className="tag ov">겹침</span></dt>
          <dd>비슷한 일을 하는 도구 쌍이에요. 같이 켜면 설명을 둘 다 읽어서 토큰만 늘 수 있어요.</dd>

          <dt><span className="tag si">상황따라</span></dt>
          <dd>하는 일에 따라 둘 다 쓸모 있거나 하나만 쓰일 수 있어요.</dd>

          <dt><span className="tag co">보완</span></dt>
          <dd>서로 다른 일을 해서 같이 쓰면 좋아요.</dd>

          <dt><span className="tag no">확인된 정보 없음</span></dt>
          <dd>아직 판정하지 않은 쌍이에요. 안전하다는 뜻이 아니에요.</dd>

          <dt>직접 시험 / 사람 검토 / AI 추정</dt>
          <dd>직접 시험은 같은 과제를 여러 번 돌려 잰 것, 사람 검토는 팀원이 기능을 읽고 판정한 것, AI 추정은 AI 두 개(보통 Claude·Codex, Codex를 못 쓸 땐 Claude의 다른 모델)가 도구 설명과 기능 목록을 읽고 따로 판정해 맞춰 본 것이에요. AI 한 번 추정은 서버 AI가 혼자 한 번만 판정한 것이라 근거가 더 약해요. 둘 다 아직 사람이 확인하지 않았어요. '새로 넣음 · 사람 검토 전' 표시가 붙은 도구는 최근에 넣어서, 판정과 한국어 소개를 팀원이 나중에 몰아서 확인할 예정이에요.</dd>
        </dl>

        <h2 style={{ marginTop: 'var(--s12)' }}>자주 묻는 질문</h2>

        <details>
          <summary>제 도구가 목록에 없어요</summary>
          <p>지금은 직접 잰 {toolCount}개만 있어요. 목록에 없는 도구는 판정하지 않아요.</p>
        </details>

        <details>
          <summary>추천대로 빼도 되나요?</summary>
          <p>도움말이에요. 빼기 전에 그 도구로만 하던 일이 있는지 확인하세요.</p>
        </details>

        <details>
          <summary>제가 담은 도구는 어디에 저장되나요?</summary>
          <p>이 브라우저 탭 안에만 있어요. 탭을 닫으면 사라지고, 서버로 보내지 않아요.</p>
        </details>
      </div>
    </main>
  )
}
