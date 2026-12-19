#!/usr/bin/env node
// 툴핏 점검: 이 컴퓨터에 설치해 둔 Claude Code 도구(플러그인·스킬·MCP 서버)를 툴핏 목록과 맞춰 보고,
// 같이 켠 짝마다 툴핏 판정(겹침·보완·상황따라)을 보여 준다.
// 읽기만 한다: 아무 파일도 고치지 않고, 아무 데도 보내지 않는다(인터넷을 쓰지 않음).
//
//   node check.mjs                    설치된 것을 찾아서 점검
//   node check.mjs superpowers ecc    도구 이름을 직접 적어서 점검(설치 목록은 읽지 않음)
//   --json                            결과를 JSON으로
//   --home <폴더> --cwd <폴더>         다른 폴더 기준으로 읽기(시험용)
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SITE = 'https://toolfit-kr.vercel.app'
const REL_ORDER = { overlap: 0, complement: 1, situational: 2 }
const REL_WORD = { overlap: '겹쳐요', complement: '같이 쓰면 좋아요', situational: '일부 겹쳐요' }
// 사이트(web/app/src/components/Reason.jsx PLAIN)와 같은 말
const REL_PLAIN = {
  overlap: '비슷한 일을 해요. 같이 켜면 토큰만 늘어서, 하는 일에 맞는 하나를 골라 켜면 돼요.',
  complement: '같이 쓰면 서로 빈 곳을 채워 줘요.',
  situational: '기능이 일부 겹쳐요. 하는 일에 따라 둘 다 쓰거나 하나만 써요.',
}
const STATE_WORD = { tested: '직접 써 봄', ai_estimate: 'AI 추정' }
const KIND_WORD = { plugin: '플러그인', mcp: 'MCP', skill: '스킬', typed: '직접 적음' }
// 저장소 이름이 이렇게 흔하면 이름만으로는 맞추지 않는다(예: trailofbits/skills, supabase/mcp)
const GENERIC = new Set(['skills', 'mcp', 'server', 'plugin', 'plugins', 'tools'])

export const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const pairKey = (a, b) => [a, b].sort().join('|')

function readJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null }
}
function dirNames(path) {
  try { return readdirSync(path, { withFileTypes: true }).filter(d => d.isDirectory() || d.isSymbolicLink()).map(d => d.name) } catch { return [] }
}
const samePath = (a, b) => Boolean(a && b) && resolve(a).replace(/\\/g, '/').toLowerCase() === resolve(b).replace(/\\/g, '/').toLowerCase()
// 'https://github.com/obra/superpowers.git', 'obra/superpowers' → 'obra/superpowers'
function ownerRepo(s) {
  const m = String(s || '').trim().toLowerCase().match(/(?:github\.com[/:])?([a-z0-9_.-]+)\/([a-z0-9_.-]+?)(?:\.git)?\/?$/)
  return m ? `${m[1]}/${m[2]}` : ''
}

export function loadCatalog(path = join(HERE, '../data/catalog.json')) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

// 이 컴퓨터에 있는 도구: [{ kind, name, on, hints[], text }]
export function collectLocal({ home = homedir(), cwd = process.cwd() } = {}) {
  const items = []
  const claude = join(home, '.claude')
  const seen = new Set()
  const add = it => { const k = `${it.kind}:${it.name}`; if (!seen.has(k)) { seen.add(k); items.push(it) } }

  // 플러그인: 설치 기록 + 마켓플레이스 저장소 + 켜짐 설정(사용자 → 프로젝트 순으로 덮어씀)
  const installed = readJson(join(claude, 'plugins', 'installed_plugins.json'))?.plugins || {}
  const markets = readJson(join(claude, 'plugins', 'known_marketplaces.json')) || {}
  const enabled = {
    ...readJson(join(claude, 'settings.json'))?.enabledPlugins,
    ...readJson(join(cwd, '.claude', 'settings.json'))?.enabledPlugins,
    ...readJson(join(cwd, '.claude', 'settings.local.json'))?.enabledPlugins,
  }
  for (const [id, raw] of Object.entries(installed)) {
    const installs = Array.isArray(raw) ? raw : [raw]
    const here = installs.filter(x => !x?.projectPath || samePath(x.projectPath, cwd))
    if (!here.length) continue
    const [name, market = ''] = id.split('@')
    const m = markets[market] || {}
    const hints = [name, market, m.source?.repo, m.source?.url, m.repo]
    for (const x of here) {
      const man = x?.installPath ? readJson(join(x.installPath, '.claude-plugin', 'plugin.json')) : null
      hints.push(typeof man?.repository === 'string' ? man.repository : man?.repository?.url, man?.homepage)
    }
    add({ kind: 'plugin', name: id, on: enabled[id] !== false, hints: hints.filter(Boolean), text: '' })
  }

  // MCP 서버: 사용자 범위(~/.claude.json) + 이 폴더 범위 + 이 폴더의 .mcp.json
  const cj = readJson(join(home, '.claude.json')) || {}
  const proj = Object.entries(cj.projects || {}).find(([p]) => samePath(p, cwd))?.[1] || {}
  for (const servers of [cj.mcpServers, proj.mcpServers, readJson(join(cwd, '.mcp.json'))?.mcpServers]) {
    for (const [name, s] of Object.entries(servers || {})) {
      const text = [s?.command, ...(Array.isArray(s?.args) ? s.args : []), s?.url].filter(Boolean).join(' ').toLowerCase()
      add({ kind: 'mcp', name, on: true, hints: [name], text })
    }
  }

  // 스킬: ~/.claude/skills, 이 폴더의 .claude/skills 안에서 SKILL.md가 있는 폴더만
  const skillDirs = [join(claude, 'skills')]
  if (!samePath(join(cwd, '.claude'), claude)) skillDirs.push(join(cwd, '.claude', 'skills'))
  for (const dir of skillDirs) {
    for (const n of dirNames(dir)) if (existsSync(join(dir, n, 'SKILL.md'))) add({ kind: 'skill', name: n, on: true, hints: [n], text: '' })
  }
  return items
}

// 로컬 항목 하나가 툴핏 목록의 어떤 도구인지(없으면 null)
export function matchTool(item, tools) {
  const hintNorm = item.hints.map(norm).filter(Boolean)
  const hintRepo = item.hints.map(ownerRepo).filter(Boolean)
  const text = item.text || ''
  for (const t of tools) {
    const repo = t.repo.toLowerCase()
    const repoName = repo.split('/')[1] || ''
    const names = [t.id, t.name].map(norm)
    if (norm(repoName).length >= 6 && !GENERIC.has(repoName)) names.push(norm(repoName))
    if (hintNorm.some(h => names.includes(h))) return t
    if (hintRepo.includes(repo)) return t
    if (item.kind === 'mcp' && text && repoName.length >= 6 && !GENERIC.has(repoName) && text.includes(repoName)) return t
    if (text && t.match.some(m => text.includes(m.toLowerCase()))) return t
  }
  return null
}

// 도구 id 목록 → 관계 있는 짝(겹침 → 보완 → 상황따라 순)과 관계 없는 짝 수
export function judge(ids, catalog) {
  const byKey = new Map(catalog.pairs.map(p => [pairKey(p.a, p.b), p]))
  const pairs = []
  let none = 0
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const p = byKey.get(pairKey(ids[i], ids[j]))
    if (p) pairs.push(p); else none++   // 사이트 데이터는 모든 짝을 판정했고 관계 있는 짝만 담아 옴
  }
  pairs.sort((x, y) => REL_ORDER[x.relation] - REL_ORDER[y.relation] || pairKey(x.a, x.b).localeCompare(pairKey(y.a, y.b)))
  return { pairs, none }
}

export function runCheck({ names = [], home, cwd, catalog = loadCatalog() } = {}) {
  const items = names.length
    ? names.map(n => ({ kind: 'typed', name: n, on: true, hints: [n], text: '' }))
    : collectLocal({ home, cwd })
  const found = []
  const unknown = []
  for (const it of items) {
    const t = matchTool(it, catalog.tools)
    if (t) found.push({ ...it, tool: t }); else unknown.push(it)
  }
  const onIds = [...new Set(found.filter(f => f.on).map(f => f.tool.id))]
  const offIds = [...new Set(found.filter(f => !f.on).map(f => f.tool.id))].filter(id => !onIds.includes(id))
  const { pairs, none } = judge(onIds, catalog)
  const byId = Object.fromEntries(catalog.tools.map(t => [t.id, t]))
  const measured = onIds.map(id => byId[id].tokens).filter(n => typeof n === 'number')
  return {
    mode: names.length ? 'typed' : 'local',
    checked_at: catalog.checked_at,
    tool_count: catalog.tool_count,
    on: onIds.map(id => ({ id, name: byId[id].name, from: found.filter(f => f.tool.id === id).map(f => KIND_WORD[f.kind]) })),
    off: offIds.map(id => ({ id, name: byId[id].name })),
    unknown: unknown.filter(u => u.on).map(u => ({ kind: u.kind, name: u.name })),
    tokens: { sum: measured.reduce((a, b) => a + b, 0), unmeasured: onIds.length - measured.length },
    pairs: pairs.map(p => ({ ...p, a_name: byId[p.a].name, b_name: byId[p.b].name })),
    none,
    link: onIds.length ? `${SITE}/box?ids=${onIds.join(',')}` : `${SITE}/box`,
  }
}

export function formatText(r) {
  const L = []
  L.push(`툴핏 점검 · 툴핏 목록 ${r.tool_count}개 기준`)
  L.push(r.mode === 'local'
    ? '이 컴퓨터의 설치 목록만 읽었어요. 아무 데도 보내지 않았어요.'
    : '적어 준 도구 이름으로 점검했어요.')
  L.push('')
  if (!r.on.length) {
    L.push('툴핏 목록에 있는 도구가 켜져 있지 않아요.')
  } else {
    L.push(`툴핏 목록에 있는 켜 둔 도구 ${r.on.length}개: ${r.on.map(t => t.name).join(', ')}`)
    const tok = r.tokens.sum ? `켜 두면 드는 토큰(우리가 잰 값) 합계 약 ${r.tokens.sum.toLocaleString('en-US')}토큰` : ''
    if (tok) L.push(tok + (r.tokens.unmeasured ? ` (안 잰 도구 ${r.tokens.unmeasured}개 빼고)` : ''))
  }
  if (r.off.length) L.push(`꺼 둔 플러그인은 짝 판정에서 뺐어요: ${r.off.map(t => t.name).join(', ')}`)
  L.push('')
  if (r.on.length >= 2) {
    if (!r.pairs.length) L.push(`같이 켠 ${r.none}쌍 모두 하는 일이 겹치지 않아요.`)
    for (const p of r.pairs) {
      const ev = STATE_WORD[p.state] ? ` [${STATE_WORD[p.state]}]` : ''
      L.push(`■ ${REL_WORD[p.relation]} · ${p.a_name} × ${p.b_name}${ev}`)
      L.push(`  ${REL_PLAIN[p.relation]}`)
      if (p.easy) L.push(`  ${p.easy}`)
      if (p.pick) L.push(`  고르는 법: ${p.pick}`)
    }
    if (r.pairs.length && r.none) L.push(`나머지 ${r.none}쌍은 하는 일이 겹치지 않아요.`)
    L.push('')
  }
  if (r.unknown.length) {
    L.push(`툴핏 목록에 없는 것 ${r.unknown.length}개: ${r.unknown.map(u => u.name).join(', ')}`)
    L.push('  이 도구들은 판정한 정보가 없어요. 안전하다는 뜻은 아니에요.')
    L.push('')
  }
  L.push(`사이트에서 자세히 보기: ${r.link}`)
  L.push('판정은 도움말이며 보증이 아니에요. 어느 도구를 끌지는 직접 정해 주세요.')
  return L.join('\n')
}

function parseArgs(argv) {
  const o = { names: [], json: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') o.json = true
    else if (a === '--home') o.home = argv[++i]
    else if (a === '--cwd') o.cwd = argv[++i]
    else if (!a.startsWith('--')) o.names.push(...a.split(',').map(s => s.trim()).filter(Boolean))
  }
  return o
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = parseArgs(process.argv.slice(2))
  const r = runCheck(o)
  process.stdout.write((o.json ? JSON.stringify(r, null, 1) : formatText(r)) + '\n')
}
