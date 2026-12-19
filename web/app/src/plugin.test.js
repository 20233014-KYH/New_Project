// 툴핏 플러그인(plugins/toolfit) 시험: 묶어 둔 데이터가 사이트 데이터와 같은지, 설치 기록을 맞게 읽는지.
// 진짜 홈 폴더 대신 임시 폴더에 꾸민 설치 기록을 만들어 읽는다(사용자 설정을 건드리지 않음)
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildCatalog, OUT } from '../../../plugins/toolfit/scripts/build-data.mjs'
import { runCheck, formatText, loadCatalog } from '../../../plugins/toolfit/scripts/check.mjs'

const write = (path, data) => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data)) }

describe('툴핏 플러그인', () => {
  let home, cwd
  beforeAll(() => {
    home = mkdtempSync(join(tmpdir(), 'toolfit-home-'))
    cwd = mkdtempSync(join(tmpdir(), 'toolfit-cwd-'))
    const c = join(home, '.claude')
    write(join(c, 'plugins', 'installed_plugins.json'), { version: 2, plugins: {
      'superpowers@superpowers-dev': [{ scope: 'user' }],
      'ecc@ecc': [{ scope: 'user' }],
      'ponytail@ponytail': [{ scope: 'user' }],
      'andrej-karpathy-skills@karpathy-skills': [{ scope: 'user' }],
      'caveman@caveman': [{ scope: 'project', projectPath: join(home, '다른-프로젝트') }],
    } })
    write(join(c, 'plugins', 'known_marketplaces.json'), { 'superpowers-dev': { source: { source: 'github', repo: 'obra/superpowers' } } })
    write(join(c, 'settings.json'), { enabledPlugins: { 'ponytail@ponytail': false } })
    write(join(home, '.claude.json'), { mcpServers: { pw: { command: 'npx', args: ['@playwright/mcp@latest'] } } })
    write(join(c, 'skills', 'impeccable', 'SKILL.md'), '---\nname: impeccable\n---\n')
    write(join(c, 'skills', 'my-notes', 'SKILL.md'), '---\nname: my-notes\n---\n')
    mkdirSync(join(c, 'skills', 'not-a-skill'), { recursive: true })
  })
  afterAll(() => { rmSync(home, { recursive: true, force: true }); rmSync(cwd, { recursive: true, force: true }) })

  it('묶어 둔 catalog.json이 사이트 데이터와 같다 (다르면 node plugins/toolfit/scripts/build-data.mjs)', () => {
    expect(JSON.parse(readFileSync(OUT, 'utf8'))).toEqual(buildCatalog())
  })

  it('설치 기록에서 켜 둔 도구·꺼 둔 도구·목록에 없는 도구를 나눈다', () => {
    const r = runCheck({ home, cwd })
    expect(r.on.map(t => t.id).sort()).toEqual(['ecc', 'impeccable', 'playwright-mcp', 'superpowers'])
    expect(r.off.map(t => t.id)).toEqual(['ponytail'])
    expect(r.unknown.map(u => u.name).sort()).toEqual(['andrej-karpathy-skills@karpathy-skills', 'my-notes'])
    // 다른 프로젝트에만 설치된 플러그인, SKILL.md 없는 폴더는 세지 않는다
    expect(JSON.stringify(r)).not.toContain('caveman')
    expect(JSON.stringify(r)).not.toContain('not-a-skill')
  })

  it('같이 켠 짝은 겹침부터 보여 주고, 사이트 도구함 주소를 준다', () => {
    const r = runCheck({ home, cwd })
    expect(r.pairs[0]).toMatchObject({ relation: 'overlap' })
    expect([r.pairs[0].a, r.pairs[0].b].sort()).toEqual(['ecc', 'superpowers'])
    expect(r.pairs.length + r.none).toBe(6)   // 켜 둔 4개 → 6쌍
    expect(r.link).toMatch(/^https:\/\/toolfit-kr\.vercel\.app\/box\?ids=/)
    const text = formatText(r)
    expect(text).toContain('■ 겹쳐요 · superpowers × ECC')
    expect(text).toContain('안전하다는 뜻은 아니에요')
  })

  it('도구 이름을 직접 적으면 설치 기록은 읽지 않는다', () => {
    const r = runCheck({ names: ['caveman', 'rtk', '없는도구'], home, cwd })
    expect(r.mode).toBe('typed')
    expect(r.on.map(t => t.id)).toEqual(['caveman', 'rtk'])
    expect(r.unknown.map(u => u.name)).toEqual(['없는도구'])
  })

  it('관계 있는 짝은 모두 쉬운 한 줄이 있다', () => {
    const cat = loadCatalog()
    expect(cat.pairs.filter(p => !p.easy)).toEqual([])
  })
})
