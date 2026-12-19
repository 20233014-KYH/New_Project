# 툴핏 ToolFit

> Claude Code에 설치하는 도구(플러그인·스킬·MCP 서버)를 같이 켜면 겹치는지 알려 주는 한국어 사이트예요.
> 오픈소스기반기초설계 1조 팀 프로젝트 · **사이트: https://toolfit-kr.vercel.app**

[![site](https://img.shields.io/badge/site-toolfit--kr.vercel.app-0a7d5a)](https://toolfit-kr.vercel.app)
[![code: MIT](https://img.shields.io/badge/code-MIT-1f6feb)](LICENSE)
[![data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-6e7781)](LICENSE-DATA.md)

**처음 오셨나요?** 사이트를 먼저 열어 보고, 어떻게 만들어졌는지는 [진행 기록](docs/진행-기록.md)(단계별 PR 60개 정리)에서, 팀원이 서로 리뷰하며 무엇을 짚고 고쳤는지는 [리뷰로 바뀐 것](docs/리뷰로-바뀐-것.md)에서 볼 수 있어요. 첫 공개판은 [v1.0.0](../../releases/tag/v1.0.0)이에요.

## 무엇을 하나요?

Claude Code에는 플러그인·스킬·MCP 서버 같은 도구를 더 설치할 수 있어요.
그런데 **비슷한 일을 하는 도구를 같이 켜 두면** Claude가 대화마다 둘 다 읽어서 토큰이 더 들고, 어느 쪽을 쓸지도 헷갈려요.
툴핏은 내가 쓰는 도구들 사이에 그런 겹침이 있는지 근거와 함께 알려 줘요.

| 기능 | 하는 일 |
|---|---|
| **도구 찾기** | 6개 분야의 도구 47개를 한국어로 소개해요. 켜 두면 드는 토큰, GitHub 별, 최근 업데이트를 같이 보여 줘요 |
| **내 도구함** | 쓰는 도구를 담으면 둘씩 짝지어 **겹쳐요 · 같이 쓰면 좋아요 · 일부 겹쳐요**를 알려 줘요 |
| **추천받기** | 하려는 일을 글로 적거나 질문 4개에 답하면, 우리가 직접 써 본 결과로 도구 조합을 골라 줘요 |
| **Claude Code 플러그인** | 내려받아 설치하면 Claude Code 안에서 `/toolfit:check`로 내가 설치한 도구를 바로 점검해요 ([아래](#claude-code-안에서-쓰기-플러그인)) |

예를 들면 이런 걸 알려 줘요.

> **superpowers를 쓰는 중에 ECC를 더하면?**
> 둘 다 "개발을 진행하는 순서"를 정하는 도구예요. 같은 과제를 시켜 보니 결과는 똑같았지만 토큰은 약 1.9배 들었어요. → **겹쳐요**. 작업 순서만 잡으려면 superpowers, 검토·보안을 나눠 맡는 도우미 AI까지 쓰려면 ECC예요.
> (시험 기록: [judgment/experiments/](judgment/experiments/))

## 숫자로 보기 (2026-12-19)

- 도구 **47개**: 6개 분야, 분야마다 7~8개
- 판정 **1,081쌍**: 47개로 만들 수 있는 모든 짝
- 관계가 있는 210쌍 가운데 **194쌍**은 사람이 확인했거나 직접 시험했어요
- 켜 두면 드는 토큰은 47개 중 **45개**를 직접 쟀어요

## 판정 읽는 법

| 판정 | 뜻 |
|---|---|
| 겹쳐요 | 비슷한 일을 해요. 하는 일에 맞는 하나를 골라 켜면 돼요 |
| 같이 쓰면 좋아요 | 서로 다른 일을 해서 같이 쓰면 좋아요 |
| 일부 겹쳐요 | 기능이 일부 겹쳐요. 하려는 일에 따라 둘 다 쓰거나 하나만 써요 |
| 안 겹쳐요 | 하는 일이 겹치지 않아요 |
| 확인된 정보 없음 | 아직 판정하지 않았어요. **안전하다는 뜻은 아니에요** |

판정마다 근거가 어디서 왔는지 같이 보여 줘요.

| 근거 | 쌍 수 | 뜻 |
|---|---|---|
| 직접 시험 | 4 | 같은 과제를 두 조합으로 여러 번 시켜 결과·토큰을 비교 |
| 사람 검토 | 376 | AI가 만든 판정을 팀원이 도구 문서와 대조해 확인 |
| AI 추정 | 701 | 아직 사람이 확인하지 않음. 이 중 685쌍은 '안 겹쳐요' |

**'겹쳐요'라고 부르는 기준:** 직접 시험으로 확인됐거나, 같은 일을 하면서 작은 쪽도 켜 두면 1,642토큰(빈 대화의 5%) 이상 들 때예요. 같은 일을 해도 작은 쪽이 그보다 가벼우면 '일부 겹쳐요'로 둬요. 자세한 기준은 [docs/judgment-criteria.md](docs/judgment-criteria.md)에 있어요.

## 도구 목록은 어떻게 새로 고치나요?

도구는 많이 모으기보다 **분야마다 좋은 것만** 남겨요.

1. **매주 월요일** GitHub Actions가 별·업데이트를 다시 읽고, 목록에 없는 새 후보를 찾아요 ([catalog-refresh.yml](.github/workflows/catalog-refresh.yml)).
2. 분야마다 **최근 90일 안에 업데이트된 도구 중 별이 많은 순으로 상위 10개**를 유지해요. 별 500개 미만, 생긴 지 60일이 안 된 저장소는 보지 않아요 ([top_rules.json](data/update/top_rules.json)).
3. 새로 들어온 도구는 켜 두면 드는 토큰을 직접 재고, 다른 도구와의 판정 초안을 Claude에게 3번 물어 다수결로 만들어요 ([data/update/](data/update/)).
4. 팀원이 판정 초안을 도구 문서와 대조해 맞음·틀림을 적어요 ([judgment/review/](judgment/review/)).
5. PR로 합치면 사이트에 반영돼요. 자동으로 바로 공개하지 않아요.

## Claude Code 안에서 쓰기 (플러그인)

사이트에 가지 않고도 Claude Code 안에서 **내가 설치해 둔 도구**를 바로 점검할 수 있어요. Claude Code 입력창에 차례로 적어요.

```
/plugin marketplace add 20233014-KYH/New_Project
/plugin install toolfit@toolfit
```

(Claude Code 2.1.275 이상은 한 줄로: `/plugin install toolfit --marketplace 20233014-KYH/New_Project`)

설치한 뒤 새 대화에서 `/toolfit:check`를 치거나 "툴핏으로 내 도구 겹치는지 봐 줘"라고 하면 돼요. 도구 이름을 붙이면 그 도구끼리만 봐요: `/toolfit:check superpowers ecc`

- 이 컴퓨터의 설치 기록(`~/.claude/plugins/installed_plugins.json`, `~/.claude.json`, `.mcp.json`, 스킬 폴더)만 **읽고**, 아무 데도 보내지 않고, 설정도 고치지 않아요.
- 꺼 둔 플러그인은 짝 판정에서 빼고, 툴핏 목록에 없는 도구는 "판정 정보 없음"으로 따로 알려 줘요.
- 결과 맨 아래 주소를 열면 같은 도구들이 사이트 도구함에 담겨요.
- Node.js 18 이상이 필요해요. 터미널에서 바로 돌려도 돼요: `node plugins/toolfit/scripts/check.mjs`
- 판정 데이터는 사이트와 같아요. 사이트 데이터(`web/app/src/data/`)를 바꾸면 `node plugins/toolfit/scripts/build-data.mjs`로 다시 만들어요(안 하면 `npm test`가 알려 줘요).

## 직접 실행하기

사이트 (Node 22 이상 권장):

```bash
cd web/app
npm install
npm run dev      # http://localhost:5173
npm test         # 시험
```

서버(선택, Java 25): `cd server/app` → `./gradlew bootRun` (Windows는 `gradlew.bat bootRun`) → `web/app/.env.example`을 `.env.local`로 복사하면 사이트가 서버에서 데이터를 받아요. 자세한 건 [server/README.md](server/README.md).

추천받기의 '직접 적기'는 `ANTHROPIC_API_KEY` 환경 변수가 있을 때만 AI가 글을 읽어요. 없으면 정해 둔 낱말로 답을 골라요. 키는 절대 파일에 쓰지 말고 환경 변수로만 넣어요.
AI가 답을 맞게 고르는지는 글 40개(쉬운 글 20 + 다른 도우미가 만든 어려운 글 20)를 2번씩 물어 쟀어요: **80번 중 78번 맞음**(12/15, [docs/ai-free-text-test](docs/ai-free-text-test/README.md)).

## 폴더

| 폴더 | 들어 있는 것 |
|---|---|
| `web/app/` | 사이트 (React 19 + Vite + Tailwind 4). `api/`는 Vercel 함수, `src/data/`는 도구·판정 데이터 |
| `server/app/` | 같은 판정을 API로 주는 서버 (Spring Boot, H2·MySQL) |
| `plugins/toolfit/` | Claude Code 플러그인(`/toolfit:check`). 마켓플레이스 목록은 `.claude-plugin/marketplace.json` |
| `data/` | 도구 기능 목록, 수집·새로 고침 스크립트 (`data/update/`) |
| `judgment/` | 판정 검수 기록, 직접 시험 기록 |
| `docs/` | 기획안, 판정 기준, 일하는 방법 |
| `prototype/` | 미리 해 본 실험 |

## 함께 만들기

- 목록에 없는 좋은 도구를 알면 → [새 도구 넣어 주세요](../../issues/new?template=new-tool.yml)
- 판정이 사실과 다르면 → [판정이 틀린 것 같아요](../../issues/new?template=wrong-judgment.yml)

팀이 지키는 규칙 5가지 ([docs/team-workflow.md](docs/team-workflow.md)):

1. `main`에 바로 올리지 않아요. **내 브랜치 → PR → 팀원 1명 확인 → 합치기.**
2. **PR 하나에는 주제 하나만** 담아요.
3. **내 폴더만** 고쳐요. 다른 폴더는 PR 코멘트나 이슈로 요청해요.
4. **API 키·비밀번호는 절대 올리지 않아요.**
5. 확인 안 한 내용은 사실처럼 쓰지 않고 **"확인 안 됨"**이라고 써요.

## 알려 두기

- 툴핏은 **Anthropic이나 각 도구 제작자와 관계없는 비공식 학생 프로젝트**예요. "Claude"와 "Claude Code"는 Anthropic의 상표예요.
- 판정은 **도움말이며 보증이 아니에요.** 도구가 안전하다거나 위험하다고 단정하지 않아요.
- 추천받기의 '직접 적기'에 쓴 글은 읽기 위해 Anthropic API(Claude)로 보내요. **이름·연락처 같은 개인 정보는 적지 마세요.** 툴핏은 그 글을 따로 저장하지 않아요.

## 라이선스

- 코드: [MIT](LICENSE)
- 우리가 쓴 데이터와 글(도구 소개, 판정과 이유, 시험 기록, 문서): [CC BY 4.0](LICENSE-DATA.md)
- 도구 이름과 영어 원문 설명은 각 도구 제작자의 것이에요.

## 만든 사람

| 이름 | 맡은 일 |
|---|---|
| 노형원 | 토큰 실측, 웹·서버 |
| 김용현 | 판정 검수 |
| 허준서 | 도구 기능·보안 조사 |

<details>
<summary><b>문서 지도</b></summary>

| 문서 | 내용 |
|---|---|
| [docs/진행-기록.md](docs/진행-기록.md) | 단계별 진행 기록 (9월 기획 → 12월 공개, PR마다 누가 무엇을 했는지) |
| [docs/리뷰로-바뀐-것.md](docs/리뷰로-바뀐-것.md) | 팀원 리뷰에서 누가 무엇을 짚었고 그래서 무엇이 바뀌었는지 (숫자·판정, 정직한 표시, 일하는 방식) |
| [docs/proposal-ROH.md](docs/proposal-ROH.md) | 상세 기획안 (왜 이 주제인지, 기존 서비스와 차이, 내부 동작, 위험) |
| [docs/judgment-criteria.md](docs/judgment-criteria.md) | 판정 기준 |
| [docs/team-workflow.md](docs/team-workflow.md) | 일하는 방법 (브랜치, PR, 리뷰) |
| [CLAUDE.md](CLAUDE.md) | Claude 같은 AI가 이 저장소를 이해하도록 쓴 안내 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 처음 기여하는 법 (제보, PR 순서) + 수업 실습 기록 |

</details>
