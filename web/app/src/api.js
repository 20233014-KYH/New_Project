// 로컬 모드: VITE_API_BASE 없으면 src/data/ 파일에서 읽고 와이어프레임 logic.js 규칙으로 계산
// 필드 매핑: entries.always_on_tokens_est → tokens, entries.auto.stars/pushed_at/license → stars/pushed_at/license
// 조건 값: big_logs(api-draft) = logs(wireframe), unknown = ""(잘 모르겠어요), env.shell = shell

import entriesRaw from './data/entries.json'
import compatRaw from './data/compat.json'
import testedRaw from './data/tested.json'
import descRaw from './data/desc_en.json'
import cardsRaw from './data/cards_ko.json'
import traitsRaw from './data/tool_traits.json'
import vsBaseRaw from './data/vs_base.json'
import installRaw from './data/install_ko.json'
import situationCsv from './data/situation_rules.csv?raw'
import priorityCsv from './data/situation_priority.csv?raw'
import goalsCsv from './data/situation_goals.csv?raw'
import { CATEGORIES, hiddenRule, splitCsv, parseRules, mainRulesOf, situationOptions } from './rules.js'
import { josa } from './josa.js'

// 서버 모드: VITE_API_BASE=http://localhost:8080/api (server/app, Spring). 같은 데이터·같은 규칙이라 결과 모양이 같다.
const BASE = import.meta.env.VITE_API_BASE || ''

// 라이선스(12/19 허준서 검수): GitHub가 종류를 못 알아보면 'NOASSERTION'·'Other'를 주는데 그 값을 그대로 보여 주지 않는다.
// 우리가 저장소의 LICENSE 파일을 직접 읽고 적은 값(entries.json license_checked)이 있으면 그걸 먼저 쓴다
const UNKNOWN_LICENSE = new Set(['NOASSERTION', 'Other', 'NONE'])
// 고쳐서 나눠 줄 때 조건이 붙는 라이선스는 한 줄 풀이를 붙인다(12/19 다시 보기: CC BY-SA·MPL이 풀이 없이 이름만 나옴)
const LICENSE_NOTE = {
  'MPL-2.0': '깔아서 쓰는 데는 상관없지만, 이 도구의 파일을 고쳐서 배포하면 고친 파일은 공개해야 해요.',
  'CC-BY-SA-4.0': '깔아서 쓰는 데는 상관없지만, 고쳐서 다시 나눠 주면 만든 사람을 밝히고 같은 라이선스로 공개해야 해요.',
}

// entries.json → 와이어프레임 tools 형식으로 변환
function normalizeEntry(e) {
  return {
    id: e.id,
    name: e.name,
    repo: e.repo,
    category: e.category,
    desc_en: e.desc_en || descRaw.desc?.[e.id] || '',
    summary_ko: cardsRaw.cards?.[e.id]?.summary_ko || null,
    when_ko: cardsRaw.cards?.[e.id]?.when_ko || null,
    version: e.version || null,
    license: e.license_checked?.id || (UNKNOWN_LICENSE.has(e.auto?.license) ? null : e.auto?.license) || null,
    license_note: e.license_checked?.note || LICENSE_NOTE[e.auto?.license] || null,
    license_unknown: !e.license_checked && UNKNOWN_LICENSE.has(e.auto?.license),
    stars: e.auto?.stars || null,
    pushed_at: e.auto?.pushed_at ? e.auto.pushed_at.slice(0, 10) : null,
    tokens: e.always_on_tokens_est ?? null,
    scope: e.scope || null,
    scope_note: e.scope_note || null,
    token_note: e.token_note || null,
    checked_at: e.checked_at || null,
    latest_release: e.auto?.latest_release || null,
    refreshed_at: e.auto?.refreshed_at || null,
    // 새 도구(data/update/new_tool.py): 넣은 날, 사람 검토 전인지, 한국어 소개가 AI 초안인지
    summary_draft: !!cardsRaw.cards?.[e.id]?.draft,
    added_at: e.added_at || null,
    review_pending: !!e.review_pending,
  }
}

// compat.json pairs → 와이어프레임 pairs 형식으로 변환
// 검수 상태(review_state)와 근거 종류(evidence[].type)는 다른 값이라 섞지 않는다
function normalizePair(p) {
  return {
    a: p.a,
    b: p.b,
    relation: p.relation,
    review_state: p.review_state || 'ai_estimate',
    reason: p.reason_ko || null,
    sources: [...new Set((p.evidence || []).map(e => e.source).filter(Boolean))],
    judged_at: p.judged_at || null,
    same_role: !!p.same_role,
  }
}

let _tools = null
let _pairs = null
let _tested = null

function getLocalData() {
  if (!_tools) {
    _tools = (entriesRaw.entries || []).map(normalizeEntry)
    _pairs = (compatRaw.pairs || []).map(normalizePair)
    _tested = testedRaw
  }
  return { tools: _tools, pairs: _pairs, tested: _tested }
}

// --- 로컬 판정·추천 로직 (logic.js 포팅) ---

// 12/19 형원 '겹침·상황따라가 읽는 사람에게 애매함' → 하는 일 기준의 쉬운 말로(데이터 값 overlap·situational 등은 그대로)
const KO = { overlap: '겹쳐요', situational: '일부 겹쳐요', complement: '같이 쓰면 좋아요', none: '안 겹쳐요' }
// ai_single = 서버 AI가 한 번만 판정(두 AI 교차 전). 로컬 파일 판정에는 없고 서버 DB에만 생긴다
const RS = { tested: '직접 시험', human_review: '사람 검토', ai_estimate: 'AI 추정', ai_single: 'AI 한 번 추정' }

function pairKey(a, b) { return [a, b].sort().join('|') }

// 겹침 기준(compat.json criteria): 빈 세션이 처음 읽는 양의 5%
const OVERLAP_MIN = compatRaw.criteria?.overlap_min_tokens ?? 0
const comma = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

// 도구함 안에서 서로 모두 '같은 일'(same_role)인 3개 이상 묶음(최대 클리크). 큰 묶음 먼저, 같으면 도구함 순서
function roleGroups(ids, pairMap) {
  const adj = id => ids.filter(o => o !== id && pairMap[pairKey(id, o)]?.same_role)
  const out = []
  const bk = (R, P, X) => {
    if (!P.length && !X.length) {
      if (R.length >= 3) out.push(ids.filter(i => R.includes(i)))
      return
    }
    for (const v of [...P]) {
      const n = adj(v)
      bk([...R, v], P.filter(x => n.includes(x)), X.filter(x => n.includes(x)))
      P = P.filter(x => x !== v)
      X = [...X, v]
    }
  }
  bk([], [...ids], [])
  const lex = (a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]
    return a.length - b.length
  }
  return out.sort((a, b) => b.length - a.length || lex(a.map(x => ids.indexOf(x)), b.map(x => ids.indexOf(x))))
}

function buildIndex(tools, pairs) {
  const byId = Object.fromEntries(tools.map(t => [t.id, t]))
  const pairMap = Object.fromEntries(pairs.map(p => [pairKey(p.a, p.b), p]))
  const testedMap = Object.fromEntries((getLocalData().tested || []).map(t => [t.tool, t]))
  return { byId, pairMap, testedMap }
}

function judgeLocal(ids, byId, pairMap) {
  const out = []
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const p = pairMap[pairKey(ids[i], ids[j])]
      out.push(p
        ? { a: p.a, b: p.b, state: 'saved', relation: p.relation, label: KO[p.relation], review: RS[p.review_state],
            reason: p.reason, sources: p.sources, judged_at: p.judged_at }
        : { a: ids[i], b: ids[j], state: 'no_info', label: '확인된 정보 없음',
            review: byId[ids[i]]?.category === byId[ids[j]]?.category ? '판정 없음' : '다른 분야' })
    }
  }
  return out
}

function recommendLocal(ids, answers, byId, pairMap, testedMap) {
  const js = judgeLocal(ids, byId, pairMap)
  const remove = []
  js.filter(p => p.relation === 'overlap').forEach(p => {
    const a = byId[p.a], b = byId[p.b]
    if (!a || !b || a.tokens == null || b.tokens == null) return   // 안 잰 도구는 빼기 계산에 넣지 않음(0으로 세면 '남길 도구'로 뽑힘)
    const big = (a.tokens || 0) >= (b.tokens || 0) ? a : b
    const keep = big === a ? b : a
    if (!remove.find(r => r.tool === big.id))
      remove.push({ tool: big.id, keep: keep.id, save: big.tokens || 0, review: p.review,
        reason: p.reason, sources: p.sources, judged_at: p.judged_at, group: null })
  })
  // 같은 일 묶음(3개 이상): 가장 큰 것을 남겨도 아끼는 양(합 - 최댓값)이 기준 이상이면 하나만 남긴다.
  // 남길 도구 = 아직 안 뺀 것 중 처음 읽는 양이 가장 작은 것(같으면 도구함 앞쪽) — 빼기 규칙과 같은 임시 규칙
  const tok = id => byId[id]?.tokens || 0
  // 안 잰 도구(tokens 없음)는 묶음에서 뺀다: 0으로 세면 가장 작아서 '남길 도구'로 뽑히고 아끼는 양도 틀어진다
  roleGroups(ids.filter(id => byId[id]?.tokens != null), pairMap).forEach(g => {
    const saving = g.reduce((s, id) => s + tok(id), 0) - Math.max(...g.map(tok))
    if (saving < OVERLAP_MIN) return
    const free = g.filter(id => !remove.find(r => r.tool === id))
    if (free.length < 2) return
    const keep = free.reduce((k, id) => (tok(id) < tok(k) ? id : k))
    const names = g.map(id => byId[id]?.name || id).join(', ')
    free.filter(id => id !== keep).forEach(id => {
      const p = pairMap[pairKey(id, keep)]
      remove.push({ tool: id, keep, save: tok(id), review: RS[p.review_state],
        reason: `같은 일을 하는 도구 ${g.length}개(${names})를 함께 켰어요. 가장 큰 것을 남겨도 ${comma(saving)}토큰을 아껴서(기준 ${comma(OVERLAP_MIN)}토큰) 하나만 남기기를 권해요.`,
        sources: p.sources, judged_at: p.judged_at, group: g })
    })
  })
  const add = []
  Object.values(testedMap).forEach(t => {
    if (ids.includes(t.tool)) return
    const checks = ids.map(id => ({ id, p: pairMap[pairKey(id, t.tool)] }))
    const unknown = checks.filter(c => !c.p).map(c => c.id)
    const blocked = checks.find(c => c.p && c.p.relation === 'overlap')
    const warnings = []
    if (t.caution_work && answers.work === t.caution_work) warnings.push(t.caution)
    if (t.caution_shell && answers.shell === t.caution_shell) warnings.push(t.caution)
    const notFit = t.caution_shell && answers.shell === t.caution_shell
    // 시험에서 차이가 거의 없던 도구(rtk)는 '더해 보세요'라고 하지 않는다(처음이에요와 같은 기준, 12/19 다시 보기)
    const little = /거의 없/.test(t.effect || '')
    add.push({
      tool: t.tool, effect: t.effect, caution: t.caution, warnings, unknown,
      blocked: blocked ? blocked.id : null,
      verdict: blocked ? '겹침이 있어 추천하지 않아요' : notFit ? '지금 환경에서는 효과가 없어요' : little ? '시험에서 차이가 거의 없었어요' : '조건을 확인하고 더해 보세요',
      date: t.date,
    })
  })
  return { pairs: js, remove, add, unknownCount: js.filter(p => p.state === 'no_info').length,
    situation: situationCard(answers?.situation, answers?.priority, ids, byId, pairMap),
    goal: goalPlan(answers || {}, ids, byId, pairMap, testedMap) }
}

// 서버 모드에서 서버가 꺼져 있거나 오류면 화면 위에 안내 띠를 띄운다(components/ServerBanner.jsx가 이 이벤트를 받음)
async function apiFetch(url, opts) {
  try {
    const res = await fetch(url, opts)
    if (!res.ok && res.status >= 500) throw new Error(`서버 오류 ${res.status}`)
    window.dispatchEvent(new CustomEvent('inv-server', { detail: { ok: true } }))
    return res
  } catch (e) {
    window.dispatchEvent(new CustomEvent('inv-server', { detail: { ok: false, url } }))
    throw e
  }
}

// --- API 함수 6개 (api-draft.md 2장) ---

// 1. 카테고리 목록
export async function getCategories() {
  if (BASE) {
    const res = await apiFetch(`${BASE}/categories`)
    return res.json()
  }
  // 로컬: data.js와 같은 카테고리 목록(rules.js)
  return CATEGORIES
}

// 2. 도구 목록 (카테고리 필터, 검색어)
export async function getTools({ categoryId, q } = {}) {
  if (BASE) {
    const params = new URLSearchParams()
    if (categoryId) params.set('category', categoryId)
    if (q) params.set('q', q)
    const res = await apiFetch(`${BASE}/tools?${params}`)
    return res.json()
  }
  const { tools } = getLocalData()
  let list = tools
  if (categoryId) list = list.filter(t => t.category === Number(categoryId))
  if (q) {
    // 한국어로도 찾게(11/30 형원 "검색이 영어로만 되면 필요 없음"): 이름·id·저장소·영어 설명에 더해 한국어 소개·'이럴 때'·분야 이름까지 보고,
    // 띄어 쓴 낱말은 모두 들어 있어야 맞음으로 친다(예: "토큰 아끼기")
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const cat = Object.fromEntries((await getCategories()).map(c => [c.id, `${c.name} ${c.desc}`]))
    list = list.filter(t => {
      const hay = [t.id, t.name, t.repo, t.desc_en, t.summary_ko, t.when_ko, cat[t.category]].join(' ').toLowerCase()
      return words.every(w => hay.includes(w))
    })
  }
  return list
}

// 3. 도구 상세
export async function getTool(id) {
  // 12/19 형원: 도구마다 'Claude만 쓸 때보다' 한 줄과, 시험 줄이 없는 도구의 문서 비교(data/vs_base.json, 서버 모드도 화면 문구라 여기서 붙임)
  const vsBase = vsBaseRaw.tools?.[id] || null
  if (BASE) {
    const res = await apiFetch(`${BASE}/tools/${id}`)
    if (!res.ok) return null   // 없는 도구(404)면 '찾는 도구가 없어요'(12/19 다시 보기: 전엔 '불러오는 중…'에서 멈춤)
    const t = await res.json()
    const local = entriesRaw.entries.find(e => e.id === id)
    return t ? { ...t, vs_base: vsBase, scope_note: t.scope_note || local?.scope_note || null } : t
  }
  const { tools, pairs } = getLocalData()
  const tool = tools.find(t => t.id === id)
  if (!tool) return null
  const relatedPairs = pairs.filter(p => p.a === id || p.b === id).map(p => ({
    ...p,
    otherId: p.a === id ? p.b : p.a,
    label: KO[p.relation],
    review: RS[p.review_state],
  }))
  return { ...tool, pairs: relatedPairs, situations: toolSituations(id, tools), traits: traitsRaw.traits?.[id] || null, vs_base: vsBase }
}

// 4. 도구함 쌍 판정 (저장된 판정만, no_info 포함)
// 카탈로그에서 빠진(보관된) 도구가 예전 도구함에 남아 있으면 판정·추천에서 뺀다(서버는 없는 도구를 거절함)
async function knownIds(ids) {
  const have = new Set((await getTools()).map(t => t.id))
  return ids.filter(id => have.has(id))
}

export async function judgeBox(ids) {
  ids = await knownIds(ids)
  if (BASE) {
    const res = await apiFetch(`${BASE}/judge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
    return res.json()
  }
  const { tools, pairs } = getLocalData()
  const { byId, pairMap } = buildIndex(tools, pairs)
  return judgeLocal(ids, byId, pairMap)
}

// 5. 추천 (조건 포함)
// answers: { work: 'bugfix'|'feature'|'unknown', shell: 'bash'|'powershell'|'unknown', logs: 'big_logs'|'small'|'unknown' }
export async function getRecommend(ids, answers) {
  ids = await knownIds(ids)
  if (BASE) {
    const res = await apiFetch(`${BASE}/recommend`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, answers }) })
    return res.json()
  }
  const { tools, pairs } = getLocalData()
  const { byId, pairMap, testedMap } = buildIndex(tools, pairs)
  return recommendLocal(ids, answers, byId, pairMap, testedMap)
}

// 6. 도구 검색 (홈 검색)
// --- 상황별 추천 규칙 (data/situation_rules.csv = 용현 규칙 v1, 서버와 같은 파일). 읽는 규칙은 rules.js(Vercel 함수와 같이 씀) ---
export { hiddenRule }
let _rules = null
function getRules() {
  if (!_rules) _rules = parseRules(situationCsv)
  return _rules
}
// 상황마다 대표 줄 하나(주의 줄 제외)
const mainRules = () => mainRulesOf(getRules())
// 상황 + 중요한 것 → 고를 도구 (data/situation_priority.csv, 서버와 같은 파일). 시험에서 차이가 확인된 조합만 있다
export const PRIORITY_LABEL = { accurate: '틀리지 않는 것', quality: '결과 품질', save: '토큰·한도 아끼기', simple: '설치·관리가 간단한 것', safe: '실수로 망가뜨리지 않는 것', fast: '빨리 끝내기' }
const PRIORITY_ORDER = ['accurate', 'quality', 'save', 'fast', 'simple', 'safe']
let _picks = null
function getPicks() {
  if (!_picks) {
    const lines = priorityCsv.replace(/\uFEFF/g, '').split(/\r?\n/).filter(l => l.trim())
    _picks = Object.fromEntries(lines.slice(1).map(l => {
      const c = splitCsv(l)
      return [`${c[0]}|${c[1]}`, { tools: c[2], reason: c[3], memo: c[5] || '' }]
    }))
  }
  return _picks
}
function toolRef(t, ids, byId, pairMap) {
  return { id: t, name: byId[t]?.name || t, inBox: ids.includes(t),
    overlapWith: clashWith(t, ids, pairMap, 'overlap'), similarTo: clashWith(t, ids, pairMap, 'situational') }
}
// 안 골랐거나 시험에서 차이를 확인 못 한 조합이면 null. base = 기본 기능으로 충분
function pick(situationId, priority, ids, byId, pairMap) {
  if (!priority) return null
  const p = getPicks()[`${situationId}|${priority}`]
  if (!p) return null
  const base = p.tools === 'base'
  return { priority, label: PRIORITY_LABEL[priority], base,
    tools: base ? [] : p.tools.split('|').map(t => t.trim()).filter(Boolean).map(t => toolRef(t, ids, byId, pairMap)),
    reason: p.reason }
}
// 추천 도구가 도구함의 도구와 겹침(overlap)·상황따라(situational) 판정이면 그 도구 id를 모은다. 이미 담은 도구는 빈 목록
function clashWith(t, ids, pairMap, relation) {
  if (ids.includes(t)) return []
  return ids.filter(id => pairMap[pairKey(id, t)]?.relation === relation)
}
// 도구 상세: 이 도구가 추천 도구로 들어간 상황(규칙 파일 순서)과 그 상황의 중요한 것별 고르기
const splitTools = s => s.split('|').map(t => t.trim()).filter(Boolean)
function toolSituations(id, tools) {
  const names = Object.fromEntries(tools.map(t => [t.id, t.name]))
  const picks = getPicks()
  return getRules().filter(r => splitTools(r.tools).includes(id)).map(r => ({
    id: r.id, label: r.label, base: r.base, better: r.better, cost: r.cost, resultType: r.resultType,
    evidence: r.evidenceType === 'tested' ? '직접 시험' : '제작자 설명',
    picks: PRIORITY_ORDER.filter(pr => picks[`${r.id}|${pr}`]).map(pr => {
      const p = picks[`${r.id}|${pr}`]
      return { priority: pr, label: PRIORITY_LABEL[pr],
        chosen: p.tools === 'base' ? '기본 기능' : splitTools(p.tools).map(t => names[t] || t).join(' 또는 '), reason: p.reason }
    }),
  }))
}
// 추천받기 '안 깔아도 되는 일'(12/18 형원 "안 깔아도 돼요가 자주 보이면 의미 없어 보임"): 지금 기준으로는 기본 기능이면 충분해도
// 다른 기준에서는 시험에서 도구가 나았던 줄(situation_priority.csv)을 돌려준다. 같은 도구는 먼저 오는 기준으로 한 번만.
// 실수로 망가뜨리지 않기(safe)를 맨 앞에: 기본 기능이 지워 달라고 하면 실제로 지웠던 DB처럼 위험을 막는 줄이라서
const ALT_ORDER = ['safe', 'accurate', 'quality', 'fast', 'save', 'simple']
export function otherPicks(situationId, priority) {
  const picks = getPicks()
  const out = []
  for (const pr of ALT_ORDER) {
    const p = picks[`${situationId}|${pr}`]
    if (pr === priority || !p || p.tools === 'base') continue
    const tools = splitTools(p.tools)
    if (out.some(o => o.tools[0] === tools[0])) continue
    out.push({ priority: pr, label: PRIORITY_LABEL[pr], tools, reason: p.reason })
  }
  return out
}
// 처음이에요(입문용 목록, 11/30): 우리가 직접 시험해서 결과는 기본 기능만큼 내면서 빠르기·토큰·결과 중 하나라도 나았던 도구만 고른다.
// ① 상황+중요한 것 고르기(situation_priority.csv)에서 기본 기능 대신 뽑힌 도구('또는'은 첫 번째만)
// ② 직접 시험 효과가 확인된 도구(tested.json, 차이가 거의 없던 rtk는 뺌) ③ 디자인은 취향이라 직접 써 본 특징(tool_traits.json)만
// 사용 예시 = 그 도구를 직접 써 본 상황과 결과. 괄호 속 시험 숫자(9/9, 3번 중 2번 등)는 처음 보는 사람에게 뜻이 없어 뺀다
const dropNums = s => (s || '').replace(/\s*\([^)]*\d[^)]*\)/g, '').replace(/\s*\d+\/\d+로?(?=\s)/g, '').replace(/\s{2,}/g, ' ').trim()
export const plainFact = dropNums
// 12/19 허준서 검수: 결과(점수)가 기본 기능보다 낮았던 고르기(기획서 쓰기의 '토큰 아끼기'·'빨리 끝내기'에서 pm-skills, 지금은 기본 기능으로 고침)는 넣지 않는다.
// 메모 칸에 '처음이에요 제외'가 있는 줄도 뺀다(12/19 다시 보기: 사이트 원인 찾기의 '결과 품질'은 맞힌 수가 같고 시간·토큰만 2배라 나은 점이 없음)
// 우리 규칙 '결과가 먼저라 점수가 낮은 쪽은 추천 안 함'(situation_rules.csv S1-03 메모)과 맞춘 것. 시험 기록 문구에 '낮았'이 있으면 결과가 낮았던 줄
const LOWER_RESULT = /낮았/
// tested.json 효과 문구 앞의 '10/18 시험(caveman 4.0.1):'(날짜·버전)는 처음 보는 사람에게 뜻이 없어 뺀다. dropNums가 날짜를 점수로 알고 '시험:'만 남기던 것도 이걸로 막음
const dropTestHead = s => (s || '').replace(/^\d+\/\d+\s*시험(\([^)]*\))?:\s*/, '')
export async function getStarters() {
  const { tools, tested } = getLocalData()
  const byId = Object.fromEntries(tools.map(t => [t.id, t]))
  const picked = new Map()
  for (const [k, p] of Object.entries(getPicks())) {
    if (p.tools === 'base' || LOWER_RESULT.test(p.reason) || /처음이에요 제외/.test(p.memo)) continue
    const sid = k.split('|')[0]
    const id = splitTools(p.tools)[0]
    if (!byId[id]) continue
    const rule = mainRules().find(r => r.id === sid)
    const e = picked.get(id) || { ...byId[id], uses: [] }
    const result = dropNums(p.reason)
    if (!e.uses.find(u => u.situation === sid)) {
      // 12/19 재검수: 처음이에요는 '결과 품질' 같은 기준에서 나았던 줄인데, 추천받기 기본 답('딱히 없어요')에선 같은 일이 '안 깔아도 돼요'라 반대로 보였음 → 기준을 같이 적는다
      e.uses.push({ situation: sid, label: rule?.label || sid, basis: PRIORITY_LABEL[k.split('|')[1]] || '', result, cost: /대신|비용/.test(result) ? '' : dropNums(rule?.cost) })
    }
    picked.set(id, e)
  }
  for (const t of tested || []) {
    if (!byId[t.tool] || picked.has(t.tool) || /거의 없/.test(t.effect || '')) continue
    picked.set(t.tool, { ...byId[t.tool], uses: [{ situation: 'tested', label: t.use_ko || byId[t.tool].when_ko || '', result: dropNums(dropTestHead(t.effect)), cost: t.start_note || '' }] })
  }
  const design = Object.entries(traitsRaw.traits || {}).filter(([id]) => byId[id]).map(([id, tr]) => ({ ...byId[id], traits: tr }))
  return { tools: [...picked.values()].sort((a, b) => a.category - b.category), design }
}

// 고른 상황의 3칸 카드: 기본 기능으로도 / 이럴 땐 깔면 더 좋아요 / 대신. 안 골랐거나 없는 상황이면 null
function situationCard(situationId, priority, ids, byId, pairMap) {
  if (!situationId) return null
  const r = mainRules().find(x => x.id === situationId)
  if (!r) return null
  const refs = s => s.split('|').map(t => t.trim()).filter(Boolean).map(t => toolRef(t, ids, byId, pairMap))
  return {
    resultType: r.resultType, display: r.display,
    cautions: getRules().filter(x => x.id === r.id && x.resultType === '주의').map(x => ({ tools: refs(x.tools), text: x.better, cost: x.cost })),
    id: r.id, category: r.category, label: r.label, base: r.base,
    tools: r.tools.split('|').map(t => t.trim()).filter(Boolean).map(t => toolRef(t, ids, byId, pairMap)),
    better: r.better, cost: r.cost, evidence: r.evidenceType === 'tested' ? '직접 시험' : '제작자 설명',
    source: r.source, review: r.review, pick: pick(r.id, priority, ids, byId, pairMap),
  }
}

// 목적 → 상황 여러 개 (data/situation_goals.csv, 서버와 같은 파일)
let _goals = null
function getGoalRows() {
  if (!_goals) {
    const lines = goalsCsv.replace(/\uFEFF/g, '').split(/\r?\n/).filter(l => l.trim())
    _goals = lines.slice(1).map(l => { const c = splitCsv(l); return { id: c[0], label: c[1], desc: c[2], situations: c[3] } })
  }
  return _goals
}
export async function getGoals() {
  if (BASE) {
    const res = await apiFetch(`${BASE}/goals`)
    return res.json()
  }
  return getGoalRows().map(g => ({ id: g.id, label: g.label, desc: g.desc }))
}
// 같은 도구가 여러 상황에서 나오면 한 줄로 합친다
function mergePlan(m, t, situation, reason, warnings) {
  const old = m.get(t.id)
  if (!old) { m.set(t.id, { tool: t.id, name: t.name, situations: [situation], reasons: [reason], warnings: [...warnings] }); return }
  old.situations.push(situation)
  old.reasons.push(reason)
  warnings.forEach(w => { if (!old.warnings.includes(w)) old.warnings.push(w) })
}
// 목적 → 더하기 / 꺼도 되는 것 / 그대로 + 상황별 카드 (서버 JudgeService.goalPlan과 같은 규칙)
function goalPlan(ans, ids, byId, pairMap, testedMap) {
  if (!ans.goal) return null
  const g = getGoalRows().find(x => x.id === ans.goal)
  if (!g) return null
  const cards = splitTools(g.situations).map(s => situationCard(s, ans.priority, ids, byId, pairMap)).filter(Boolean)
  const add = new Map(), off = new Map(), keep = new Map()
  const costMatters = ['save', 'fast', 'simple'].includes(ans.priority)
  for (const c of cards) {
    const p = c.pick
    if (!p) continue
    if (p.base) {
      if (costMatters) c.tools.filter(t => t.inBox).forEach(t => mergePlan(off, t, c.label, p.reason, []))
      continue
    }
    // '또는'으로 묶인 도구는 하나만: 도구함에 이미 있는 쪽을 그대로, 없으면 첫 번째만 더하기 (서버 JudgeService.goalPlan과 같음)
    const inBoxPick = p.tools.filter(t => t.inBox)
    for (const t of (inBoxPick.length ? inBoxPick : p.tools.slice(0, 1))) {
      if (t.inBox) { mergePlan(keep, t, c.label, p.reason, []); continue }
      const warnings = [...t.overlapWith.map(o => `도구함의 ${josa(byId[o]?.name || o, '와')} 겹쳐요`), ...t.similarTo.map(o => `도구함의 ${josa(byId[o]?.name || o, '와')} 기능이 일부 겹쳐요`)]
      const tt = testedMap[t.id]
      if (tt && ((tt.caution_work && tt.caution_work === ans.work) || (tt.caution_shell && tt.caution_shell === ans.shell))) warnings.push(tt.caution)
      mergePlan(add, t, c.label, p.reason, warnings)
    }
  }
  return { id: g.id, label: g.label, desc: g.desc, add: [...add.values()], turnOff: [...off.values()], keep: [...keep.values()], situations: cards }
}

// 상황 질문의 선택지
export async function getSituations() {
  if (BASE) {
    const res = await apiFetch(`${BASE}/situations`)
    return res.json()
  }
  return situationOptions(getRules())
}

// 추천받기 '기타: 직접 적기'(12/4 형원): 서버 AI가 글을 읽고 질문 네 개의 답을 고른다(도구는 위 추천 엔진이 고름).
// 서버 모드는 Spring 서버(/api/guide/free-text), 서버 없는 공개 사이트(Vercel)는 같은 사이트의 Vercel 함수(web/app/api/guide-free-text.js).
// 키가 없거나 함수가 없으면(vite 개발 서버 등) enabled=false → 칸을 숨긴다.
// apiFetch를 안 쓰는 까닭: AI가 꺼져 있거나 답을 못 해서 오는 503을 '서버가 꺼졌다'는 안내 띠로 띄우지 않으려고
const FT_URL = BASE ? `${BASE}/guide/free-text` : '/api/guide-free-text'
export async function freeTextStatus() {
  try {
    const res = await fetch(BASE ? `${FT_URL}/status` : FT_URL)
    return res.ok ? await res.json() : { enabled: false }
  } catch {
    return { enabled: false }
  }
}
export async function readFreeText(text) {
  let res
  try {
    res = await fetch(FT_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
    })
  } catch {
    throw new Error('서버에 닿지 않았어요. 아래 질문에 버튼으로 답해 주세요')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message || 'AI가 답하지 못했어요. 아래 질문에 버튼으로 답해 주세요')
  return body
}

export async function searchTools(q) {
  return getTools({ q })
}

// 유틸: 카테고리 이름 찾기
export async function getCategoryName(id) {
  const cats = await getCategories()
  return cats.find(c => c.id === Number(id))?.name || ''
}

// 숫자 포맷 (한국어 천 단위)
export const fmt = n => n != null ? new Intl.NumberFormat('ko-KR').format(n) : '—'

// 켜 두면 드는 토큰이 많은 편인지(12/8 검수 "+3,783이 많은 건지 모르겠다").
// 예전엔 '빈 대화의 몇 %'로 적었지만, 빈 대화 크기가 쓰는 곳마다 달라서 뺐다(12/13 같은 버전으로 다시 잼: Claude 앱 안 32,913 · 터미널 18,675,
// 앱은 버전·커넥터·설정마다 또 다름). 도구 하나가 늘리는 양은 어디서 쓰든 같으니, 잰 도구들 사이에서 몇 번째인지로 알려 준다.
// 0(재 보니 늘지 않음)이나 못 잰 값은 빈 문자열
export function tokenRank(n) {
  if (n == null || n <= 0) return ''
  const measured = getLocalData().tools.map(t => t.tokens).filter(x => x != null)
  const rank = measured.filter(x => x > n).length + 1
  if (rank === 1) return `잰 도구 ${measured.length}개 중 가장 많아요`
  // 아래쪽 절반이면 '43번째로 많아요'보다 적은 쪽에서 세는 게 바로 읽혀서(12/19 다시 보기)
  const fromBottom = measured.filter(x => x < n).length + 1
  return rank <= measured.length / 2 ? `잰 도구 ${measured.length}개 중 ${rank}번째로 많아요` : `잰 도구 ${measured.length}개 중 적은 쪽에서 ${fromBottom}번째예요`
}

// 켜 두면 드는 토큰은 처음 읽는 양뿐이라, 일하는 동안 더 드는 양이 있는 도구에는 한 줄을 붙인다(12/13 #57 리뷰 3번:
// 토큰 분야에만 붙이지 말고 훅·MCP가 있는 도구면 분야와 상관없이). 안 잰 도구는 숫자가 없으니 붙이지 않음.
// SessionStart 훅은 대화 시작 때 한 번 돌아 그 결과가 첫 응답에 이미 들어가므로(잰 값에 포함) 일하는 동안 도는 훅으로 세지 않는다
export function workHookCount(sc = {}) {
  const ev = sc.hook_events
  if (!ev) return sc.hooks_total || 0
  return Object.entries(ev).filter(([k]) => k !== 'SessionStart').reduce((n, [, v]) => n + (v || 0), 0)
}
export function workCostNote(t) {
  if (!t || t.tokens == null) return ''
  const sc = t.scope || {}
  const hooks = workHookCount(sc) > 0, mcp = (sc.mcp || 0) > 0
  const base = '이 값은 켜 두기만 했을 때의 양이에요.'
  if (t.category === 2) return `${base} 도구가 일하면서 토큰을 줄이거나 늘리는 양은 이것과 따로예요.`
  if (hooks && mcp) return `${base} 이 도구는 훅과 MCP 도구가 있어서, 일하는 동안 훅이 돌거나 MCP 도구를 부르면 그 결과를 읽느라 토큰이 더 들 수 있어요.`
  if (hooks) return `${base} 이 도구는 훅이 있어서, 일하는 동안 훅이 돌며 내놓는 결과를 읽느라 토큰이 더 들 수 있어요.`
  if (mcp) return `${base} 이 도구는 MCP 도구가 있어서, 일하는 동안 MCP 도구를 부를 때마다 그 결과를 읽느라 토큰이 더 들어요.`
  return ''
}

// 전체 판정이 무엇을 근거로 했는지 쌍 수(용어 풀이에 보여 줌, 12/8 검수: "직접 시험이 적다는 걸 먼저 드러내자").
// 로컬 파일 판정 기준(서버 AI가 새로 한 판정은 서버 DB에만 있어서 여기 안 셈)
export function evidenceTotals() {
  const out = { total: 0, tested: 0, human_review: 0, ai_estimate: 0, ai_single: 0 }
  for (const p of compatRaw.pairs || []) {
    out.total++
    const s = p.review_state || 'ai_estimate'
    if (s in out) out[s]++
  }
  return out
}

// AI가 '안 겹쳐요'라고 했는데 팀원이 다시 보고 겹침·일부 겹침으로 고친 쌍 수(12/19 다시 보기: '158쌍에서 AI가 안 겹쳐요라고 한 적 없음'은
// 11/22 검수 묶음에만 맞고, 그 뒤 새 도구 짝에선 이런 쌍이 있었음). 판정 기록의 'AI 판정(고치기 전 none)'으로 센다
export function aiNoneFixedCount() {
  return (compatRaw.pairs || []).filter(p => p.relation !== 'none' &&
    (p.evidence || []).some(e => /고치기 전 none/.test(String(e.claim || '')))).length
}

// 설치하는 법(data/install_ko.json, 각 도구 README에서 옮김 12/8). 없는 도구는 null → 화면은 README 안내 한 줄만
export function installOf(id) {
  const t = installRaw.tools?.[id]
  // 12/20: 나중에 더한 도구는 도구마다 확인한 날짜(checked_at)가 있음
  return t ? { ...t, checked_at: t.checked_at || installRaw.checked_at, docs: installRaw.docs?.[t.kind] || '' } : null
}

// 상황따라 쌍에서 켜 두는 토큰이 어느 쪽이 적은지 결론부터 쉽게(12/8 형원: "끄면 덜 읽는 양(토큰): A 약 X · B 약 Y"는 어려움).
// 둘 다 잰 값이 있을 때만. 둘 다 겹침 기준(criteria.overlap_min_tokens, 지금 1,642토큰 고정값) 아래면 '둘 다 적어요',
// 큰 쪽이 작은 쪽의 1.2배 안이면 '비슷해요'. 도구 이름 뒤에 조사를 붙이지 않는다(영어 이름은 이에요/예요가 갈림).
// 12/13 #58 리뷰 1번: 잰 건 처음 읽는 양뿐이라 "가벼워요"처럼 단정하지 않고 무엇을 비교했는지 적는다.
// 일하는 동안 드는 양이 빠졌다는 단서는 줄마다 붙이면 판정이 묻혀서(12/13 사용자 검수 3명) 목록마다 한 번만 적는다(ToolPage·BoxPage)
export function weightLine(a, b) {
  const { tools } = getLocalData()
  const ta = tools.find(t => t.id === a)
  const tb = tools.find(t => t.id === b)
  if (!ta || !tb || ta.tokens == null || tb.tokens == null) return ''
  const [light, heavy] = ta.tokens <= tb.tokens ? [ta, tb] : [tb, ta]
  const num = n => (n === 0 ? '0' : `약 ${fmt(n)}`)
  if (heavy.tokens < OVERLAP_MIN) return `처음 읽는 토큰이 둘 다 적어서(각각 ${comma(OVERLAP_MIN)}토큰 아래: ${light.name} ${num(light.tokens)} · ${heavy.name} ${num(heavy.tokens)}토큰) 같이 켜도 토큰 손해는 작아요.`
  if (heavy.tokens <= light.tokens * 1.2) return `처음 읽는 토큰은 둘이 비슷해요(${light.name} ${num(light.tokens)} · ${heavy.name} ${num(heavy.tokens)}토큰).`
  return `처음 읽는 토큰은 ${light.name}(${num(light.tokens)}토큰)${josa(light.name, '이').slice(light.name.length)} ${heavy.name}(${num(heavy.tokens)}토큰)보다 적어요.`
}

// 시험용: 카탈로그에 없는 경우(안 잰 새 도구 등)를 만들어 로컬 규칙을 직접 확인할 때만 쓴다
export const _internal = { getLocalData, buildIndex, normalizePair, recommendLocal }
