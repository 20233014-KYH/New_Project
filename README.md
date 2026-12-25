<div align="center">

# 툴핏 ToolFit

**Claude Code에 붙여 쓰는 도구, 같이 켜면 겹치는지 깔기 전에 알려 드려요.**

직접 써 본 결과로 골라 주고, 판정마다 근거를 밝히는 한국어 사이트예요.

[**사이트 열기**](https://toolfit-kr.vercel.app) · [Claude Code 플러그인](#claude-code-안에서-바로-점검하기) · [사용 매뉴얼(PDF)](툴핏_매뉴얼.pdf) · [판정 기준](docs/judgment-criteria.md) · [진행 기록](docs/진행-기록.md)

[![site](https://img.shields.io/badge/site-toolfit--kr.vercel.app-0a7d5a)](https://toolfit-kr.vercel.app)
[![release](https://img.shields.io/badge/release-v1.0.0-2b547a)](../../releases/tag/v1.0.0)
[![code: MIT](https://img.shields.io/badge/code-MIT-1f6feb)](LICENSE)
[![data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-6e7781)](LICENSE-DATA.md)

</div>

> [!NOTE]
> ### 📄 [프로젝트 매뉴얼 PDF 바로 보기](툴핏_매뉴얼.pdf)
> 설치 방법과 화면별 사용법을 그림과 함께 30쪽으로 정리했어요. 팀 소개, 기존 서비스 문제, 기대 효과도 들어 있어요.
>
> [<img src="docs/images/readme-manual.png" width="760" alt="매뉴얼 미리보기: 표지, 추천받기 사용법, 둘러보기·도구함 사용법 쪽">](툴핏_매뉴얼.pdf)

![툴핏 첫 화면: 처음이에요, 추천받기, 내 도구 점검 중 하나를 골라 시작해요](docs/images/readme-home.png)

## 왜 만들었나요?

Claude Code에는 플러그인·스킬·MCP 서버 같은 도구를 더 붙여 쓸 수 있어요.
그런데 **비슷한 일을 하는 도구를 같이 켜 두면** Claude가 대화마다 둘 다 읽어서 토큰이 더 들어요.

> 예: superpowers와 ECC는 둘 다 개발 순서를 정하는 도구예요. 같은 과제를 시켜 보니 결과는 같았지만 토큰은 **약 1.9배** 들었어요.

툴핏은 이런 겹침을 깔기 전에 알려 주고, Claude 기본 기능으로 충분한 일이면 안 깔아도 된다고 알려 줘요.

## 이렇게 써요

설치할 것 없이 **[toolfit-kr.vercel.app](https://toolfit-kr.vercel.app)** 을 열고, 내 상황에 맞는 곳에서 시작하면 돼요.

| 이럴 때 | 여기서 시작 | 알 수 있는 것 |
|---|---|---|
| Claude Code 도구가 처음이에요 | **처음이에요** | 직접 시험해서 기본 기능보다 나았던 도구만, 분야별로 |
| 하려는 일이 정해져 있어요 | **추천받기** | 고민마다 깔 도구, 또는 안 깔아도 되는 이유 |
| 이미 도구를 여러 개 깔았어요 | **둘러보기·도구함** | 담은 도구끼리 겹치는 짝과 고르는 법 |

### 추천받기: 하려는 일을 적으면 고민마다 답해요

"이틀짜리 해커톤에서 쇼핑몰 화면을 만들어요. 토큰이 자꾸 바닥나요"처럼 적으면, AI가 글을 읽고 질문 4개의 답을 골라요(AI를 쓸 수 없을 땐 정해 둔 낱말로 골라요).
**도구는 AI가 아니라 우리가 직접 써 본 결과로 골라요.**

<img src="docs/images/readme-guide.png" width="620" alt="추천받기 결과: 고민마다 깔 도구와 안 깔아도 되는 이유, 깔 도구의 좋은 점과 알아 둘 점">

### 내 도구함: 담은 도구끼리 모든 짝을 판정해요

<img src="docs/images/readme-box.png" width="820" alt="도구 4개를 담은 도구함: 같이 켜면 드는 토큰과 겹치는 짝, 고르는 법">

## Claude Code 안에서 바로 점검하기

사이트에 가지 않아도 돼요. Claude Code 입력창에 차례로 적어요. (Node.js 18 이상 필요)

```text
/plugin marketplace add 20233014-KYH/New_Project
/plugin install toolfit@toolfit
```

새 대화에서 `/toolfit:check`를 치면 내가 깔아 둔 도구끼리 겹치는지 알려 줘요.

```text
■ 겹쳐요 · superpowers × ECC [직접 시험]
  비슷한 일을 해요. 같이 켜면 토큰만 늘어서, 하는 일에 맞는 하나를 골라 켜면 돼요.
  고르는 법: 작업 순서만 잡으려면 superpowers, 검토·보안을 나눠 맡는 도우미 AI까지 쓰려면 ECC예요.
```

설정 파일을 **읽기만** 하고, 아무 데도 보내지 않고, 고치지도 않아요.

<details>
<summary>더 알아보기: 한 줄 설치, 도구 이름으로 보기, 터미널에서 돌리기</summary>

- Claude Code 2.1.275 이상은 한 줄로 깔 수 있어요: `/plugin install toolfit --marketplace 20233014-KYH/New_Project`
- 도구 이름을 붙이면 그 도구끼리만 봐요. 깔기 전에 미리 볼 때 좋아요: `/toolfit:check superpowers ecc`
- "툴핏으로 내 도구 겹치는지 봐 줘"라고 말해도 같은 점검을 해요.
- 읽는 곳: `~/.claude/plugins/installed_plugins.json`, `~/.claude.json`, `.mcp.json`, 스킬 폴더
- 꺼 둔 플러그인은 짝 판정에서 빼고, 툴핏 목록에 없는 도구는 "판정 정보 없음"으로 따로 알려 줘요.
- 결과 맨 아래 주소를 열면 같은 도구들이 사이트 도구함에 담겨요.
- 터미널에서 바로 돌려도 돼요: `node plugins/toolfit/scripts/check.mjs`
- 판정 데이터는 사이트와 같아요. 사이트 데이터(`web/app/src/data/`)를 바꾸면 `node plugins/toolfit/scripts/build-data.mjs`로 다시 만들어요(안 하면 `npm test`가 알려 줘요).

</details>

## 판정 읽는 법

| 판정 | 뜻 |
|---|---|
| 겹쳐요 | 비슷한 일을 해요. 하는 일에 맞는 하나를 골라 켜면 돼요 |
| 같이 쓰면 좋아요 | 서로 다른 일을 해서 같이 쓰면 좋아요 |
| 일부 겹쳐요 | 기능이 일부 겹쳐요. 하는 일에 따라 둘 다 쓰거나 하나만 써요 |
| 안 겹쳐요 | 하는 일이 겹치지 않아요 |
| 확인된 정보 없음 | 아직 판정하지 않았어요. **안전하다는 뜻은 아니에요** |

<details>
<summary>판정은 어떻게 만들었나요?</summary>

도구 47개로 만들 수 있는 짝 **1,081쌍**을 모두 미리 판정했고, 판정마다 근거가 어디서 왔는지 같이 보여 줘요.

| 근거 | 쌍 수 | 뜻 |
|---|---|---|
| 직접 시험 | 4 | 같은 과제를 두 조합으로 여러 번 시켜 결과·토큰을 비교 |
| 사람 검토 | 376 | AI가 만든 판정을 팀원이 도구 문서와 대조해 확인 |
| AI 추정 | 701 | 아직 사람이 확인하지 않음. 이 중 685쌍은 '안 겹쳐요' |

- **AI 답이 같을 때만 올렸어요.** AI에 두세 번 따로 물어 답이 모두 같을 때만 AI 판정으로 올리고, 한 번이라도 다르면 팀원이 직접 봤어요.
- **'겹쳐요'는 잰 숫자로 정해요.** 같은 일을 하고, 둘 중 작은 쪽도 켜 두면 1,642토큰 이상 들 때만 '겹쳐요'예요. 그보다 가벼우면 '일부 겹쳐요'로 둬요. 직접 시험으로 확인된 짝도 '겹쳐요'예요.
- **'겹쳐요' 7쌍은 하나씩 확인했어요.** 같이 켜면 토큰만 더 드는 짝이라 팀원이 다시 보거나 켜서 써 봤어요.
- **근거는 모두 공개해요.** 기준은 [docs/judgment-criteria.md](docs/judgment-criteria.md), 시험 기록은 [judgment/experiments/](judgment/experiments/)에 있어요.

</details>

## 더 알아보기

<details>
<summary>숫자로 보기 (2026-12-20)</summary>

- 도구 **47개**: 6개 분야, 분야마다 7~8개
- 판정 **1,081쌍**: 47개로 만들 수 있는 모든 짝
- 관계가 있는 210쌍 가운데 **194쌍**은 사람이 확인했거나 직접 시험했어요
- 켜 두면 드는 토큰은 47개 중 **45개**를 직접 쟀어요
- 추천받기에서 AI가 글을 읽고 답을 맞게 고르는지: 글 40개를 2번씩 물어 **80번 중 78번** 맞았어요(12/15, [docs/ai-free-text-test](docs/ai-free-text-test/README.md))

</details>

<details>
<summary>도구 목록은 어떻게 새로 고치나요?</summary>

도구는 많이 모으기보다 **분야마다 좋은 것만** 남겨요.

1. **매주 월요일** GitHub Actions가 별·업데이트를 다시 읽고, 목록에 없는 새 후보를 찾아요 ([catalog-refresh.yml](.github/workflows/catalog-refresh.yml)).
2. 분야마다 **최근 90일 안에 업데이트된 도구 중 별이 많은 순으로 상위 10개**를 유지해요. 별 500개 미만, 생긴 지 60일이 안 된 저장소는 보지 않아요 ([top_rules.json](data/update/top_rules.json)).
3. 새로 들어온 도구는 켜 두면 드는 토큰을 직접 재고, 다른 도구와의 판정 초안을 Claude에게 3번 물어 다수결로 만들어요 ([data/update/](data/update/)).
4. 팀원이 판정 초안을 도구 문서와 대조해 맞음·틀림을 적어요 ([judgment/review/](judgment/review/)).
5. PR로 합치면 사이트에 반영돼요. 자동으로 바로 공개하지 않아요.

</details>

<details>
<summary>직접 실행하기 (개발자)</summary>

사이트 (Node 22 이상 권장):

```bash
git clone https://github.com/20233014-KYH/New_Project.git
cd New_Project/web/app
npm install
npm run dev      # http://localhost:5173
npm test         # 자동 시험
```

- 서버(선택, Java 25): `cd server/app` → `./gradlew bootRun` (Windows는 `gradlew.bat bootRun`) → `web/app/.env.example`을 `.env.local`로 복사하면 사이트가 서버에서 데이터를 받아요. 자세한 건 [server/README.md](server/README.md).
- 추천받기의 '직접 적기'는 `ANTHROPIC_API_KEY` 환경 변수가 있을 때만 AI가 글을 읽어요. 없으면 정해 둔 낱말로 답을 골라요. **키는 절대 파일에 쓰지 말고 환경 변수로만** 넣어요.

| 폴더 | 들어 있는 것 |
|---|---|
| `web/app/` | 사이트 (React 19 + Vite + Tailwind 4). `api/`는 Vercel 함수, `src/data/`는 도구·판정 데이터 |
| `server/app/` | 같은 판정을 API로 주는 서버 (Spring Boot, H2·MySQL) |
| `plugins/toolfit/` | Claude Code 플러그인(`/toolfit:check`). 마켓플레이스 목록은 `.claude-plugin/marketplace.json` |
| `data/` | 도구 기능 목록, 수집·새로 고침 스크립트 (`data/update/`) |
| `judgment/` | 판정 검수 기록, 직접 시험 기록 |
| `docs/` | 기획안, 판정 기준, 일하는 방법, 진행 기록 |
| `prototype/` | 미리 해 본 실험 |

</details>

<details>
<summary>문서 지도</summary>

| 문서 | 내용 |
|---|---|
| [툴핏_매뉴얼.pdf](툴핏_매뉴얼.pdf) | 프로젝트 매뉴얼 30쪽 (팀 소개, 기존 서비스 문제, 화면별 사용법과 설치 방법, 기대 효과, GitHub 주소) |
| [docs/진행-기록.md](docs/진행-기록.md) | 단계별 진행 기록 (9월 기획 → 12월 공개, PR마다 누가 무엇을 했는지) |
| [docs/리뷰로-바뀐-것.md](docs/리뷰로-바뀐-것.md) | 팀원 리뷰에서 누가 무엇을 짚었고 그래서 무엇이 바뀌었는지 |
| [docs/proposal-ROH.md](docs/proposal-ROH.md) | 상세 기획안 (왜 이 주제인지, 기존 서비스와 차이, 내부 동작, 위험) |
| [docs/judgment-criteria.md](docs/judgment-criteria.md) | 판정 기준 |
| [docs/team-workflow.md](docs/team-workflow.md) | 일하는 방법 (브랜치, PR, 리뷰) |
| [CLAUDE.md](CLAUDE.md) | Claude 같은 AI가 이 저장소를 이해하도록 쓴 안내 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 처음 기여하는 법 (제보, PR 순서) + 수업 실습 기록 |

</details>

## 함께 만들기

- 목록에 없는 좋은 도구를 알면 → [새 도구 넣어 주세요](../../issues/new?template=new-tool.yml)
- 판정이 사실과 다르면 → [판정이 틀린 것 같아요](../../issues/new?template=wrong-judgment.yml)

<details>
<summary>팀이 지키는 규칙 5가지</summary>

1. `main`에 바로 올리지 않아요. **내 브랜치 → PR → 팀원 1명 확인 → 합치기.**
2. **PR 하나에는 주제 하나만** 담아요.
3. **내 폴더만** 고쳐요. 다른 폴더는 PR 코멘트나 이슈로 요청해요.
4. **API 키·비밀번호는 절대 올리지 않아요.**
5. 확인 안 한 내용은 사실처럼 쓰지 않고 **"확인 안 됨"이라고** 써요.

자세한 건 [docs/team-workflow.md](docs/team-workflow.md)에 있어요.

</details>

## 만든 사람

오픈소스기반기초설계 1조

| 이름 | 맡은 일 |
|---|---|
| 노형원 | 토큰 실측, 웹·서버 |
| 김용현 | 판정 검수 |
| 허준서 | 도구 기능·보안 조사 |

## 알려 두기

- 툴핏은 **Anthropic이나 각 도구 제작자와 관계없는 비공식 학생 프로젝트**예요. "Claude"와 "Claude Code"는 Anthropic의 상표예요.
- 판정은 **도움말이며 보증이 아니에요.** 도구가 안전하다거나 위험하다고 단정하지 않아요.
- 추천받기의 '직접 적기'에 쓴 글은 읽기 위해 Anthropic API(Claude)로 보내요. **이름·연락처 같은 개인 정보는 적지 마세요.** 툴핏은 그 글을 따로 저장하지 않아요.
- 라이선스: 코드는 [MIT](LICENSE), 우리가 쓴 데이터와 글(도구 소개, 판정과 이유, 시험 기록, 문서)은 [CC BY 4.0](LICENSE-DATA.md)이에요. 도구 이름과 영어 원문 설명은 각 도구 제작자의 것이에요.
