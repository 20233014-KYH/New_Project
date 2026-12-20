import { describe, it, expect } from 'vitest'
import { judgeBox, getRecommend, getTools, getTool, _internal } from './api.js'

describe('새 도구(data/update/new_tool.py)', () => {
  it('안 잰 새 도구는 같은 일 묶음에서 빠져서 "남길 도구"로 뽑히지 않는다(0토큰으로 세지 않음)', () => {
    const { tools, pairs } = _internal.getLocalData()
    const fake = { id: 'new-graph', name: 'new-graph', category: 3, tokens: null }
    const extra = ['graphify', 'codegraph', 'understand-anything'].map(o =>
      _internal.normalizePair({ a: 'new-graph', b: o, relation: 'situational', same_role: true, review_state: 'ai_estimate' }))
    const { byId, pairMap } = _internal.buildIndex([...tools, fake], [...pairs, ...extra])
    const rec = _internal.recommendLocal(['graphify', 'codegraph', 'understand-anything', 'new-graph'], { work: '', shell: '', logs: '' }, byId, pairMap, {})
    expect(rec.remove.map(r => r.tool)).toEqual(['codegraph', 'understand-anything'])
    expect(rec.remove.every(r => r.keep === 'graphify' && !r.group.includes('new-graph'))).toBe(true)
  })

  it('보관돼서 카탈로그에 없는 도구가 예전 도구함에 남아 있어도 판정·추천에서 빠지고 멈추지 않는다', async () => {
    const pairs = await judgeBox(['graphify', 'codegraph', 'gone-tool'])
    expect(pairs).toHaveLength(1)
    expect(pairs.some(p => p.a === 'gone-tool' || p.b === 'gone-tool')).toBe(false)
    const rec = await getRecommend(['graphify', 'gone-tool'], { work: '', shell: '', logs: '' })
    expect(rec.remove).toHaveLength(0)
  })

  it('기존 도구는 "새로 넣음·검토 전" 표시가 없고, AI 초안 표시는 소개 파일(cards_ko.json)의 draft를 그대로 따른다', async () => {
    const cards = (await import('./data/cards_ko.json')).default
    const t = await getTool('graphify')
    expect(t.review_pending).toBe(false)
    expect(t.added_at).toBe(null)
    expect(t.summary_draft).toBe(!!cards.cards.graphify?.draft)   // 11/30 소개를 쉬운 말로 다시 써서 사람 확인 전엔 초안
  })
})

describe('로컬 모드 판정', () => {
  it('[superpowers, ecc, caveman] → 겹침 1쌍(superpowers×ecc), 빼기 후보 ecc(처음 읽는 양 9,169)', async () => {
    const pairs = await judgeBox(['superpowers', 'ecc', 'caveman'])
    const overlaps = pairs.filter(p => p.relation === 'overlap')
    expect(overlaps).toHaveLength(1)
    expect(overlaps[0]).toMatchObject({ a: 'superpowers', b: 'ecc', relation: 'overlap' })

    const rec = await getRecommend(['superpowers', 'ecc', 'caveman'], { work: '', shell: '', logs: '' })
    expect(rec.remove).toHaveLength(1)
    expect(rec.remove[0].tool).toBe('ecc')
    expect(rec.remove[0].save).toBe(17491) // 2026-11-21 Claude Code 2.1.318로 다시 잰 값
    expect(rec.remove[0].group).toBeNull()
  })

  it('같은 일 묶음 3개: 둘씩은 상황따라여도 합쳐서 기준(1,642)을 넘으면 가장 작은 것만 남긴다', async () => {
    const box = ['graphify', 'codegraph', 'understand-anything'] // 795 · 1,109 · 1,355
    expect((await judgeBox(box)).filter(p => p.relation === 'overlap')).toHaveLength(0)
    const rec = await getRecommend(box, { work: '', shell: '', logs: '' })
    expect(rec.remove.map(r => r.tool)).toEqual(['codegraph', 'understand-anything'])
    expect(rec.remove.every(r => r.keep === 'graphify' && r.group.join() === box.join())).toBe(true)
    expect(rec.remove[0].reason).toContain('1,904')
    const two = await getRecommend(['graphify', 'codegraph'], { work: '', shell: '', logs: '' })
    expect(two.remove).toHaveLength(0)
  })

  it('조건 shell=powershell → rtk 더하기 카드에 PowerShell 주의 문구, "지금 환경에서는 효과가 없어요"', async () => {
    const rec = await getRecommend(['caveman'], { work: '', shell: 'powershell', logs: '' })
    const rtkCard = rec.add.find(a => a.tool === 'rtk')
    expect(rtkCard).toBeDefined()
    expect(rtkCard.verdict).toBe('지금 환경에서는 효과가 없어요')
    expect(rtkCard.warnings.length).toBeGreaterThan(0)
  })

  it('다른 분야 쌍도 AI 추정 판정이 있고, 카탈로그 36개끼리는 판정 없는 쌍이 없다', async () => {
    // 2026-11-21 다른 분야 540쌍을 Claude·Codex 교차 판정으로 채움
    const pairs = await judgeBox(['caveman', 'dbhub']) // caveman×graphify는 11/22 사람 검토로 바뀜
    expect(pairs[0].state).toBe('saved')
    expect(pairs[0].review).toBe('AI 추정')
    const all = (await getTools()).map(t => t.id)
    expect((await judgeBox(all)).filter(p => p.state === 'no_info')).toHaveLength(0)
  })
})

describe('결과 품질 선택지', () => {
  it('결과 품질이 중요하면 토큰이 더 들어도 시험에서 결과가 나았던 도구를 고른다', async () => {
    const A = (situation, goal) => ({ work: '', shell: '', logs: '', situation, goal, priority: 'quality' })
    const multi = (await getRecommend([], A('multi-day'))).situation.pick
    expect(multi.label).toBe('결과 품질')
    expect(multi.tools.map(t => t.id)).toEqual(['superpowers'])
    expect((await getRecommend([], A('code-find'))).situation.pick.base).toBe(true)
    const hack = (await getRecommend([], A(null, 'hackathon'))).goal
    expect(hack.add.map(x => x.tool)).toEqual(['playwright-mcp', 'headroom'])
    // '또는'으로 묶인 도구(playwright 또는 chrome-devtools)는 하나만 더하기
    const legacy = (await getRecommend([], A(null, 'legacy'))).goal
    expect(legacy.add.map(x => x.tool)).toEqual(['playwright-mcp'])
    const has = (await getRecommend(['chrome-devtools-mcp'], A(null, 'legacy'))).goal
    expect(has.add).toHaveLength(0)
    expect(has.keep.map(x => x.tool)).toEqual(['chrome-devtools-mcp'])
  })
})

describe('디자인 도구는 추천 대신 특징만', () => {
  it('디자인 도구 상세에 직접 써 본 특징이 붙고, 상황 추천에는 디자인이 없다', async () => {
    const { getTool, getSituations } = await import('./api.js')
    const taste = await getTool('taste-skill')
    expect(taste.traits.how).toContain('이름을 불러야')
    expect(taste.traits.points.length).toBeGreaterThan(0)
    expect((await getTool('caveman')).traits).toBeNull()
    expect((await getSituations()).filter(s => s.category === 4)).toHaveLength(0)
  })
})

describe('11/30 피드백: 한국어 검색·처음이에요 목록·판정 쉬운 한 줄', () => {
  it('한국어로도 찾는다(한국어 소개·분야 이름), 띄어 쓴 낱말은 모두 들어 있어야 한다', async () => {
    const { searchTools } = await import('./api.js')
    const qa = await searchTools('테스트')
    expect(qa.length).toBeGreaterThan(0)
    expect(qa.some(t => t.category === 6)).toBe(true)
    expect(await searchTools('테스트 없는낱말xyz')).toHaveLength(0)
  })

  it('처음이에요 목록은 직접 시험해서 기본 기능보다 나았던 도구만, 사용 예시(써 본 일·결과)가 붙고 시험 숫자 괄호는 뺀다', async () => {
    const { getStarters } = await import('./api.js')
    const { tools, design } = await getStarters()
    const ids = tools.map(t => t.id)
    expect(ids).toEqual(expect.arrayContaining(['superpowers', 'headroom', 'dbhub', 'playwright-mcp', 'caveman']))
    expect(ids).not.toContain('rtk')            // 시험에서 차이가 거의 없었음
    expect(tools.every(t => t.uses.length > 0 && t.uses.every(u => u.result && !/\(\d+\/\d+\)/.test(u.result)))).toBe(true)
    expect(design.map(t => t.id)).toContain('taste-skill')
  })

  it('겹침·상황따라·보완 판정은 모두 쉬운 한 줄이 있고, 날짜·검토자·판정 AI 이름이 없다', async () => {
    const { easyReason } = await import('./components/Reason.jsx')
    const all = (await getTools()).map(t => t.id)
    const pairs = (await judgeBox(all)).filter(p => p.relation !== 'none')
    expect(pairs.length).toBeGreaterThan(100)
    for (const p of pairs) {
      const line = easyReason(p)
      expect(line, `${p.a}|${p.b}`).toBeTruthy()
      expect(line).not.toMatch(/\d{4}-\d{2}-\d{2}|Codex|사람 검토|초안|README|features\.json/)
    }
  })
})

describe('도구 목록', () => {
  it('카테고리 1 필터 시 category=1 도구만 반환', async () => {
    const tools = await getTools({ categoryId: 1 })
    expect(tools.every(t => t.category === 1)).toBe(true)
    expect(tools.length).toBeGreaterThan(0)
  })
})

describe('판정 근거가 화면까지 전달됨', () => {
  it('검수 상태를 그대로 유지: 파일의 판정 상태(직접 시험·사람 검토·AI 추정)가 화면에 같은 개수로 나오고, 새 도구 판정은 직접 시험 없이 파일 상태 그대로(사람이 검수한 줄만 사람 검토)', async () => {
    // 도구가 자동으로 넣고 빠져도(분야별 상위 10개) 깨지지 않게, 기대값을 숫자로 박지 않고 파일(compat.json)에서 센다
    const { getTool } = await import('./api.js')
    const compat = (await import('./data/compat.json')).default
    const tools = await getTools()
    const ids = new Set(tools.map(t => t.id))
    const fresh = new Set(tools.filter(t => t.review_pending).map(t => t.id))
    const RS = { tested: '직접 시험', human_review: '사람 검토', ai_estimate: 'AI 추정' }
    const want = {}
    for (const p of compat.pairs) if (ids.has(p.a) && ids.has(p.b)) want[RS[p.review_state || 'ai_estimate']] = (want[RS[p.review_state || 'ai_estimate']] || 0) + 1
    const seen = new Map()
    for (const t of tools) for (const p of (await getTool(t.id)).pairs) seen.set([p.a, p.b].sort().join('|'), p)
    const counts = [...seen.values()].reduce((m, p) => ({ ...m, [p.review]: (m[p.review] || 0) + 1 }), {})
    expect(counts).toEqual(want)
    expect(counts['사람 검토']).toBeGreaterThanOrEqual(200)   // 11/22까지 사람이 검토한 판정이 사라지지 않았는지(처음 245)
    // 새 도구('사람 검토 전')라도 판정 줄은 사람이 따로 검수할 수 있다(12/12 #60: unslop-ui 판정 9쌍은 검수, 디자인 비교 줄은 남아 표시 유지)
    // → 새 도구 판정은 직접 시험이 없고, 한 쌍씩 파일의 상태와 같아야 한다(검수 안 한 줄은 AI 추정)
    const fileState = new Map(compat.pairs.map(p => [[p.a, p.b].sort().join('|'), RS[p.review_state || 'ai_estimate']]))
    const freshPairs = [...seen.values()].filter(p => fresh.has(p.a) || fresh.has(p.b))
    expect(freshPairs.every(p => p.review !== '직접 시험' && p.review === fileState.get([p.a, p.b].sort().join('|')))).toBe(true)
  })

  it('저장된 판정에는 이유·출처·확인일이 붙음', async () => {
    const [p] = await judgeBox(['superpowers', 'ecc'])
    expect(p.reason).toBeTruthy()
    expect(p.sources.length).toBeGreaterThan(0)
    expect(p.judged_at).toBe('2026-10-19')
    const rec = await getRecommend(['superpowers', 'ecc'], { work: '', shell: '' })
    expect(rec.remove[0].reason).toBeTruthy()
  })

  it('도구 설명(영어 원문)이 비어 있지 않음', async () => {
    const tools = await getTools()
    expect(tools.filter(t => !t.desc_en)).toHaveLength(0)
  })
})

describe('12/8 검수 반영: 설치하는 법·토큰 기준·근거 수', () => {
  it('처음이에요 카드와 추천받기 결과에 나올 수 있는 도구는 모두 설치하는 법이 있고, 원문 주소가 그 도구 저장소다', async () => {
    const { getStarters, getSituations, installOf, PRIORITY_LABEL } = await import('./api.js')
    const ids = new Set()
    const st = await getStarters()
    ;[...st.tools, ...st.design].forEach(t => ids.add(t.id))
    // GuidePage recommend()와 같은 고르기: 중요한 것 기준 줄이 있으면 그 도구, 없으면 '추가' 규칙의 첫 도구
    for (const s of await getSituations()) {
      for (const priority of Object.keys(PRIORITY_LABEL)) {
        const c = (await getRecommend([], { work: '', shell: '', logs: '', situation: s.id, priority })).situation
        const t = c?.pick ? (c.pick.base ? null : c.pick.tools[0]) : (c?.resultType === '추가' ? c.tools[0] : null)
        if (t) ids.add(t.id)
      }
    }
    const tools = await getTools()
    for (const id of ids) {
      const ins = installOf(id)
      expect(ins, id).not.toBeNull()
      expect(ins.install.length, id).toBeGreaterThan(0)
      expect(ins.install.every(c => ['claude', 'terminal'].includes(c.where) && c.cmd), id).toBe(true)
      const repo = tools.find(t => t.id === id).repo
      expect(ins.source.startsWith(`https://github.com/${repo}`), id).toBe(true)
    }
  })

  it('설치하는 법이 있는 도구는 모두 원문 주소가 그 도구 저장소이고, 명령마다 입력할 곳이 있다(12/20 28개 추가)', async () => {
    const { installOf } = await import('./api.js')
    const tools = await getTools()
    const withIns = tools.filter(t => installOf(t.id))
    expect(withIns.length).toBeGreaterThanOrEqual(43)
    for (const t of withIns) {
      const ins = installOf(t.id)
      expect(ins.source.toLowerCase().startsWith(`https://github.com/${t.repo}`.toLowerCase()), t.id).toBe(true)
      expect(ins.install.every(c => ['claude', 'terminal'].includes(c.where) && c.cmd), t.id).toBe(true)
      expect(ins.checked_at, t.id).toMatch(/^2026-\d\d-\d\d$/)
    }
  })

  it('토큰 숫자는 빈 대화의 %가 아니라 잰 도구들 사이의 순서로 보여 준다(빈 대화 크기는 앱·터미널마다 달라서, 12/13)', async () => {
    const { tokenRank } = await import('./api.js')
    const measured = (await getTools()).map(t => t.tokens).filter(x => x != null)
    expect(tokenRank(Math.max(...measured))).toBe(`잰 도구 ${measured.length}개 중 가장 많아요`)
    const second = [...measured].sort((a, b) => b - a)[1]
    expect(tokenRank(second)).toBe(`잰 도구 ${measured.length}개 중 2번째로 많아요`)
    expect(tokenRank(null)).toBe('')
    expect(tokenRank(0)).toBe('')
  })

  it('훅·MCP가 있는 도구는 분야와 상관없이 "일하는 동안 더 들 수 있어요"를 붙인다(토큰 분야는 원래 문장, 12/13)', async () => {
    const { workCostNote, workHookCount } = await import('./api.js')
    const tools = await getTools()
    expect(workHookCount({ hooks_total: 1, hook_events: { SessionStart: 1 } })).toBe(0)
    expect(workHookCount({ hooks_total: 3, hook_events: { SessionStart: 1, PreToolUse: 2 } })).toBe(2)
    for (const t of tools) {
      const sc = t.scope || {}
      const extra = workHookCount(sc) > 0 || (sc.mcp || 0) > 0
      const note = workCostNote(t)
      if (t.tokens == null) { expect(note, t.id).toBe(''); continue }
      if (t.category === 2) expect(note, t.id).toContain('줄이거나 늘리는 양은 이것과 따로')
      else if (extra) expect(note, t.id).toContain('일하는 동안')
      else expect(note, t.id).toBe('')
    }
    expect(workCostNote(tools.find(t => t.id === 'superpowers'))).toBe('')   // 훅이 SessionStart 하나뿐
    expect(workCostNote(tools.find(t => t.id === 'impeccable'))).toContain('훅이 있어서')
  })

  it('전체 근거 수(직접 시험·사람 검토·AI 추정)를 더하면 판정 쌍 수와 같다', async () => {
    const { evidenceTotals } = await import('./api.js')
    const ev = evidenceTotals()
    const { pairs } = _internal.getLocalData()
    expect(ev.total).toBe(pairs.length)
    expect(ev.tested + ev.human_review + ev.ai_estimate).toBe(ev.total)
  })
})

describe('12/8 상황따라 아랫줄: 고르는 법·켜 두는 토큰', () => {
  it('고르는 법(picks)은 상황따라·겹침 판정(12/19부터 겹침도)이고 윗줄이 있는 쌍에만 있고, 윗줄에 "하나를 고르면 돼요" 같은 빈 문장이 남지 않는다', async () => {
    const easy = (await import('./data/reasons_easy.json')).default
    const { pairs } = _internal.getLocalData()
    const rel = Object.fromEntries(pairs.map(p => [[p.a, p.b].sort().join('|'), p.relation]))
    const keys = Object.keys(easy.picks)
    expect(keys.length).toBeGreaterThan(0)
    for (const k of keys) {
      expect(['situational', 'overlap'], k).toContain(rel[k])
      expect(easy.reasons[k], k).toBeTruthy()
      expect(easy.reasons[k], k).not.toMatch(/하나(를)? 고르면 돼요|어느 쪽을 쓸지 하나/)
      expect(easy.picks[k].length, k).toBeLessThanOrEqual(80)
    }
  })

  it('켜 두는 토큰 줄: 더 가벼운 쪽 / 둘 다 적음(빈 대화의 5% 아래) / 못 잰 도구는 안 보여 줌', async () => {
    const { weightLine } = await import('./api.js')
    expect(weightLine('ecc', 'impeccable')).toBe('처음 읽는 토큰은 impeccable(약 662토큰)이 ECC(약 17,491토큰)보다 적어요.')
    expect(weightLine('ecc', 'superpowers')).toMatch(/superpowers\(약 2,185토큰\)가 ECC/)   // 괄호 뒤 조사는 이름에 맞춤
    expect(weightLine('rtk', 'headroom')).toMatch(/^처음 읽는 토큰이 둘 다 적어서\(각각 1,642토큰 아래/)
    expect(weightLine('superpowers', 'planning-with-files')).not.toContain('가벼워요')
    expect(weightLine('context-mode', 'claude-mem')).not.toContain('빠진 숫자')   // 단서는 목록마다 한 번만(줄마다 X)
    expect(weightLine('ecc', 'ccusage')).toBe('')   // ccusage는 실행형이라 못 잼
    expect(weightLine('ecc', 'no-such-tool')).toBe('')
  })
})

describe('12/19 도구 상세: Claude만 쓸 때보다·기본 기능과 비교', () => {
  it('모든 도구에 "Claude만 쓸 때보다" 한 줄이 있고, 시험 줄·특징이 없는 도구는 문서 비교가 있어 "아직 시험하지 않았어요"가 안 나온다', async () => {
    const { tools } = _internal.getLocalData()
    for (const t of tools) {
      const tool = await getTool(t.id)
      expect(tool.vs_base?.gain, t.id).toBeTruthy()
      expect(tool.vs_base.gain, t.id).not.toMatch(/—/)
      if ((tool.situations || []).length === 0 && !tool.traits) {
        const c = tool.vs_base.compare
        expect(c && c.base && c.adds && c.cost, `${t.id} 문서 비교`).toBeTruthy()
      }
    }
  })
})

describe('12/19 허준서 검수: 라이선스·처음이에요·판정 모순', () => {
  it('GitHub가 못 알아본 라이선스 값(NOASSERTION 등)을 화면에 그대로 내보내지 않고, 직접 확인한 값과 뜻을 쓴다', async () => {
    const tools = await getTools()
    expect(tools.filter(t => /NOASSERTION|^Other$|^NONE$/.test(t.license || '')).map(t => t.id)).toEqual([])
    const byId = Object.fromEntries(tools.map(t => [t.id, t]))
    expect(byId['context-mode'].license).toBe('Elastic-2.0')
    expect(byId.serena.license).toMatch(/^GPL-3\.0/)
    expect(byId['context-mode'].license_note && byId.serena.license_note).toBeTruthy()
  })

  it('처음이에요에는 결과가 기본 기능보다 낮았던 도구를 넣지 않고, 모든 줄이 같은 "써 본 일" 모양이다', async () => {
    const { getStarters } = await import('./api.js')
    const { tools } = await getStarters()
    expect(tools.map(t => t.id)).not.toContain('pm-skills')
    for (const t of tools) for (const u of t.uses) {
      expect(u.result, t.id).not.toMatch(/낮았|^시험:|^\d+\/\d+/)
      expect(u.label, t.id).toBeTruthy()
    }
  })

  it('디자인 도구 판정의 쉬운 한 줄이 직접 시험한 다듬기 결과(tool_traits)와 반대로 말하지 않는다', async () => {
    const pairs = await judgeBox(['ui-ux-pro-max-skill', 'unslop-ui', 'impeccable'])
    const p = pairs.find(x => [x.a, x.b].sort().join('|') === 'ui-ux-pro-max-skill|unslop-ui')
    expect(p.relation).toBe('situational')   // 둘 다 이미 만든 화면을 다듬음(시험 8: 6·6 / 6·5)
    const { easyReason } = await import('./components/Reason.jsx')
    const q = pairs.find(x => [x.a, x.b].sort().join('|') === 'impeccable|ui-ux-pro-max-skill')
    expect(easyReason(q)).not.toMatch(/다듬을 땐 impeccable/)
  })
})

describe('12/19 다시 보기: 허준서 검수와 비슷한 문제', () => {
  it('규칙(결과가 먼저)과 어긋난 고르기를 고쳤다: 기획서 아끼기·빨리, 함수 찾기 빨리는 기본 기능', async () => {
    const { otherPicks } = await import('./api.js')
    expect(otherPicks('prd', 'accurate').flatMap(o => o.tools)).not.toContain('pm-skills')
    expect(otherPicks('code-find', 'accurate').filter(o => o.priority === 'fast')).toEqual([])
  })

  it('처음이에요: 나은 점이 없는 줄(사이트 원인 찾기 결과 품질)은 빼고, caveman에는 큰 JSON 주의를 붙인다', async () => {
    const { getStarters } = await import('./api.js')
    const { tools } = await getStarters()
    expect(tools.map(t => t.id)).not.toContain('chrome-devtools-mcp')
    const cave = tools.find(t => t.id === 'caveman')
    expect(cave.uses[0].cost).toMatch(/JSON/)
  })

  it('조사를 이름 받침에 맞춰 붙인다', async () => {
    const { josa, joinJosa } = await import('./josa.js')
    expect(josa('빨리 끝내기', '이')).toBe('빨리 끝내기가')
    expect(josa('결과 품질', '이')).toBe('결과 품질이')
    expect(josa('context7', '와')).toBe('context7과')
    expect(josa('ECC', '와')).toBe('ECC와')
    expect(josa('Understand-Anything', '와')).toBe('Understand-Anything과')
    expect(josa('impeccable', '와')).toBe('impeccable과')
    expect(josa('superpowers', '와')).toBe('superpowers와')
    expect(joinJosa(['ECC', 'headroom'], '와')).toBe('ECC, headroom과')
  })

  it("'일부 겹쳐요' 쌍의 문장이 '같은 일을 해요'·'안 켜도 돼요'처럼 겹쳐요 판정처럼 말하지 않는다", async () => {
    const easy = (await import('./data/reasons_easy.json')).default
    const { pairs } = _internal.getLocalData()
    const rel = Object.fromEntries(pairs.map(p => [[p.a, p.b].sort().join('|'), p.relation]))
    for (const [k, v] of Object.entries(easy.picks)) if (rel[k] === 'situational') expect(v, k).not.toMatch(/안 켜도 돼요/)
    for (const [k, v] of Object.entries(easy.reasons)) if (rel[k] === 'situational') expect(v, k).not.toMatch(/같은 일을 해요/)
  })

  it('토큰 순위는 아래쪽 절반이면 적은 쪽에서 센다', async () => {
    const { tokenRank } = await import('./api.js')
    expect(tokenRank(21)).toMatch(/적은 쪽에서/)
    expect(tokenRank(17491)).toMatch(/가장 많아요|번째로 많아요/)
  })

  it("시험에서 차이가 거의 없던 rtk는 도구함 결과에서 '더해 보세요'라고 하지 않는다", async () => {
    const rec = await getRecommend(['superpowers'], { work: '', shell: '', logs: '' })
    const rtk = rec.add.find(x => x.tool === 'rtk')
    expect(rtk.verdict).toBe('시험에서 차이가 거의 없었어요')
  })

  it("AI가 '안 겹쳐요'라고 했다가 팀원이 고친 쌍 수를 센다(158쌍 문장이 전부인 것처럼 말하지 않게)", async () => {
    const { aiNoneFixedCount } = await import('./api.js')
    expect(aiNoneFixedCount()).toBeGreaterThan(0)
  })
})
