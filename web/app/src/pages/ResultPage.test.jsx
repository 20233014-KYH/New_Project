import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ResultPage from './ResultPage.jsx'

// 12/20: 도구함에 있는 도구와 겹치는 도구를 추천하면 상황 카드가 byId를 못 찾아 결과 화면 전체가 하얗게 비었음.
// 도구함 4개 + '사용 한도가 자꾸 바닥나요' + 토큰 아끼기 = 실제로 깨졌던 조합
describe('결과 화면', () => {
  beforeEach(() => {
    sessionStorage.setItem('inv-box', JSON.stringify(['superpowers', 'ecc', 'caveman', 'context-mode']))
    sessionStorage.setItem('inv-ans', JSON.stringify({ goal: 'save-limit', situation: '', priority: 'save', work: 'feature', shell: 'bash' }))
  })
  afterEach(() => sessionStorage.clear())

  it('추천 도구가 도구함 도구와 겹쳐도 화면이 깨지지 않고 겹친다고 알려 준다', async () => {
    render(<MemoryRouter><ResultPage /></MemoryRouter>)
    await screen.findByText(/이 목적이라면/)
    await waitFor(() => expect(document.body.textContent).toMatch(/도구함의 .+(겹쳐요|기능이 일부 겹쳐요)/))
  })
})
