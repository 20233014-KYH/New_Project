// 툴핏 플러그인이 쓰는 데이터(plugins/toolfit/data/catalog.json)를 사이트 데이터에서 만든다.
// 저장소 맨 위에서:  node plugins/toolfit/scripts/build-data.mjs
// 사이트 데이터(web/app/src/data)가 바뀌면 다시 돌린다. 안 돌리면 web/app 시험(plugin.test.js)이 실패해서 알려 준다.
// 플러그인은 설치될 때 plugins/toolfit 폴더만 복사되므로, 필요한 것만 작게 묶어 둔다(관계 있는 쌍만).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = join(HERE, '../../../web/app/src/data')
export const OUT = join(HERE, '../data/catalog.json')

// 설치 이름·MCP 실행 명령에 저장소 이름이 그대로 안 나오는 도구만 따로 적는다(2026-12-15 각 README·install_ko.json에서 확인)
const EXTRA_MATCH = {
  'playwright-mcp': ['@playwright/mcp'],                 // 설치 안내: claude mcp add playwright npx @playwright/mcp@latest
  'figma-context-mcp': ['figma-developer-mcp'],          // README: npx -y figma-developer-mcp
  'supabase-mcp': ['mcp.supabase.com'],                  // README: https://mcp.supabase.com/mcp
  'mcp-toolbox': ['@toolbox-sdk/server'],                // README: npx @toolbox-sdk/server
  'ui-ux-pro-max-skill': ['ui-ux-pro-max'],              // 설치 안내: ui-ux-pro-max@ui-ux-pro-max-skill
}

const read = f => JSON.parse(readFileSync(join(DATA_DIR, f), 'utf8'))
const key = (a, b) => [a, b].sort().join('|')

export function buildCatalog() {
  const entries = read('entries.json').entries
  const pairs = read('compat.json').pairs
  const easy = read('reasons_easy.json')
  const day = entries.map(e => e.checked_at || '').filter(Boolean).sort().at(-1) || ''
  return {
    _note: 'build-data.mjs가 web/app/src/data에서 만든 파일. 손으로 고치지 말 것. 코드 MIT, 데이터 CC BY 4.0(LICENSE-DATA.md)',
    checked_at: day,
    tool_count: entries.length,
    pair_count: pairs.length,
    tools: entries.map(e => ({
      id: e.id,
      name: e.name,
      repo: e.repo,
      category: e.category,
      tokens: typeof e.always_on_tokens_est === 'number' ? e.always_on_tokens_est : null,
      match: EXTRA_MATCH[e.id] || [],
    })),
    pairs: pairs.filter(p => p.relation !== 'none').map(p => ({
      a: p.a, b: p.b, relation: p.relation, state: p.review_state,
      easy: easy.reasons?.[key(p.a, p.b)] || '',
      pick: easy.picks?.[key(p.a, p.b)] || '',
    })).sort((x, y) => key(x.a, x.b).localeCompare(key(y.a, y.b))),
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cat = buildCatalog()
  writeFileSync(OUT, JSON.stringify(cat, null, 1) + '\n')
  console.log(`catalog.json: 도구 ${cat.tools.length}개, 관계 있는 쌍 ${cat.pairs.length}개 (전체 ${cat.pair_count}쌍)`)
}
