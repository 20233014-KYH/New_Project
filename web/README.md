# web/ — 사이트 (https://toolfit-kr.vercel.app)

**담당:** 노형원

| 폴더 | 내용 |
|---|---|
| `app/` | 사이트 코드 (React 19 + Vite + Tailwind 4) |
| `app/src/pages/` | 화면: 홈, 처음이에요, 도구 찾기, 도구 상세, 내 도구함, 추천받기(질문·결과), 용어 풀이 |
| `app/src/data/` | 도구·판정 데이터 (서버의 `server/sample-data/`와 같은 내용) |
| `app/api/` | Vercel 함수: 추천받기 '직접 적기'에서 쓴 글을 AI가 읽고 답을 골라 줌 (`ANTHROPIC_API_KEY`가 있을 때만 켜짐) |
| `wireframe/` | 처음 화면 설계도 (10월, 기록용) |

## 실행
```bash
cd web/app
npm install
npm run dev      # http://localhost:5173
npm test         # 시험
npm run build    # 배포용 빌드
```
- 기본은 `src/data/`의 JSON을 바로 읽어요. 서버(`server/app`)에 붙이려면 `.env.example`을 `.env.local`로 복사해요.
- 배포는 Vercel이 `web/app`을 빌드해요.

`PROGRESS.md`, `cloud-task.md`는 10월 말 작업 지시·진행 기록이에요(기록용).
