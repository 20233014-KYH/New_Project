// 판정을 사용자에게 보여 주는 말. 데이터(compat.json)는 그대로 두고, 화면에서는
// 누가·언제·몇 번 확인했는지, 어떤 AI가 판정했는지, 파일 경로 같은 내부 기록을 빼고 쉬운 한 줄만 보여 준다(2026-11-30 형원)
import easyRaw from '../data/reasons_easy.json'
import { weightLine } from '../api.js'

// 관계마다 한눈에 보는 한 줄. 도구함(BoxPage)·용어 풀이(HelpPage)·플러그인(check.mjs)과 같은 말(12/13 김용현 #62 리뷰 3번, 12/15 AI 사용자 검수)
export const PLAIN = {
  overlap: '비슷한 일을 해요. 같이 켜면 토큰만 늘어서, 하는 일에 맞는 하나를 골라 켜면 돼요.',
  situational: '기능이 일부 겹쳐요. 하는 일에 따라 둘 다 쓰거나 하나만 써요.',
  complement: '같이 쓰면 서로 빈 곳을 채워 줘요.',
  none: '하는 일이 겹치지 않아요.',
  no_info: '아직 판정한 정보가 없어요.',
}

// 근거 표시는 사용자에게 뜻이 있는 두 경우만: 직접 써 봤거나(가장 단단함), AI 추정이라 덜 단단할 때.
// 사람이 확인한 판정은 보통 상태라 따로 적지 않는다(누가 확인했는지는 사용자에게 쓸모없음, 11/30 형원)
const RS_FROM_LABEL = { '직접 시험': 'tested', '사람 검토': 'human_review', 'AI 추정': 'ai_estimate', 'AI 한 번 추정': 'ai_single' }
export function evidenceWord(p) {
  const s = p?.review_state || RS_FROM_LABEL[p?.review] || ''
  if (s === 'tested') return '직접 시험'   // 근거 세는 줄·낱말 풀이와 같은 말(12/19 다시 보기: 전엔 '직접 써 봄'과 섞임)
  if (s === 'ai_estimate' || s === 'ai_single') return 'AI 추정'
  return ''
}

const pairKey = p => [p.a, p.b].sort().join('|')

// 같이 켜면 알아 둘 판정(겹침·상황따라·보완)의 쉬운 한 줄(data/reasons_easy.json, 판정 메모를 바탕으로 다시 쓰고 원문과 대조).
// 없으면(새로 들어온 도구 등) 빈 문자열 → 관계마다 정해 둔 말 + '이유 보기'
export function easyReason(p) {
  if (!p || p.state === 'no_info' || p.relation === 'none') return ''
  return easyRaw.reasons?.[pairKey(p)] || ''
}

// 겹쳐요·일부 겹쳐요 쌍의 '어떤 일엔 무엇을 켜면 되는지' 한 줄(data/reasons_easy.json picks, 12/8 상황따라, 12/19 겹쳐요 7쌍).
// 윗줄(겹치는 이유)만으로 고르는 법을 알 수 없는 쌍에만 있다. 다른 판정이면 그리지 않는다
export function easyPick(p) {
  if (!p || p.state === 'no_info' || !['situational', 'overlap'].includes(p.relation)) return ''
  return easyRaw.picks?.[pairKey(p)] || ''
}

// 한 줄 설명: 쉬운 한 줄 → 없으면 관계마다 정해 둔 말
export function pairLine(p) {
  if (p?.state === 'no_info') return PLAIN.no_info
  return easyReason(p) || PLAIN[p?.relation] || ''
}

// 이유 문장에서 내부 기록을 걷어 낸다(쉬운 한 줄이 없는 판정에만 쓴다)
export function cleanReason(text) {
  if (!text) return ''
  let t = String(text)
  const parts = t.split(/\s\/\s사람 검토:\s/)   // 'AI 이유 / 사람 검토: …' → 사람 검토가 있으면 그게 최종이라 그쪽을 쓴다
  t = parts.length > 1 && parts[1].replace(/\[[^\]]*\]/g, '').trim() ? parts[1] : parts[0]
  t = t.replace(/\[[^\]]*\]/g, ' ')                                 // [AI 추정·…], [직접 시험 날짜], [겹침 기준 적용: …]
  t = t.replace(/\s\/\s(Codex|Claude[^:]*):\s.*$/s, '')             // 두 판정이 갈린 경우 첫 이유만
  t = t.replace(/^(Claude[^:]{0,12}|Codex):\s*/, '')
  t = t.replace(/\((출처|근거)[^)]*\)/g, '').replace(/\((features\.json|README[^)]*|CLAUDE\.md)\)/g, '')
  t = t.replace(/실측 \d+번으로 확인됨\(([^)]*)\)/g, '직접 써 보니 $1.').replace(/실측 \d+번으로 확인됨/g, '직접 써 보고 확인했어요')
  t = t.replace(/\((실측 안 함|시험은 안 해봄[^)]*|원문 확인[^)]*)\)/g, '')
  t = t.replace(/\d{4}-\d{2}-\d{2}\s*(확인|기준)?/g, '')
  t = t.replace(/\(?(낮은|중간|높은) 확신[^)→.]*\)?/g, '').replace(/\(실측[^)]*\)/g, '').replace(/실측은 안 함/g, '')
  t = t.replace(/처음 읽는 양/g, '켜 두면 드는 토큰')
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([.,)])/g, '$1').replace(/\.{2,}/g, '.').replace(/^[\s→.,:;·-]+|[\s→,:;·-]+$/g, '')
  return t
}

// 쉬운 한 줄이 없는 판정만 '이유 보기'로 메모를 펼쳐 볼 수 있게 한다. 관계 없음은 그리지 않는다
export default function Reason({ p }) {
  if (!p || p.relation === 'none' || p.state === 'no_info' || easyReason(p)) return null
  const text = cleanReason(p?.reason)
  if (!text) return null
  return (
    <details className="why">
      <summary>이유 보기</summary>
      <p>{text}</p>
    </details>
  )
}

// 판정 한 줄(도구함·도구 상세 공통): 이름 · 쉬운 한 줄 · 근거(직접 시험/AI 추정) · 관계 태그
const TAG = { overlap: 'ov', situational: 'si', complement: 'co', none: 'no', no_info: 'no' }
export const KO_LABEL = { overlap: '겹쳐요', situational: '일부 겹쳐요', complement: '같이 쓰면 좋아요', none: '안 겹쳐요', no_info: '확인된 정보 없음' }
export function PairRow({ p, title, extra }) {
  const rel = p.state === 'no_info' ? 'no_info' : p.relation
  const ev = evidenceWord(p)
  // 겹쳐요·일부 겹쳐요는 하나를 골라 켜는 판정이라, 고르는 법과 켜 두는 토큰을 아랫줄에 따로 보여 준다(12/8 형원: 한 줄에 몰면 길고 어려움, 12/19 겹쳐요에도)
  const pick = easyPick(p)
  const weight = rel === 'situational' || rel === 'overlap' ? weightLine(p.a, p.b) : ''
  return (
    <div className="pair">
      <div>
        {title}
        <small>{extra ? `${extra} · ` : ''}{pairLine(p)}{ev ? <span className="ev"> · {ev}</span> : null}</small>
        {pick && <small className="pick">{pick}</small>}
        {weight && <small className="weight">{weight}</small>}
        <Reason p={p} />
      </div>
      <span className={`tag ${TAG[rel] || 'no'}`}>{KO_LABEL[rel] || p.label}</span>
    </div>
  )
}
