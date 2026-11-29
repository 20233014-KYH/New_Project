# 새로 넣은 도구 기록

`data/update/new_tool.py`(와 디자인 도구면 `design_compare.py`)가 도구마다 남기는 기록이에요. 순서는 `data/update/새도구-넣기.md`.

| 파일 | 내용 |
|---|---|
| `<id>/measure.json` | 켜 두면 드는 토큰(빈 세션·도구 각 2번 잰 값), 받은 버전·커밋, 설치 형태, 훅·MCP 명령, 기능 목록, 역할 범위 |
| `<id>/batch.json` | 판정자에게 준 입력(기존 판정 때와 같은 모양: 도구 정보 + 기능 목록 + 비슷한 기능 후보) |
| `<id>/judge.json` | 두 판정자의 원래 답, 합친 판정, 한국어 소개 초안 |
| `<id>/entry.json` | 카탈로그에 넣은 줄 |
| `<id>/design.json`, `d3_call_r1.png` | (디자인 도구) 기준점 비교 결과와 새 랜딩 페이지 화면 |
| `_design_calibration.json` | AI가 형원 순위(기준 화면 4장)를 맞추는지 본 보정 기록 |

## 1차 (2026-11-29)
| 도구 | 분야 | 켜 두면 드는 토큰 | 판정 | 판정자 |
|---|---|---|---|---|
| floorplan (haydenschmitty/floorplan) | 코드 이해·검색 | 305 | 36쌍: 상황따라 7 · 관계 없음 29 | Claude sonnet + Claude haiku(Codex 한도) |
| unslop-ui (felipebasurto/unslop-ui) | 디자인·프론트엔드 | 259 | 37쌍: 상황따라 6 · 관계 없음 31 | Claude sonnet + Claude haiku(Codex 한도) |

- 두 도구 모두 훅·MCP 명령이 없어서 바로 쟀어요.
- unslop-ui 디자인 비교: 다듬기 정답 결함 7개 중 6 · 5개(그냥 부탁해도 알아서 쓰임). 새 페이지는 AI가 형원 순위를 못 맞춰(두 번 시도 모두) 사람이 가리고 볼 예정.
- 검토 대기 23줄(`judgment/review/검토대기.csv`): 판정 20 · 소개 2 · 디자인 1. 몰아서 검토하기 전까지 화면은 '새로 넣음 · 사람 검토 전'.
- Codex가 한도에 걸려서 두 번째 판정은 Claude haiku가 했어요. Codex가 풀리면 다시 돌려 교차 판정으로 바꿀 수 있어요.
