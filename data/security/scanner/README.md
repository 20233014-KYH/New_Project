# 위험도 스캐너 (v4, 2026-11-09)

Claude 도구 저장소의 파일을 **읽기만 해서** 위험 행동 신호와 접근 범위를 정리하는 스크립트입니다.
대상 도구를 설치하거나 실행하지 않습니다. 분류 기준은 [`../README.md`](../README.md)(위험 유형 분류 v2)입니다.

결과는 판결이 아니라 **신호**입니다. "찾지 못함"은 "없음"이 아니고, 모든 결과는 사람 검수 전입니다.

## 파일

| 파일 | 하는 일 | 다루는 유형 |
|---|---|---|
| `scanner.py` | 정규식·JSON 파싱으로 행동 신호를 찾음 | R1 원격 실행 설치, R2 훅, R3 민감 정보, R5 파괴적 작업, R9 설정·권한 변경 |
| `mcp_tools.py` | MCP 서버 코드에서 도구 이름·설명을 뽑고, 할 수 있는 일과 기본으로 켜지는지 판단 | R7 (결과의 도구 설명은 R8 입력으로도 씀) |
| `build_access.py` | 위 두 결과와 코드·문서로 확인한 사실을 도구 × 접근 범위 6칸 표로 묶음 | 웹 데이터 `access_scope.json` |
| `build_xlsx.py` | 사람 라벨링용 엑셀 시트 생성 | 정확도 측정용 |

## 실행 방법

Python 3 표준 라이브러리만 씁니다(엑셀 생성만 openpyxl 필요).

```bash
# 1) 대상 저장소 받기 (폴더 이름은 소유자_저장소)
git clone --depth 1 https://github.com/rtk-ai/rtk repos/rtk-ai_rtk

# playwright-mcp는 실제 도구 코드가 npm 배포본(playwright-core)에 있어서 따로 받음 (설치·실행 안 함)
npm pack playwright-core@<버전> && mkdir pw && tar -xzf playwright-core-*.tgz -C pw

# 2) 행동 신호
python3 -I data/security/scanner/scanner.py repos out

# 3) MCP 도구 목록
python3 -I data/security/scanner/mcp_tools.py repos out microsoft_playwright-mcp=pw/package

# 4) out/commits.json 에 저장소별 {"commit": ..., "date": ...} 를 적은 뒤 접근 범위 표
cd data/security/scanner && python3 build_access.py ../../../out ../../../repos

# 5) 라벨링 시트
python3 data/security/scanner/build_xlsx.py out
```

`-I`는 받은 저장소 안의 파이썬 파일이 실수로 불러와지지 않게 하는 옵션입니다.

## access_scope.json 구조

```
tools[] → cells[칸 이름] → {
  status: 찾음 | 검사에서 찾지 못함 | 검사 전 | 해당 없음(MCP 도구 없음),
  facts[]: { text, when(설치/사용/업데이트), evidence, evidence_code, reviewed, refs, confirm? },
  notes[]
}
```

- 칸 6개: 내 파일 / 설정 바꾸기 / 명령 실행 / 밖으로 보내기 / DB·외부 서비스 / 브라우저
- `evidence_code`는 CLAUDE.md의 근거 종류에 맞췄고, `calc`는 **정확히 센 값**에만 씁니다(2026-11-08, PR #12 김용현 의견 반영).

  | `evidence` (화면 글) | `evidence_code` | 뜻 |
  |---|---|---|
  | 프로그램이 셈 | `calc` | 설정 파일(JSON)을 읽어 정확히 센 값. 지금은 R2 훅 개수·시점만 |
  | 프로그램이 찾음(글자 패턴) | `pattern` | 정규식·이름 규칙으로 찾은 것. 놓치거나 잘못 잡을 수 있어 **사람 확인 전**으로 보여 줌 |
  | AI가 코드를 읽음(사람 확인 전) | `ai` | Claude가 코드를 읽고 확인한 것. 사람이 같은 줄을 열어 확인하면 근거는 `ai` 그대로 두고 `reviewed`만 true로 바꿈 |
  | 문서 | `doc` | README·공식 문서·제작자 주장 |
  | 실측(팀) | `tested` | 팀이 직접 켜서 확인한 것 |

  `pattern`은 CLAUDE.md의 네 가지(calc/doc/tested/ai)에 없는 **새 값**입니다. 팀이 받아들이면 CLAUDE.md 용어 표에 추가가 필요합니다(공동 문서라 여기서는 고치지 않음).
- `reviewed`는 모두 `false`입니다. 사람이 확인하면 `true`로 바꿉니다.
- `confirm`이 있는 줄은 "설치 경로에서 실제로 쓰는지" 같은 확인이 남은 것입니다.
- `build_access.py`의 `MANUAL` 목록은 스캐너 밖에서 코드·문서로 확인한 사실입니다(파일:줄 근거 포함).

## 사람 검수 반영 (2026-11-28)

- 사람이 확인한 결과는 `data/security/reviews.csv`에 한 줄씩 적어요(도구 id, 칸, 문장, 맞음/틀림, 누가, 언제).
- `build_access.py`가 표를 만들 때 이 파일을 읽어 "맞음"인 줄에 `reviewed: true`를 붙여요. 문장이 바뀐 줄은 자동으로 확인 전으로 돌아가요.
- 사실은 맞지만 오해하기 쉬운 문장은 `fixed_text` 칸에 고친 문장을 적어요. 화면 문장이 바뀌고, 프로그램이 만든 원래 문장은 `text_raw`에 남아요. (예: superpowers의 "토큰·키 환경변수를 읽음" → 자기 화면 서버 접속 키라고 분명히 함)
- 다시 스캔하지 않고 검수만 반영할 때: `cd data/security/scanner && python3 apply_reviews.py ../results/2026-11-09`

## 새 도구 8개 추가 (2026-12-02)

- `TOOLS`에 자동 업데이트로 들어온 8개(번호 37~44)를 더했어요. 결과: [`../results/2026-12-02/`](../results/2026-12-02/)
- R2 훅: `plugin.json`의 `"hooks"`가 파일 목록(배열)이어도 읽어요. 다른 에이전트용 시점(`OTHER_AGENT_EVENTS`: `BeforeTool`·`AfterTool` 등)은 세지 않아요. 하위 폴더의 `.claude/` 설정과 테스트 폴더의 훅 설정은 참고로만 둬요.
- `build_access.py`: `repos_dir`에 있는 저장소만 표에 넣어요. 일부 도구만 다시 스캔할 수 있어요. MCP 서버 4개를 `MCP_UNSCANNED`에 더하고, README·코드로 확인한 사실 17줄을 `MANUAL`에 더했어요.
- 2026-11-09의 36개 결과는 이 변경으로 다시 만들지 않았어요.

## v4에서 바뀐 것 (2026-11-09, 36개로 확대)

- `scanner.py`의 `TOOLS`에 24개를 더해 36개 전체를 스캔합니다. 결과: [`../results/2026-11-09/`](../results/2026-11-09/)
- 저장소 개발자용 파일(`.github/`, `.devcontainer/`, `Dockerfile`, `Makefile`, 테스트 설정)은 `dev` 맥락으로 분류해 참고로만 둡니다.
- 저장소 자체의 `.claude/settings.json` 훅과 claude-mem의 `cowork/`(다른 제품용)는 R2에서 참고로만 둡니다.
- 2026-11-15: R2가 `command` 없는 훅(`type: prompt`)을 건너뛰던 것을 고쳐 훅 개수에 셉니다(셸 실행이 없어 낮음).
- `build_access.py`: MCP 도구 추출 결과는 앞의 12개(`MCP_VALIDATED`)만 쓰고, 추출기가 아직 지원하지 않는 새 MCP 서버 11개(`MCP_UNSCANNED`)는 DB·외부 서비스·브라우저 칸을 "검사 전"으로 둡니다. README·코드로 확인한 사실 26줄을 `MANUAL`에 더했습니다.

## v3에서 바뀐 것

- **R1-b 추가**: 실행 함수(`run`·`spawn`·`exec` 등) 안에서 `… | sh`로 조립한 원격 실행을 잡습니다. 1회차가 놓친 codegraph `codegraph upgrade`(src/upgrade/index.ts:668)를 이제 탐지합니다.
- **R7 추출기 신규** (`mcp_tools.py`)
- **접근 범위 표 신규** (`build_access.py`)

## 알려진 한계

- 저장소 전체를 스캔해서, 서버·테스트 도구가 함께 든 모노레포는 사용자와 무관한 코드도 잡힙니다.
- MCP 도구 추출은 정의 형태가 다르면 놓칩니다(chrome-devtools 메모리 도구 일부). 서버를 실제로 띄워 `tools/list`와 비교해야 정확합니다.
- 할 수 있는 일은 도구 **이름** 기준으로 분류합니다. 이름과 실제 동작이 다르면 틀릴 수 있습니다.
- R4(밖으로 보내기)는 아직 규칙이 없습니다.
- 규칙을 처음 12개 도구를 보며 다듬었으므로, 새 24개에서의 정확도는 아직 모릅니다(사람 라벨 필요).
- MCP 도구 추출기는 Go(`api.Tool`)·`server.tool(...)` 형식을 아직 지원하지 않습니다.
