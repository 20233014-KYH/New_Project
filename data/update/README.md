# data/update — 최신 오픈소스 반영

카탈로그를 최신으로 유지하는 도구 모음이에요. 모두 GitHub를 **읽기만** 하고(gh CLI), 카탈로그를 바꾸는 건 `--write`를 붙였을 때뿐이에요.

| 순서 | 스크립트 | 하는 일 |
|---|---|---|
| 1 | `refresh.py [--write]` | 36개 도구의 별·최근 업데이트·라이선스·최신 릴리스를 다시 읽어 `entries.json`(화면·서버 두 벌)의 `auto` 칸을 고쳐요. 우리가 잰 값(버전·역할 범위·처음 읽는 양)은 안 건드려요. 잰 버전과 최신 릴리스가 다르면 `refresh_날짜.md`에 "다시 잴 것"으로 적어요. |
| 2 | `discover.py [--min-stars 1000] [--days 90]` | Claude Code 관련 주제(topic)의 인기 저장소 중 카탈로그에 없는 것을 `candidates_날짜.csv`로 모아요. 분야는 설명 낱말로 **추정**만 하고, 넣을지는 사람이 정해요. |
| 3 | `new_tool.py owner/repo 분야번호 [--run-hooks] [--write] [--pr]` | **새 도구 넣기(명령 하나)**: `measure_one.py`로 도구 하나만 켜서 켜 두면 드는 토큰·기능 목록·역할 범위를 재고(기존 36개와 같은 방법), 같은 지시문·같은 입력(기능 목록 + 비슷한 기능 후보)으로 Claude sonnet이 3번 따로 판정해 다수결로 정해요(3번이 갈린 쌍은 사람 검토로). 한국어 소개는 AI 초안. 사람이 볼 줄은 `judgment/review/검토대기.csv`에 쌓아 두고 나중에 몰아서 검토해요. 기본은 미리보기(`judgment/new-tools/<id>/`). 순서·주의는 [새도구-넣기.md](새도구-넣기.md) |
| 3-2 | `auto_top.py [--apply] [--pr]` | **분야마다 상위 10개 자동 유지**: 후보를 찾아 Claude가 'Claude Code 도구인지·분야'를 정하고, 최근 업데이트된 것 중 별 많은 순으로 줄 세워 자리가 비면 넣고, 꽉 차면 별 20% 이상 많을 때만 바꿔요. 밀려난 도구는 `data/archive/`에 보관(기록은 남음). 고정 도구(직접 시험·추천 규칙·특징)는 안 빠져요. 규칙은 `top_rules.json`, 매주 돌리기는 `run_weekly.ps1` |
| 3-1 | `design_compare.py owner/repo [--write]` | 디자인 도구만: 시험 8 과제·채점기·화면을 기준점으로 '직접 써 본 특징' 초안을 만들어요(AI가 형원 순위를 맞출 때만 AI 비교를 씀) |
| 2-1 | `apply_criteria.py <measured.csv> [--write]` | 처음 읽는 양을 다시 잰 뒤(`judgment/review/2026-11-21-remeasure/`) 새 값과 겹침 기준(빈 세션의 5%)을 카탈로그 두 벌에 넣어요. 같은 일 쌍(`same_role`)의 겹침/상황따라를 새 기준으로 다시 정하고 이유 칸 숫자도 고쳐요. Claude Code가 바뀌면 이걸 다시 돌려요. |
| 2-2 | `apply_review.py <검수표.csv> <출처> [--date 날짜] [--write]` | 사람 검수표(맞음/틀림·고친 판정·이유)를 판정에 넣어요. `검토대기.csv`를 넣으면 소개·디자인 줄도 반영하고 '반영일'을 적어요. 맞음은 검토 상태만 "사람 검토"로, 틀림은 고친 판정으로 바꾸고 원래 AI 이유는 근거 칸에 남겨요. 처음 쓴 곳: 다른 분야 158쌍 검수(PR #30). |
| 4 | 서버 `POST /api/admin/judge-missing?limit=20` | 서버를 켠 상태에서 판정이 빈 쌍을 서버 AI(기본 haiku, `AI_JUDGE_MODEL`로 바꿈)가 기능 목록과 함께 채워요. 환경 변수 `ANTHROPIC_API_KEY`가 있을 때만 켜지고, 없으면 503으로 알려 줘요. 한 번만 판정해서 화면에 'AI 한 번 추정'으로 보이고, 파일이 아니라 서버 DB에만 남아요. `GET /api/admin/ai-status`로 빈 쌍 수를 볼 수 있어요. |

화면 도구 상세에는 "잰 버전"과 "최신 릴리스"가 다르면 둘 다 보여 줘요.

## 매주 자동으로 (GitHub Actions)
`.github/workflows/catalog-refresh.yml`이 **매주 월요일 09:00(한국 시간)**에 1번(`refresh.py --write`)과 2번(`discover.py`)을 돌려요.
- 바뀐 것이 있으면 `auto-refresh-날짜` 브랜치에 커밋하고 **"[자동] 카탈로그 최신화" PR**을 올려요. 자동으로 합치지 않고 사람이 보고 합쳐요.
- 바뀌는 건 별·최근 업데이트·최신 릴리스 같은 `auto` 칸뿐이에요. 우리가 잰 값(처음 읽는 양 등)과 판정은 그대로예요.
- Actions 화면에서 "Run workflow"로 바로 돌릴 수도 있어요.
- 주의: 이 파일이 **main에 들어가야** 일정대로 돌아요. 저장소 설정에서 "Actions가 PR을 만들 수 있게"가 꺼져 있으면 브랜치만 올라가고 PR은 안 생겨요(설정 → Actions → General → Workflow permissions).

주의
- 4번 주소에는 로그인이 없어요. 내 컴퓨터에서만 켜는 서버 전제예요(배포하려면 인증부터).
- 3번·3-2는 Claude Code 구독으로 돌아서, 많이 돌리면 사용 한도에 걸릴 수 있어요(그래서 한 번에 3개까지).
- `judgment/new-tools/<id>/`(재기·판정 기록)는 커밋해요. 받은 저장소·재기용 폴더(`~/inventory-sandbox/`)는 저장소 밖이에요.
- 기능 목록 원본은 `data/features.json`이에요(10/18 실측 목록 + 새 도구). 서버 AI도 이 파일을 읽어요.
