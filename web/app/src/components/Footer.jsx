// 모든 화면 아래 고지(12/15): 비공식 프로젝트 · 상표 · 판정은 보증 아님 · 라이선스. 저장소 README '알려 두기'와 같은 말
const REPO = 'https://github.com/20233014-KYH/New_Project'

export default function Footer() {
  return (
    <footer className="foot">
      <div className="c">
        <p>툴핏은 Anthropic이나 각 도구 제작자와 관계없는 비공식 학생 프로젝트예요(오픈소스기반기초설계 1조). "Claude"와 "Claude Code"는 Anthropic의 상표예요.</p>
        <p>판정은 도움말이며 보증이 아니에요. 틀린 곳은 <a href={`${REPO}/issues/new/choose`}>GitHub 이슈</a>로 알려 주세요.</p>
        <p>코드 MIT · 데이터와 글 CC BY 4.0 · <a href={REPO}>GitHub 저장소</a></p>
      </div>
    </footer>
  )
}
