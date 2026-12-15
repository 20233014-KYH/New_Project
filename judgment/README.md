# judgment/ — 겹침 판정의 근거

**담당:** 김용현(판정 검수) · 노형원(직접 시험)

| 폴더·파일 | 내용 |
|---|---|
| `experiments/` | 직접 켜서 돌려 본 시험 기록 (날짜별). 예: superpowers×ECC는 결과가 같고 토큰 약 1.9배 |
| `review/` | 사람 검수 기록. `검토대기.csv`는 AI 초안 중 사람이 아직 안 본 줄을 모아 두는 곳 |
| `new-tools/` | 새로 넣은 도구마다 잰 토큰, AI 판정 원본, 카탈로그에 넣은 줄 ([new-tools/README.md](new-tools/README.md)) |
| `recommendation/` | 상황별 추천 규칙과 질문 (v0 → v1) |
| `2026-11-21-cross-ai/` | 다른 분야끼리 540쌍 AI 판정과 검수표 |
| `2026-12-08-situational-guide/` | 상황따라 쌍에 '어느 쪽을 켜면 되는지' 한 줄을 넣은 스크립트 |

규칙
- 근거마다 종류를 붙여요: **직접 시험**(우리가 돌려 봄) / **사람 검토**(문서를 읽고 사람이 확인) / **AI 추정**
- 분석 안 한 조합은 "안전"이 아니라 **"확인된 정보 없음"**이에요.
- 기준은 [docs/judgment-criteria.md](../docs/judgment-criteria.md)를 따라요.
