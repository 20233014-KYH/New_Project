// 판정을 사용자에게 보여 주는 말. 데이터(compat.json)는 그대로 두고, 화면에서는
// 누가·언제·몇 번 확인했는지, 어떤 AI가 판정했는지, 파일 경로 같은 내부 기록을 빼고 쉬운 한 줄만 보여 준다(2026-11-30 형원)

// 관계마다 한눈에 보는 한 줄
export const PLAIN = {
  overlap: '같은 일을 해요. 하나만 켜도 돼요.',
  situational: '기능이 일부 겹쳐요. 하는 일에 따라 하나를 고르면 돼요.',
  complement: '같이 쓰면 서로 빈 곳을 채워 줘요.',
  none: '서로 상관없어요. 같이 켜도 괜찮아요.',
  no_info: '아직 판정한 정보가 없어요.',
}

// 근거가 얼마나 단단한지만 짧게(누가·언제는 뺌)
export function evidenceWord(p) {
  const s = p?.review_state || ''
  if (s === 'tested') return '직접 써 보고 확인'
  if (s === 'human_review') return '사람이 확인'
  if (s === 'ai_estimate' || s === 'ai_single') return 'AI 추정'
  return p?.review || ''
}

// 이유 문장에서 내부 기록을 걷어 낸다
export function cleanReason(text) {
  if (!text) return ''
  let t = String(text)
  const parts = t.split(/\s\/\s사람 검토:\s/)   // 'AI 이유 / 사람 검토: …' → 앞의 내용 이유를 쓰고, 비었으면 뒤를 씀
  t = parts[0].replace(/\[[^\]]*\]/g, '').trim() ? parts[0] : (parts[1] || parts[0])
  t = t.replace(/\[[^\]]*\]/g, ' ')                                 // [AI 추정·…], [직접 시험 날짜], [겹침 기준 적용: …]
  t = t.replace(/\s\/\s(Codex|Claude[^:]*):\s.*$/s, '')             // 두 판정이 갈린 경우 첫 이유만
  t = t.replace(/^(Claude[^:]{0,12}|Codex):\s*/, '')
  t = t.replace(/\((출처|근거)[^)]*\)/g, '')                          // (출처: 저장소 README, 날짜 확인)
  t = t.replace(/실측 \d+번으로 확인됨\(([^)]*)\)/g, '직접 써 보니 $1.').replace(/실측 \d+번으로 확인됨/g, '직접 써 보고 확인했어요')
  t = t.replace(/\((실측 안 함|시험은 안 해봄[^)]*|원문 확인[^)]*)\)/g, '')
  t = t.replace(/\d{4}-\d{2}-\d{2}\s*(확인|기준)?/g, '')
  t = t.replace(/\(?(낮은|중간|높은) 확신[^)→.]*\)?/g, '').replace(/\(실측[^)]*\)/g, '').replace(/실측은 안 함/g, '')
  t = t.replace(/처음 읽는 양/g, '켜 두면 드는 토큰')
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([.,)])/g, '$1').replace(/\.{2,}/g, '.').replace(/^[\s→.,:;·-]+|[\s→,:;·-]+$/g, '')
  return t
}

// 판정 이유를 펼쳐 보는 칸. 이유가 없거나 걷어 내고 남는 게 없으면 그리지 않는다
export default function Reason({ p }) {
  const text = cleanReason(p?.reason)
  if (!text) return null
  return (
    <details className="why">
      <summary>이유 보기</summary>
      <p>{text}</p>
    </details>
  )
}
