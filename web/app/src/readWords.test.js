// 추천받기 글 입력의 낱말 읽기(AI가 꺼져 있거나 답하지 못할 때) 시험
import { describe, it, expect } from 'vitest'
import { readWords } from './readWords.js'
import { getSituations, getCategories } from './api.js'

describe('낱말 읽기', () => {
  it('입력 칸 예시 글에서 기간·토큰·분야를 고르고, 무엇을 보고 골랐는지 적는다', async () => {
    const r = readWords('이틀짜리 해커톤에서 쇼핑몰 화면을 만들어요. 토큰이 자꾸 바닥나요', await getSituations(), await getCategories())
    expect(r.period).toBe('short')
    expect(r.token).toBe('tight')
    expect(r.fields).toEqual([2, 4])
    expect(r.understood).toContain("'해커톤'")
    expect(r.understood).toContain('토큰이 자주 바닥나요')
  })

  it('할 일 낱말이 있으면 화면에 있는 할 일을 고르고 그 분야도 켠다', async () => {
    const r = readWords('몇 주 동안 이어지는 프로젝트라 앞에서 정한 걸 기억했으면 해요. DB도 다뤄요', await getSituations(), await getCategories())
    expect(r.period).toBe('long')
    expect(r.situations).toEqual(expect.arrayContaining(['multi-day', 'memory', 'db-ask']))
    expect(r.fields).toEqual(expect.arrayContaining([1, 2, 5]))
  })

  it('화면에 안 올라간 할 일은 고르지 않고, 아무 낱말도 없으면 빈 답', async () => {
    const sits = await getSituations()
    expect(sits.find(s => s.id === 'plan-new')).toBeUndefined()
    const r = readWords('안녕하세요', sits, await getCategories())
    expect(r).toEqual({ period: '', token: '', fields: [], situations: [], understood: '' })
  })
})
