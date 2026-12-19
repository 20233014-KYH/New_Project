# 판정 다시 보기: 애매했던 4쌍 + 버전 칸 (2026-12-19)

12/19 허준서 검수 뒤 비슷한 문제를 다시 볼 때, 판정이 애매하거나 근거가 틀려 보인 4쌍을 다시 판정했어요.
**12/19 밤 노형원이 추천안(A)으로 정해 화면에 반영했어요**([PR #79](https://github.com/20233014-KYH/New_Project/pull/79)). 다른 의견이 있으면 PR에 남겨 주세요.

## 어떻게 다시 쟀나
- 판정 규칙: [판정지시문](../../2026-11-21-cross-ai/판정지시문.md) 그대로(새 도구 넣을 때와 같은 규칙)
- 근거: `data/features.json`에 있는 두 도구의 **기능 목록 전체**(ECC 441개, pm-skills 103개, trailofbits 93개 등)와 설명, 켜 두면 드는 토큰
- Claude 3번을 따로 돌림(서로 결과를 보지 않음, 지금 판정도 알려 주지 않음) → 새 도구 넣을 때의 "Claude 3번 다수결"과 같은 방식
- 판정이 대는 기능 이름은 `data/features.json`에 실제로 있는지 하나씩 확인함(모두 있음)

## 결과

| 쌍 | 지금 화면 | 다시 잰 결과(3번) | 겹친다고 본 기능(양쪽 이름) |
|---|---|---|---|
| playwright-mcp × trailofbits-skills | 일부 겹쳐요(김용현 확인 10/19, "낮은 확신") | **안 겹쳐요 3번** | 없음. trailofbits 93개 중 브라우저를 열고 누르는 기능이 없어요. 이름에 chrome이 든 `chrome-mcp-troubleshooting`은 다른 브라우저 도구(Claude in Chrome) 연결 고장을 고치는 기능이에요 |
| ECC × pm-skills | 안 겹쳐요(이유: "ECC에는 PRD·전략이 없음") | **일부 겹쳐요 3번** | PRD 쓰기(`plan-prd`·`prp-prd` ↔ `create-prd`·`write-prd`), 코드 리뷰(`code-review` ↔ `code-review`), 시장·경쟁 조사(`market-research` ↔ `market-sizing`·`competitor-analysis`) 등. **지금 이유("ECC에 PRD 없음")는 기능 목록과 달라요** |
| pm-skills × superpowers | 안 겹쳐요 | **일부 겹쳐요 3번** | 새 기능 구상(`brainstorm`·`brainstorm-ideas-new` ↔ `brainstorming`), 코드 리뷰(`code-review` ↔ `requesting-code-review`). ponytail × pm-skills를 같은 코드 리뷰 이유로 '일부 겹쳐요'로 고친 것(12/5)과 기준이 같아요 |
| diagram-design × unslop-ui | 안 겹쳐요 | **안 겹쳐요 3번**(그중 2번은 확신 낮음) | 없음. 하나는 차트를 새로 그리고, 하나는 이미 있는 차트의 제목·범례·격자선을 지워요. 같이 켜면 서로 다르게 손댈 수는 있지만 시험한 적은 없어요 |

ECC × pm-skills가 '겹쳐요'가 아니라 '일부 겹쳐요'인 이유: 겹치는 기능은 많지만, ECC는 언어별 규칙·리뷰·학습이, pm-skills는 인터뷰·가정 검증·전략 틀·OKR 같은 제품 기획이 중심이라 도구 전체가 같은 일을 하지는 않아요(3번 모두 같은 이유).

## 버전 칸 (caveman, superpowers)
- 도구 화면의 "우리가 확인한 버전"은 **토큰을 잰 버전**이에요: caveman v4.0.1, superpowers v7.0.0 ([다시 잰 기록](../2026-11-21-remeasure/measured.csv)).
- 같이 켜기 시험(11/21)은 그날 최신판인 caveman 4.1.0 + superpowers 7.0.2로 했어요([시험 7](../../experiments/2026-11-21-superpowers-caveman/README.md)).
- 같은 날 옛 버전과 최신판의 토큰을 나란히 재 보니 거의 같았어요(caveman 3,770 ↔ 3,864, superpowers 2,183 ↔ 2,179, [versions4.csv](../2026-11-21-remeasure/versions4.csv)).
- 그래서 짝 설명("옛 버전은 건너뛰고 4.1.0은 지켰어요")과 버전 칸(v4.0.1)을 같이 보면, 문제 있던 옛 버전을 확인한 것처럼 읽혀요.

## 반영한 것 (12/19 밤, 추천안 A)
- playwright-mcp × trailofbits-skills: 일부 겹쳐요 → **안 겹쳐요** (쉬운 한 줄도 뺌)
- ECC × pm-skills: 안 겹쳐요 → **일부 겹쳐요**, 이유를 기능 목록대로 고치고 쉬운 한 줄·고르는 법을 더함
- pm-skills × superpowers: 안 겹쳐요 → **일부 겹쳐요**, 쉬운 한 줄·고르는 법을 더함
- diagram-design × unslop-ui: 안 겹쳐요 그대로. 이유에서 "ui-ux-pro-max-skill×unslop-ui와 같은 기준"을 뺌(그 쌍이 12/19 일부 겹쳐요로 바뀌어서 기준이 어긋남)
- 버전 칸: 그대로 두고, 도구 화면 이름표를 "우리가 확인한 버전" → 토큰을 잰 도구는 **"토큰을 잰 버전"**으로. caveman × superpowers 쉬운 한 줄에 "이 시험은 caveman 4.1.0·superpowers 7.0.2로 했어요"를 더함
- 바뀐 수: 관계 있는 쌍 209 → 210, 그중 사람 확인·직접 시험 193 → 194
