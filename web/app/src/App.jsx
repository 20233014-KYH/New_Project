import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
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

export default function App() {
  return (
    <BrowserRouter>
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
