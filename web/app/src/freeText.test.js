// 추천받기 '기타: 직접 적기' 공개 사이트용 Vercel 함수(api/guide-free-text.js) 시험.
// 키를 지운 채로 돌려서 실제 AI는 부르지 않는다(요금이 생기지 않게). AI 답은 꾸민 값으로 거르기만 확인
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAX_CHARS, AI_MAX_TOKENS, buildSystem, readingSchema, cleanReading, readMessage, takeSlot } from '../api/_freetext.js'
import handler from '../api/guide-free-text.js'
import { CATEGORIES, parseRules, situationOptions } from './rules.js'
import { getSituations, freeTextStatus } from './api.js'

const sits = situationOptions(parseRules(readFileSync(join(process.cwd(), 'src/data/situation_rules.csv'), 'utf8')))

function call(method, body) {
  const res = { code: 0, body: null, status(c) { this.code = c; return this }, json(b) { this.body = b; return this } }
  return handler({ method, body, headers: {} }, res).then(() => res)
}

describe('직접 적기 Vercel 함수', () => {
  let saved
  beforeEach(() => { saved = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY })
  afterEach(() => { if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved })

  it('함수가 읽는 할 일 목록은 화면의 4번 질문 보기와 같다', async () => {
    expect(sits).toEqual(await getSituations())
  })

  it('키가 없으면 꺼져 있고(칸 숨김), 글을 보내도 AI를 부르지 않는다', async () => {
    expect((await call('GET')).body).toEqual({ enabled: false, maxChars: MAX_CHARS })
    const r = await call('POST', { text: '이틀짜리 해커톤에서 쇼핑몰 화면을 만들어요' })
    expect(r.code).toBe(503)
  })

  it('빈 글·너무 긴 글은 AI를 부르기 전에 막는다', async () => {
    expect((await call('POST', { text: '  ' })).code).toBe(400)
    const long = await call('POST', { text: '가'.repeat(MAX_CHARS + 1) })
    expect(long.code).toBe(400)
    expect(long.body.message).toContain(`${MAX_CHARS}자`)
  })

  it('보기에 없는 값은 버리고 고른 할 일의 분야를 더한다', () => {
    const s = sits[0]
    const r = cleanReading({ period: 'short', fields: [99, 1], token: 'very-tight', situations: [s.id, '지어낸-상황', s.id], understood_ko: '이해했어요.', off_topic: false }, CATEGORIES, sits)
    expect(r).toMatchObject({ period: 'short', token: '', situations: [s.id], offTopic: false })
    expect(r.fields).toEqual([...new Set([1, s.category])].sort((a, b) => a - b))
  })

  it('형식을 어긴 빈 값이나 상관없는 글이면 답을 비운다', () => {
    expect(cleanReading({ period: null, fields: null, token: null, situations: null, understood_ko: null, off_topic: false }, CATEGORIES, sits))
      .toEqual({ period: '', fields: [], token: '', situations: [], understood: '', offTopic: false })
    expect(cleanReading({ period: 'long', fields: [1], token: 'tight', situations: [sits[0].id], understood_ko: '요리', off_topic: true }, CATEGORIES, sits))
      .toMatchObject({ fields: [], situations: [], offTopic: true })
  })

  it('AI 답이 한도에서 잘렸거나 거절했으면 읽지 않고 실패로 돌린다(12/15)', () => {
    const ok = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"period":"short"}' }] }
    expect(readMessage(ok)).toEqual({ period: 'short' })
    expect(() => readMessage({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"period":"sh' }] })).toThrow('max_tokens')
    expect(() => readMessage({ stop_reason: 'refusal', content: [] })).toThrow('refusal')
    expect(() => readMessage({ stop_reason: 'end_turn', content: [] })).toThrow()
    // 생각한 양도 한도에 들어가므로 예전 1024보다 넉넉해야 한다
    expect(AI_MAX_TOKENS).toBeGreaterThanOrEqual(4000)
  })

  it('지시문과 답 모양에 화면의 분야·할 일이 모두 들어간다', () => {
    const sys = buildSystem(CATEGORIES, sits)
    sits.forEach(s => expect(sys).toContain(`${s.id}: ${s.label}`))
    CATEGORIES.forEach(c => expect(sys).toContain(`${c.id}: ${c.name}`))
    expect(readingSchema(CATEGORIES, sits).properties.situations.items.enum).toEqual([...new Set(sits.map(s => s.id))])
  })

  it('3번 답에 빨리 끝내기(fast)·실수로 망가뜨리지 않기(safe)가 있다(12/18)', () => {
    const sys = buildSystem(CATEGORIES, sits)
    expect(sys).toContain('- fast:')
    expect(sys).toContain('- safe:')
    expect(readingSchema(CATEGORIES, sits).properties.token.enum).toEqual(expect.arrayContaining(['fast', 'safe']))
    for (const token of ['fast', 'safe']) {
      expect(cleanReading({ period: '', fields: [], token, situations: [], understood_ko: '', off_topic: false }, CATEGORIES, sits).token).toBe(token)
    }
  })

  it('한 사람이 10분에 10번을 넘으면 막고, 10분이 지나면 다시 된다', () => {
    const t0 = 1_000_000
    for (let i = 0; i < 10; i++) expect(takeSlot('1.2.3.4', t0 + i)).toBe(true)
    expect(takeSlot('1.2.3.4', t0 + 20)).toBe(false)
    expect(takeSlot('5.6.7.8', t0 + 20)).toBe(true)
    expect(takeSlot('1.2.3.4', t0 + 10 * 60 * 1000 + 30)).toBe(true)
  })

  it('화면: 함수나 서버에 닿지 않으면 칸을 숨긴다', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('닿지 않음'))
    expect(await freeTextStatus()).toEqual({ enabled: false })
    spy.mockRestore()
  })
})
