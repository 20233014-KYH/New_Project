# 분야별 상위 10개 유지 보고서 (2026-11-30)

- 규칙: 최근 90일 안에 업데이트된 것 중 별 많은 순 · 꽉 찼으면 별 20% 이상 많아야 교체 · 한 번에 최대 3개 · 고정 도구는 안 빠짐
- 실제로 넣고 뺐어요
- 후보 200개 중 Claude Code 도구로 본 것 55개(분야는 AI 추정)

## 넣은 것 / 뺀 것
| 한 일 | 도구 | 분야 | 이유 |
|---|---|---|---|
| 넣음 | ponytail | 기획·작업 방식 | 별 201,211 · 2026-11-22 업데이트 · 판정 38쌍 · 검토 대기 10줄 |

## 자동으로 못 넣은 것(사람 확인 필요)
| 후보 | 이유 |
|---|---|
| cheaper-inference/OmniRoute | 실패: KeyError('ponytail') |
| mcp-use/mcp-use | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: MCP mcp-use-docs: 원격 주소 https://docs.mcp-use.com/mcp |
| NVIDIA/SkillSpector | 실패: KeyError('ponytail') |
| tt-a1i/archify | 실패: KeyError('ponytail') |
| cathrynlavery/diagram-design | 실패: KeyError('ponytail') |
| addyosmani/agent-skills | 실패: KeyError('ponytail') |
| virgiliojr94/book-to-skill | 실패: KeyError('ponytail') |
| timescale/pg-aiguide | 실패: KeyError('ponytail') |
| nyldn/claude-octopus | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: PreToolUse: "${CLAUDE_PLUGIN_ROOT}/hooks/provider-routing-validator.sh" / PreToolUse: "${CLAUDE_PLUGIN_ROOT}/hooks/task-dependency-validator.sh" / PreToolUse: "${CL |
| DeusData/codebase-memory-mcp | 설치 형태(플러그인·SKILL.md·.mcp.json)를 못 찾았어요 → Claude Code 도구가 아닐 수 있어요 |
| emilkowalski/skills | 실패: KeyError('ponytail') |
| ruvnet/ruflo | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: PreToolUse: node -e "process.argv=[process.argv[0],'x','modify-bash'];require(require('path').join(process.env.CLAUDE_PLUGIN_ROOT,'scripts','ruflo-hook.cjs'))" / Pr |
| mksglu/context-mode | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: PostToolUse: node "${CLAUDE_PLUGIN_ROOT}/hook.mjs" --agent claude-code / PostToolUseFailure: node "${CLAUDE_PLUGIN_ROOT}/hook.mjs" --agent claude-code / PreToolUse: |
| kenryu42/cc-safety-net | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: PreToolUse: node "${CLAUDE_PLUGIN_ROOT}/dist/bin/cc-safety-net.js" hook --coding-cli |
| xerj-org/xerj | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: MCP xerj: xerj mcp |
| alchaincyf/huashu-design | 실패: KeyError('ponytail') |
| sickn33/agentic-awesome-skills | 실패: KeyError('ponytail') |
| topoteretes/cognee | 실패: KeyError('ponytail') |
| hyhmrright/brooks-lint | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: SessionStart: node "${CLAUDE_PLUGIN_ROOT}/hooks/session-start.mjs" |
| yusufkaraaslan/Skill_Seekers | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: MCP skill-seekers: python -m skill_seekers.mcp.server_fastmcp |
| Appllama/appllama-skills | 켜면 실행되는 명령(훅·MCP)이 있어 사람이 읽어 봐야 해요: MCP Appllama: 원격 주소 https://mcp.appllama.io/mcp |
| nateherkai/scroll-craft | 실패: KeyError('ponytail') |

## 1. 기획·작업 방식 (지금 6개)
| 도구 | 별 | 최근 업데이트 | 고정 |
|---|---|---|---|
| superpowers | 329,601 | 2026-11-28 | 직접 시험 |
| ecc | 312,802 | 2026-11-23 | 직접 시험 |
| gstack | 142,987 | 2026-11-29 | 추천 규칙 |
| pm-skills | 28,382 | 2026-11-08 | 추천 규칙 |
| planning-with-files | 28,282 | 2026-11-28 | 추천 규칙 |
| gsd-core | 11,925 | 2026-11-29 | 추천 규칙 |

후보(별 순): DietrichGebert/ponytail(201,211), addyosmani/agent-skills(121,225), ruvnet/ruflo(82,643), sickn33/agentic-awesome-skills(50,547), wshobson/agents(43,048), google/elephant-goldfish-model(23,882), microsoft/SkillOpt(19,388), Jeffallan/claude-skills(12,554)

계획: 넣기 DietrichGebert/ponytail · 넣기 addyosmani/agent-skills · 넣기 ruvnet/ruflo · 넣기 sickn33/agentic-awesome-skills

## 2. 토큰·컨텍스트 (지금 6개)
| 도구 | 별 | 최근 업데이트 | 고정 |
|---|---|---|---|
| caveman | 123,648 | 2026-11-29 | 직접 시험 |
| claude-mem | 120,573 | 2026-11-29 | 추천 규칙 |
| rtk | 88,181 | 2026-11-29 | 직접 시험 |
| headroom | 81,123 | 2026-11-29 | 추천 규칙 |
| claude-hud | 29,328 | 2026-11-29 | 직접 시험 |
| ccusage | 19,657 | 2026-11-29 | 추천 규칙 |

후보(별 순): cheaper-inference/OmniRoute(91,097), virgiliojr94/book-to-skill(39,277), mksglu/context-mode(34,587), topoteretes/cognee(33,712), NevaMind-AI/memU(14,649), trailhq/Trail-Code(11,546), parcadei/Continuous-Claude-v3(3,953), rohitg00/pro-workflow(2,972)

계획: 넣기 cheaper-inference/OmniRoute · 넣기 virgiliojr94/book-to-skill · 넣기 mksglu/context-mode · 넣기 topoteretes/cognee

## 3. 코드 이해·검색 (지금 7개)
| 도구 | 별 | 최근 업데이트 | 고정 |
|---|---|---|---|
| graphify | 154,854 | 2026-11-28 | 추천 규칙 |
| understand-anything | 94,888 | 2026-11-25 |  |
| codegraph | 79,136 | 2026-11-29 | 추천 규칙 |
| context7 | 65,625 | 2026-11-28 | 추천 규칙 |
| serena | 31,814 | 2026-11-27 | 추천 규칙 |
| claude-context | 12,745 | 2026-11-24 |  |
| floorplan | 7,172 | 2026-11-16 |  |

후보(별 순): tt-a1i/archify(101,376), DeusData/codebase-memory-mcp(49,321), xerj-org/xerj(22,690), yusufkaraaslan/Skill_Seekers(15,387), Agents365-ai/drawio-skill(11,012)

계획: 넣기 tt-a1i/archify · 넣기 DeusData/codebase-memory-mcp · 넣기 xerj-org/xerj · yusufkaraaslan/Skill_Seekers 넣고 floorplan 보관

## 4. 디자인·프론트엔드 (지금 7개)
| 도구 | 별 | 최근 업데이트 | 고정 |
|---|---|---|---|
| ui-ux-pro-max-skill | 155,816 | 2026-11-28 | 직접 써 본 특징 |
| taste-skill | 122,913 | 2026-11-26 | 직접 써 본 특징 |
| impeccable | 118,830 | 2026-11-29 | 직접 써 본 특징 |
| figma-context-mcp | 16,335 | 2026-11-15 |  |
| cursor-talk-to-figma-mcp | 7,135 | 2026-07-26 (오래됨) |  |
| shadcn-ui-mcp-server | 3,115 | 2026-10-03 |  |
| unslop-ui | 959 | 2026-11-25 | 직접 써 본 특징 |

후보(별 순): cathrynlavery/diagram-design(75,284), emilkowalski/skills(61,121), alchaincyf/huashu-design(31,225), Appllama/appllama-skills(5,716), nateherkai/scroll-craft(5,573), Manavarya09/design-extract(5,233)

계획: 넣기 cathrynlavery/diagram-design · 넣기 emilkowalski/skills · 넣기 alchaincyf/huashu-design · Appllama/appllama-skills 넣고 cursor-talk-to-figma-mcp 보관 · nateherkai/scroll-craft 넣고 shadcn-ui-mcp-server 보관

## 5. 백엔드·인프라 (지금 6개)
| 도구 | 별 | 최근 업데이트 | 고정 |
|---|---|---|---|
| mcp-toolbox | 17,010 | 2026-11-27 | 추천 규칙 |
| dbhub | 4,021 | 2026-11-25 | 추천 규칙 |
| supabase-mcp | 3,028 | 2026-11-28 |  |
| kubernetes-mcp-server | 2,293 | 2026-11-28 |  |
| mcp-server-kubernetes | 1,615 | 2026-11-18 |  |
| terraform-mcp-server | 1,563 | 2026-11-25 | 추천 규칙 |

후보(별 순): mcp-use/mcp-use(11,017), timescale/pg-aiguide(1,890)

계획: 넣기 mcp-use/mcp-use · 넣기 timescale/pg-aiguide

## 6. QA·테스트 (지금 6개)
| 도구 | 별 | 최근 업데이트 | 고정 |
|---|---|---|---|
| chrome-devtools-mcp | 59,789 | 2026-11-29 | 추천 규칙 |
| open-code-review | 57,178 | 2026-11-26 |  |
| playwright-mcp | 40,283 | 2026-11-27 | 추천 규칙 |
| trailofbits-skills | 8,488 | 2026-11-27 | 추천 규칙 |
| claude-code-security-review | 7,193 | 2026-02-11 (오래됨) | 추천 규칙 |
| tdd-guard | 2,392 | 2026-11-03 |  |

후보(별 순): NVIDIA/SkillSpector(28,154), nyldn/claude-octopus(4,520), kenryu42/cc-safety-net(2,120), hyhmrright/brooks-lint(1,594), keli-wen/agy-staff(944), sno-ai/sno-station-skills(875)

계획: 넣기 NVIDIA/SkillSpector · 넣기 nyldn/claude-octopus · 넣기 kenryu42/cc-safety-net · 넣기 hyhmrright/brooks-lint
