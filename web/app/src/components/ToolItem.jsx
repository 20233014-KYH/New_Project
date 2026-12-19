import { Link } from 'react-router-dom'
import { fmt } from '../api.js'
import AddButton from './AddButton.jsx'
import { joinJosa } from '../josa.js'

// 저장소 주소(owner/name)를 사용자 말로: 앞부분은 만든 사람·팀, 뒷부분은 저장소 이름(11/30 형원 "affaan-m/ECC가 무슨 뜻인지 모르겠음")
export const owner = repo => (repo || '').split('/')[0]
export const githubUrl = repo => (repo ? `https://github.com/${repo}` : null)

// 도구 목록 한 줄(둘러보기·검색 결과 공통). 새로 넣었는지·누가 검토했는지 같은 내부 표시는 넣지 않는다(11/30 형원)
export default function ToolItem({ t, box, onToggle, catName, clash }) {
  return (
    <div className="item">
      <div>
        <Link className="i-name" to={`/tool/${t.id}`}>{t.name}</Link>
        <div className="i-desc">{t.summary_ko || t.desc_en}</div>
        <div className="i-repo">만든 사람·팀 {owner(t.repo)}{catName ? ` · ${catName}` : ''}</div>
        {clash?.length > 0 && <div className="clash">도구함의 {joinJosa(clash, '와')} 겹쳐요</div>}
      </div>
      <div className="i-tok">
        {t.tokens == null
          ? <><span className="n">—</span><small>토큰 안 잼</small></>
          : <><span className="n">+{fmt(t.tokens)}</span><small>켜 두면 드는 토큰</small>
              <div className="i-bar" style={{ width: `${Math.min(100, (t.tokens / 10000) * 100)}%` }} /></>}
      </div>
      <div className="i-meta">
        {t.stars != null && <div>GitHub 별 {fmt(t.stars)}</div>}
        {t.pushed_at && <div>최근 업데이트 {t.pushed_at.slice(0, 10)}</div>}
      </div>
      <div className="i-add">
        <AddButton id={t.id} box={box} onToggle={onToggle} />
      </div>
    </div>
  )
}
