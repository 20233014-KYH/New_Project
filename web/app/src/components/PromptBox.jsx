// 추천받기 글 입력 칸(12/13 형원 "직접 내가 클로드 사용하는 것처럼 텍스트 입력"). 홈과 추천받기 화면이 같이 쓴다.
// Enter = 보내기, Shift+Enter = 줄 바꿈. 한글을 조합하는 중의 Enter는 보내지 않는다(마지막 글자가 두 번 들어가는 문제)
export const PROMPT_MAX = 300
export const PROMPT_EXAMPLE = '예: 이틀짜리 해커톤에서 쇼핑몰 화면을 만들어요. 토큰이 자꾸 바닥나요'

export default function PromptBox({ id, value, onChange, onSubmit, busy = false, max = PROMPT_MAX, label = '하려는 일', aiNote = true }) {
  const can = value.trim().length > 0 && !busy
  function send(e) {
    e.preventDefault()
    if (can) onSubmit(value.trim())
  }
  function key(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
  }
  return (
    <>
    <form className="prompt" onSubmit={send}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <textarea
        id={id} rows={2} maxLength={max} value={value}
        placeholder={PROMPT_EXAMPLE}
        onChange={e => onChange(e.target.value)} onKeyDown={key} disabled={busy}
      />
      <div className="prompt-bar">
        <span className="mute">{busy ? '읽는 중…' : 'Enter로 보내기 · Shift+Enter 줄 바꿈'}</span>
        <span className="mute n">{value.length}/{max}</span>
        <button type="submit" className="prompt-send" disabled={!can} aria-label="이 글로 추천받기">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
    </form>
    {/* 12/15 고지: 글이 AI로 갈 수 있으니 개인 정보는 적지 않게(키가 없을 땐 화면 안 낱말로만 읽음) */}
    {/* 12/18: AI가 꺼져 있으면(키 없음) 글은 화면 안 낱말로만 읽으니 이 안내를 숨긴다('낱말로 골라요'와 같이 나와 헷갈렸음) */}
    {aiNote && <p className="prompt-note mute">적은 글은 AI(Anthropic의 Claude)가 읽을 수 있어요. 이름·연락처 같은 개인 정보는 적지 마세요.</p>}
    </>
  )
}
