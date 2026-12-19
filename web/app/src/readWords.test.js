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
    expect(r.understood).toContain("'이틀'")   // 기간을 바로 말한 낱말을 먼저 봄(#62 리뷰)
    expect(r.understood).toContain('토큰을 아끼고 싶어요')   // 12/19 재검수: 3번 버튼 글과 같게(전에는 '토큰이 자주 바닥나요')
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

  // 12/18 3번 질문에 '빨리 끝내기'·'실수로 망가뜨리지 않기'를 더함
  it('일을 빨리 끝내고 싶다는 말은 fast, 망가뜨리면 안 된다는 말은 safe로 읽는다', async () => {
    const sits = await getSituations(), cats = await getCategories()
    const fast = readWords('남이 만든 큰 코드에서 결제 기능이 어디 있는지 빨리 찾고 싶어요', sits, cats)
    expect(fast.token).toBe('fast')
    expect(fast.situations).toContain('code-find')
    expect(readWords('회사 코드에서 기능 찾는 게 너무 오래 걸려요', sits, cats).token).toBe('fast')
    const safe = readWords('회사 DB에 어떤 테이블이 있는지 물어보고 싶어요. 실수로 지우면 안 돼요', sits, cats)
    expect(safe.token).toBe('safe')
    expect(safe.situations).toContain('db-ask')
  })

  it('"토큰이 빨리 줄어요"는 빨리 끝내기가 아니고, 토큰이 바닥난다는 말이 있으면 그걸 먼저 본다', async () => {
    const sits = await getSituations(), cats = await getCategories()
    expect(readWords('로그가 길어서 토큰이 빨리 줄어요', sits, cats).token).not.toBe('fast')
    expect(readWords('화면을 빨리 만들어야 해요. 토큰이 자주 바닥나요', sits, cats).token).toBe('tight')
  })

  it('"토큰은 상관없고 빨리 끝내고 싶어요"는 토큰 분야를 켜지 않는다', async () => {
    const r = readWords('토큰은 상관없고 화면을 빨리 끝내고 싶어요', await getSituations(), await getCategories())
    expect(r.token).toBe('fast')
    expect(r.fields).not.toContain(2)
  })

  // 12/13 김용현 #62 리뷰에서 잘못 고른 글 3개
  it('"토큰이 넉넉해요"는 토큰 분야를 켜지 않는다', async () => {
    const r = readWords('토큰이 넉넉해요. 쇼핑몰 화면을 만들어요', await getSituations(), await getCategories())
    expect(r.token).toBe('plenty')
    expect(r.fields).toEqual([4])
  })

  it('"시간이 부족해요"는 토큰이 아니라 기간으로 읽는다', async () => {
    const r = readWords('시간이 부족해요. 웹 서버를 만들어요', await getSituations(), await getCategories())
    expect(r.token).toBe('')
    expect(r.period).toBe('short')
    expect(r.fields).toEqual(expect.arrayContaining([4, 5]))
    expect(r.fields).not.toContain(2)
  })

  it('"과제로 몇 주 동안"은 기간을 바로 말한 "몇 주"를 먼저 본다', async () => {
    const r = readWords('과제로 몇 주 동안 앱을 만들어요', await getSituations(), await getCategories())
    expect(r.period).toBe('long')
  })

  it('토큰을 뜻하는 말 가까이의 "부족"·"아껴"는 토큰이 바닥나는 걸로 읽는다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    expect(readWords('토큰이 자꾸 부족해요', sits, cats).token).toBe('tight')
    expect(readWords('사용량을 최대한 아껴야 해요', sits, cats).token).toBe('tight')
    expect(readWords('여유 시간에 만드는 앱이에요', sits, cats).token).toBe('')
  })

  // 12/16 김용현 #75 리뷰
  it('토큰이 많이 든다·줄이고 싶다는 글은 토큰 분야를 켜고 아끼는 쪽으로 읽는다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    for (const text of ['토큰이 너무 많이 들어요', '토큰을 줄이고 싶어요', '토큰을 덜 쓰고 싶어요', '토큰 낭비가 심해요']) {
      const r = readWords(text, sits, cats)
      expect(r.fields, text).toContain(2)
      expect(r.token, text).toBe('tight')
    }
    expect(readWords('토큰 얘기는 처음 들어요. 웹을 만들어요', sits, cats).fields).toEqual([2, 4])
  })

  it('부족·여유는 같은 문장 안에서만 토큰과 묶고, "한도"만으로는 바닥난다고 읽지 않는다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    const r = readWords('시간이 부족해요. 토큰은 넉넉해요', sits, cats)
    expect(r.token).toBe('plenty')
    expect(r.period).toBe('short')
    expect(r.fields).not.toContain(2)
    expect(readWords('토큰 한도는 여유 있어요', sits, cats).token).toBe('plenty')
    expect(readWords('토큰보다 설치가 간단한 게 중요해요', sits, cats).fields).not.toContain(2)
  })

  it('"몇 주"·"몇 달"은 "주말"·"하루"보다 먼저 본다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    expect(readWords('주말마다 몇 달째 만드는 앱이에요', sits, cats).period).toBe('long')
    expect(readWords('하루에 한 시간씩 몇 주 동안 만들어요', sits, cats).period).toBe('long')
    expect(readWords('주말 해커톤에 나가요', sits, cats).period).toBe('short')
  })

  // 12/19 재검수
  it('넉넉·여유가 부정되면 아끼기로 읽는다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    for (const text of ['토큰은 넉넉하지 않아요', '토큰이 여유가 없어요', '토큰 한도가 넉넉하지 않아요']) {
      const r = readWords(text, sits, cats)
      expect(r.token, text).toBe('tight')
      expect(r.fields, text).toContain(2)
    }
    const r = readWords('48시간 해커톤에서 혼자 쇼핑몰 화면이랑 결제 테스트까지 만들어야 해요. 토큰은 넉넉하지 않아요', sits, cats)
    expect(r.token).not.toBe('plenty')
    expect(r.token).toBe('tight')
    expect(r.period).toBe('short')
  })

  it('바로 부정된 낱말은 세지 않고, 고장 났다는 말은 그대로 센다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    expect(readWords('MCP를 안 쓰는데 토큰이 빨리 줄어요', sits, cats).situations).not.toContain('big-tool-output')
    expect(readWords('DB는 안 써요', sits, cats).situations).not.toContain('db-ask')
    expect(readWords('DB는 안 써요', sits, cats).fields).not.toContain(5)
    expect(readWords('보안은 신경 안 써도 돼요', sits, cats).situations).not.toContain('security')
    expect(readWords('사용량은 상관없고', sits, cats).situations).not.toContain('usage-view')
    expect(readWords('배포된 사이트가 안 열려요', sits, cats).situations).toContain('site-debug')
    expect(readWords('DB 연결이 안 돼요', sits, cats).situations).toContain('db-ask')
    expect(readWords('테스트가 통과하지 않아요', sits, cats).fields).toContain(6)
  })

  it('다른 말 속에 든 낱말은 세지 않는다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    const none = { '자료구조 과제예요': 'code-flow', '자바 프로그램 과제': 'long-output', '블로그': 'long-output', '로그인 기능': 'long-output',
      '카탈로그': 'long-output', 'feedback': 'db-ask', 'HTML 테이블': 'db-ask', '위치 기반 앱': 'code-find' }
    for (const [text, sit] of Object.entries(none)) expect(readWords(text, sits, cats).situations, text).not.toContain(sit)
    for (const text of ['next.js build 에러', 'linux 서버', '웹 크롤러', '페이지가 느려요']) expect(readWords(text, sits, cats).fields, text).not.toContain(4)
    expect(readWords('feedback', sits, cats).fields).not.toContain(5)
    // 진짜 낱말은 그대로 센다
    expect(readWords('에러 로그가 너무 길어요', sits, cats).situations).toContain('long-output')
    expect(readWords('MongoDB 테이블을 봐요', sits, cats).situations).toContain('db-ask')
    expect(readWords('UI를 다듬고 싶어요', sits, cats).fields).toContain(4)
    expect(readWords('코드 구조가 어떻게 돌아가는지 알고 싶어요', sits, cats).situations).toContain('code-flow')
  })

  it('"빨리 쓰"·"빨리 하"·"빠르게 만들"·"서둘러"는 빨리 끝내기, "토큰이 빠르게 줄어요"는 아니다', async () => {
    const cats = await getCategories(), sits = await getSituations()
    for (const text of ['기획서를 빨리 쓰고 싶어요', '빨리 하고 싶어요', '빠르게 만들어야 해요', '서둘러 끝내야 해요']) {
      expect(readWords(text, sits, cats).token, text).toBe('fast')
    }
    expect(readWords('토큰이 빠르게 줄어요', sits, cats).token).not.toBe('fast')
  })

  it('이유 한 줄은 같은 낱말 묶음을 한 번만, 버튼과 같은 글로, 잘리지 않은 말로 적는다', async () => {
    const cats = (await getCategories()).map(c => c.id === 2 ? { ...c, name: '토큰 아끼기·긴 대화 이어 가기' } : c)
    const r = readWords('토큰이 너무 많이 들어요', await getSituations(), cats)
    expect(r.understood).toBe("'토큰'·'많이 들어요' → 토큰을 아끼고 싶어요 / 토큰 아끼기·긴 대화 이어 가기")
    expect(readWords('토큰은 넉넉하지 않아요', await getSituations(), cats).understood).toContain("'넉넉하지 않아요'")
  })
  it('12/19 재검수: "토큰이 빨리 줄어요"도 아끼고 싶은 것으로 읽고, 찾은 낱말은 쓴 그대로 보여 준다', async () => {
    const sits = await getSituations(), cats = await getCategories()
    expect(readWords('로그 때문에 토큰이 빨리 줄어요', sits, cats).token).toBe('tight')
    expect(readWords('토큰이 부족하지 않아요. 결과가 좋은 게 중요해요', sits, cats).token).not.toBe('tight')   // 부정은 아끼기로 읽지 않음
    expect(readWords('토큰이 모자라서 일을 못 해요', sits, cats).token).toBe('tight')   // '못 해요'는 부족을 부정하는 말이 아님
    expect(readWords('회사 DB에 어떤 테이블이 있는지 물어보고 싶어요', sits, cats).understood).toContain("'DB'")
  })
})
