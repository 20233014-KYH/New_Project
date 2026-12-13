# 새 도구 8개 스캔 결과 (2026-12-02)

대상: 자동 업데이트(#38·#39·#40·#42·#43)로 카탈로그에 들어온 새 도구 8개입니다. 번호는 `entries.json` 순서(37~44)를 따랐어요.
모든 결과는 **사람 확인 전**입니다. "안전/위험"을 뜻하지 않습니다.

| 번호 | 도구 | 확인한 커밋 · 날짜 | 라이선스 |
|---|---|---|---|
| 37 | DietrichGebert/ponytail | ebd8654 · 2026-11-22 | MIT |
| 38 | haydenschmitty/floorplan | 94f81b4 · 2026-11-16 | MIT |
| 39 | felipebasurto/unslop-ui | 78cf65d · 2026-11-25 | MIT |
| 40 | cheaper-inference/OmniRoute | f89a025f · 2026-12-02 | MIT |
| 41 | timescale/pg-aiguide | 1aef6e4 · 2026-11-12 | Apache-2.0 |
| 42 | kenryu42/cc-safety-net | dca2a22 · 2026-12-01 | MIT |
| 43 | mksglu/context-mode | 1b35f94 · 2026-12-02 | **Elastic-2.0** (소스 공개, OSI 오픈소스 라이선스 아님) |
| 44 | mcp-use/mcp-use | 5f0187c · 2026-12-01 | MIT |

| 파일 | 내용 |
|---|---|
| `access_scope.json` / `.md` | 도구 × 접근 범위 6칸 표 |
| `signals.jsonl` | 스캐너 신호 전체 (판정 반영 521개 + 참고 4,170개. 참고의 대부분은 OmniRoute 테스트 코드) |
| `mcp_tools.json` | MCP 도구 추출 결과. **표에는 쓰지 않음**(아래 참고) |
| `scan_labeling.xlsx` | 사람 라벨링 시트 |
| `commits.json` | 저장소별 확인한 커밋과 날짜 |

## 한눈에

- 48칸 중 찾음 23, 검사했지만 찾지 못함 7, 검사 전 10, 해당 없음 8
- 사실 줄의 근거: `pattern` 43 · `doc` 14 · `ai` 3 · `calc` 3 (모두 63줄). `pattern`은 사람이 확인하기 전에는 화면에 쓰지 않음(기획안 6-6)
- 훅(프로그램이 셈, 시점별):
  - ponytail: SessionStart 1 · SubagentStart 1 · UserPromptSubmit 1
  - cc-safety-net: PreToolUse 1 (조건(matcher) 없음)
  - context-mode: PreToolUse 1 · PostToolUse 1 · PostToolUseFailure 1 · SessionStart 1 · UserPromptSubmit 1
  - 나머지 5개: 플러그인 훅 없음 (OmniRoute의 훅 설정은 테스트용 파일이라 뺌)

## 사람이 먼저 볼 만한 사실 (모두 확인 전)

- **context-mode**: `ctx_execute`가 에이전트가 쓴 코드를 내 사용자 권한으로 실행함. 제작자 설명으로는 '샌드박스'가 출력만 따로 모은다는 뜻이고 권한을 막는 게 아님(README:600). 설치기가 전역 설정에 훅·MCP·자동 허용 권한을 등록한다는 `pattern` 신호가 있음
- **OmniRoute**: 프롬프트·코드를 요청마다 고른 외부 AI 제공자로 보냄(무료 한도를 쓰는 제3자 제공자 포함). 사용 통계는 기본 꺼짐(README:895, 490)
- **mcp-use**: CLI와 라이브러리가 익명 사용 통계를 **기본으로** 보냄. 끄는 환경변수 있음(`telemetry.ts:227`, `telemetry.py:126-139`)
- **pg-aiguide**: Claude Code 플러그인이 TigerData의 원격 MCP 서버(mcp.tigerdata.com)에 연결함(`.claude-plugin/marketplace.json:39-42`)

## 노이즈로 보이는 신호 (사람 라벨 필요)

- OmniRoute의 R1(원격 스크립트를 셸로 실행) 대부분은 OmniRoute가 **다른 도구의 설치 방법을 안내하는 문자열**로 보여요(문서 201건, `bin/` 30건). OmniRoute 자신을 설치하는 경로인지 사람이 확인해야 해요.
- cc-safety-net의 R3(민감 경로)·R9(설정) 신호는 대부분 **자기가 막는 목록**으로 보여요.
- floorplan·cc-safety-net의 "MCP 설정 수정" 신호는 설치 경로에서 실제로 쓰는지 확인이 필요해요.

## 이번에 스캐너에서 바뀐 것

- 플러그인 `plugin.json`의 `"hooks"`가 **파일 목록(배열)** 인 경우를 읽음 (ponytail 훅 3개를 놓치던 것)
- 다른 에이전트용 훅 시점(`BeforeTool`, `AfterTool`, `BeforeModel` 등 Gemini CLI 형식)은 Claude Code 훅으로 세지 않음 (context-mode)
- 하위 폴더 안의 `.claude/` 설정과 테스트 폴더의 훅 설정은 참고로만 둠 (OmniRoute의 `tests/…/.claude/settings.json`)
- `build_access.py`가 받은 저장소만 골라 표를 만들 수 있음(일부 도구만 다시 스캔할 때)

**주의**: 2026-11-09의 36개 결과는 이 변경으로 **다시 만들지 않았어요**. 위 변경은 36개에 해당하는 경우가 없을 것으로 보지만, 다시 돌리면 결과가 조금 달라질 수 있어요.

## 남은 확인

- 63줄 사람 확인 (특히 `pattern` 43줄)
- MCP 서버 4개(OmniRoute, pg-aiguide, context-mode, mcp-use)의 도구 추출. 추출기가 이 저장소 형식을 아직 지원하지 않아 DB·외부 서비스·브라우저 칸은 "검사 전"
- "밖으로 보내기"가 "검사 전"인 ponytail, cc-safety-net
- 처음 읽는 양(팀 실측)은 이 8개에 아직 없음
