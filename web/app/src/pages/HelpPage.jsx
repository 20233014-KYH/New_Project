import { useState, useEffect } from 'react'
import { getTools, fmt, evidenceTotals, aiNoneFixedCount } from '../api.js'

export default function HelpPage() {
  const [toolCount, setToolCount] = useState(0)
  const ev = evidenceTotals()

  useEffect(() => {
    getTools().then(t => setToolCount(t.length))
  }, [])

  return (
    <main>
      <div className="c">
        <h1 tabIndex={-1}>용어 풀이</h1>
        <p className="lead">화면에 나오는 낱말을 한곳에 모았어요.</p>

        <dl className="terms">
          <dt>토큰</dt>
          <dd>Claude가 글을 읽고 쓰는 단위예요. 많이 읽고 쓸수록 토큰을 많이 쓰고, 요금제의 사용 한도도 빨리 줄어요.</dd>

          <dt>컨텍스트</dt>
          <dd>Claude가 한 대화에서 한꺼번에 볼 수 있는 내용 전체예요. 지금까지 나눈 말, 읽은 파일, 켜 둔 도구의 설명이 다 들어가요. 크기에 한도가 있어서 대화가 길어지면 앞 내용을 줄이거나 잊어요.</dd>

          <dt>플러그인</dt>
          <dd>스킬·명령·에이전트·MCP·훅을 한 꾸러미로 묶어 한 번에 깔고 끌 수 있게 만든 것이에요. Claude Code 입력창에서 /plugin으로 깔아요. 툴핏 도구 중에는 플러그인도 있고, 스킬 폴더나 MCP 설정만 넣는 도구도 있어요.</dd>

          <dt>스킬</dt>
          <dd>어떤 일을 하는 방법을 적어 둔 설명서 묶음이에요. 평소에는 이름과 짧은 설명만 읽고, 그 일이 필요할 때 Claude가 꺼내 읽어요.</dd>

          <dt>명령</dt>
          <dd>/로 시작하는 단축 명령이에요(예: /review). 입력하면 미리 적어 둔 지시대로 일해요.</dd>

          <dt>에이전트</dt>
          <dd>Claude가 일을 나눠 맡기는 도우미예요. 따로 일한 뒤 결과만 돌려줘요.</dd>

          <dt>MCP 도구</dt>
          <dd>MCP는 Claude를 바깥 프로그램(브라우저, DB, Figma 등)에 연결하는 방식이에요. MCP 도구는 그렇게 연결해서 Claude가 부를 수 있게 된 기능 하나하나예요.</dd>

          <dt>PR</dt>
          <dd>GitHub에서 코드를 바꾸자고 올리는 요청(Pull Request)이에요. 바뀐 부분을 다른 사람이나 도구가 검사한 뒤 합쳐요.</dd>

          <dt>훅</dt>
          <dd>정해진 순간(대화 시작, 명령 실행 전·후, 파일을 고친 뒤 등)이 오면 저절로 도는 작은 프로그램이에요. Claude가 고르지 않아도 그 순간마다 실행되고, 조건이 붙어 있으면 그 경우에만 돌아요.</dd>

          <dt>켜 두면 드는 토큰</dt>
          <dd>
            도구를 켜면 대화를 시작할 때 Claude가 도구 설명을 먼저 읽어요. 도구 하나만 켜고 첫 응답에서 늘어난 토큰을 쟀어요(실측).
            메시지마다 그만큼씩 더 쌓이는 건 아니고, 대화 내내 그 설명이 자리를 차지해요.
            늘어나는 양은 Claude 앱에서 쓰든 터미널에서 쓰든 같아요. 많은 편인지는 우리가 잰 도구들 사이에서 몇 번째인지로 적어요.
            이 값은 켜 두기만 했을 때의 양이에요. 훅이 돌거나 MCP 도구를 부르면 일하는 동안 그 결과를 읽느라 토큰이 더 들 수 있고, 그 양은 여기에 들어 있지 않아요.
          </dd>

          <dt>최대 +n토큰</dt>
          <dd>하나씩 잰 값을 더한 계산이에요. 실제로 같이 켜면 이보다 적거나 같아요.</dd>

          <dt><span className="tag ov">겹쳐요</span></dt>
          <dd>비슷한 일을 하는 도구 쌍이에요. 같이 켜면 설명을 둘 다 읽어서 토큰만 늘어요. 어떤 일엔 무엇을 켜면 되는지 같이 적었어요.</dd>

          <dt><span className="tag si">일부 겹쳐요</span></dt>
          <dd>기능이 일부 겹쳐요. 하는 일에 따라 하나를 골라 켜거나 둘 다 써요. 도구마다 고르는 법을 같이 적었어요.</dd>

          <dt>겹침 기준</dt>
          <dd>같은 일을 하는 두 도구라도 가벼운 쪽이 처음 읽는 양이 1,642토큰(빈 대화가 처음 읽는 양의 5%)보다 적으면, 같이 켜도 손해가 작아서 '겹쳐요' 대신 '일부 겹쳐요'로 봐요.</dd>

          <dt><span className="tag co">같이 쓰면 좋아요</span></dt>
          <dd>서로 다른 일을 해서 같이 쓰면 좋아요.</dd>

          <dt><span className="tag no">안 겹쳐요</span></dt>
          <dd>하는 일이 겹치지 않는 쌍이에요. 같이 켜서 시험한 건 아니라서, 문제가 없다거나 안전하다는 뜻은 아니에요.</dd>

          <dt><span className="tag no">확인된 정보 없음</span></dt>
          <dd>아직 판정하지 않은 쌍이에요. 안전하다는 뜻이 아니에요.</dd>

          <dt>직접 시험 / 사람 검토 / AI 추정</dt>
          <dd>직접 시험은 같은 과제를 여러 번 돌려 잰 것, 사람 검토는 AI가 만든 판정을 팀원이 도구 문서와 대조해 확인한 것(화면에는 따로 표시하지 않아요), AI 추정은 AI가 도구 설명과 기능 목록을 읽고 판정한 것이에요. Claude와 Codex(OpenAI의 AI)가 따로 판정하거나 Claude가 세 번 판정해서 같은 답이 나온 것만 올렸어요. 같은 분야 도구끼리는 모두 팀원이 확인하거나 직접 써 봤고, AI 판정만으로 올린 건 분야가 다른 짝뿐이에요. 11/22에 팀원이 몰아서 다시 본 158쌍에서는 AI가 겹치는 짝을 '안 겹쳐요'라고 한 적이 없었어요. 하지만 그 뒤 새로 들어온 도구의 짝에서는 AI가 '안 겹쳐요'라고 했는데 팀원이 '일부 겹쳐요'로 고친 짝이 {aiNoneFixedCount()}쌍 있었어요. 그래서 AI 추정으로 '안 겹쳐요'인 짝은 덜 단단한 판정이에요. AI 한 번 추정은 한 번만 판정한 것이라 근거가 더 약해요. AI 추정과 AI 한 번 추정은 아직 사람이 확인하지 않은 판정이에요. '새로 넣음 · 사람 검토 전' 표시가 붙은 도구는 최근에 넣어서, 판정과 한국어 소개를 팀원이 나중에 몰아서 확인할 예정이에요.
            <br /><span className="n">지금 판정 {fmt(ev.total)}쌍 가운데 직접 시험 {fmt(ev.tested)} · 사람 검토 {fmt(ev.human_review)} · AI 추정 {fmt(ev.ai_estimate)}쌍이에요.</span></dd>
        </dl>

        <h2 style={{ marginTop: 'var(--s12)' }}>자주 묻는 질문</h2>

        <details>
          <summary>제 도구가 목록에 없어요</summary>
          <p>지금은 저희가 조사한 {toolCount}개만 있어요. 목록에 없는 도구는 판정하지 않아요.</p>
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
