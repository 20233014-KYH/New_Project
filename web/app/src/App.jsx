import { useEffect, useRef } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Nav from './components/Nav'
import ServerBanner from './components/ServerBanner'
import Footer from './components/Footer'
import GuidePage from './pages/GuidePage.jsx'
import HomePage from './pages/HomePage'
import StartPage from './pages/StartPage'
import FindPage from './pages/FindPage'
import ToolPage from './pages/ToolPage'
import BoxPage from './pages/BoxPage'
import AskSituationPage from './pages/AskSituationPage'
import AskPriorityPage from './pages/AskPriorityPage'
import Ask1Page from './pages/Ask1Page'
import Ask2Page from './pages/Ask2Page'
import ResultPage from './pages/ResultPage'
import HelpPage from './pages/HelpPage'

// 화면이 바뀌면 맨 위로 올리고, 탭 제목을 바꾸고, 새 화면 제목(h1)으로 초점을 옮긴다(12/19 다시 보기:
// 전엔 화면을 바꿔도 아래쪽에 머물고, 화면 읽기 프로그램은 새 화면이 열린 걸 알 수 없었음). 처음 열 때는 초점을 옮기지 않는다
const TITLES = [[/^\/start/, '처음이에요'], [/^\/guide/, '추천받기'], [/^\/(box|browse)/, '둘러보기·도구함'], [/^\/find/, '도구 찾기'],
  [/^\/tool\//, '도구 자세히'], [/^\/ask\//, '질문'], [/^\/result/, '도구함 결과'], [/^\/help/, '용어 풀이']]
function RouteChange() {
  const { pathname } = useLocation()
  const prev = useRef(pathname)   // 처음 열 때는 건너뜀(개발 모드 StrictMode가 효과를 두 번 돌려도 같은 주소라 건너뜀)
  useEffect(() => {
    const t = TITLES.find(([re]) => re.test(pathname))
    document.title = t ? `${t[1]} · 툴핏` : '툴핏 (ToolFit)'
    if (prev.current === pathname) return
    prev.current = pathname
    window.scrollTo(0, 0)
    let tries = 0
    const timer = setInterval(() => {   // 도구 화면처럼 자료를 불러온 뒤 제목이 생기는 화면이 있어서 잠깐 기다린다
      const h = document.querySelector('main h1')
      if (h || ++tries > 20) {
        clearInterval(timer)
        if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }) }
      }
    }, 50)
    return () => clearInterval(timer)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <RouteChange />
      <ServerBanner />
      <Nav />
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/guide" element={<GuidePage />} />
        <Route path="/start" element={<StartPage />} />
        {/* 둘러보기는 도구함 화면 아래로 합침(11/30 형원). 예전 주소 /browse/3 은 그 분야를 펴서 보여 줌 */}
        <Route path="/browse/:categoryId" element={<BoxPage />} />
        <Route path="/find" element={<FindPage />} />
        <Route path="/tool/:id" element={<ToolPage />} />
        <Route path="/box" element={<BoxPage />} />
        <Route path="/ask/situation" element={<AskSituationPage />} />
        <Route path="/ask/priority" element={<AskPriorityPage />} />
        <Route path="/ask/1" element={<Ask1Page />} />
        <Route path="/ask/2" element={<Ask2Page />} />
        <Route path="/result" element={<ResultPage />} />
        <Route path="/help" element={<HelpPage />} />
      </Routes>
      <Footer />
    </BrowserRouter>
  )
}
