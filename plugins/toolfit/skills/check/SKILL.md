---
name: check
description: 툴핏(ToolFit) 점검. 이 컴퓨터에 설치해 둔 Claude Code 플러그인·스킬·MCP 서버가 서로 겹쳐서 토큰을 낭비하는지 툴핏 판정으로 알려 줘요. Use when the user asks whether their installed Claude Code tools overlap or waste tokens, or asks for 툴핏 / ToolFit / 도구 겹침 점검.
argument-hint: "[도구 이름 ...]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs")
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs" *)
---

# 툴핏 점검

1. 아래 명령을 그대로 실행해요. 사용자가 도구 이름을 적었으면 뒤에 붙여요(그러면 설치 목록은 읽지 않고 적은 도구끼리만 봐요).

   ```
   node "${CLAUDE_PLUGIN_ROOT}/scripts/check.mjs" $ARGUMENTS
   ```

2. 출력은 고치거나 줄이지 말고 그대로 보여 줘요. 그 아래에 한두 문장으로 무엇부터 보면 좋은지만 덧붙여요(예: '겹침' 짝이 있으면 그 짝부터).
3. 어느 도구를 끌지는 사용자가 정해요. `claude plugin disable` 같은 명령을 대신 실행하거나 설정 파일을 고치지 마세요. 사용자가 끄겠다고 하면 명령만 알려 줘요.
4. 이 점검은 이 컴퓨터의 설치 기록(`~/.claude/plugins/installed_plugins.json`, `~/.claude.json`, `.mcp.json`, 스킬 폴더)만 읽고 아무 데도 보내지 않아요. 판정은 도움말이며 보증이 아니에요. '툴핏 목록에 없는 것'은 판정 정보가 없다는 뜻이지 안전하다는 뜻이 아니에요.
5. `node`를 찾을 수 없다는 오류가 나면: Node.js 18 이상을 설치하거나, 사이트 https://toolfit-kr.vercel.app/box 에서 도구를 직접 담아 보라고 안내해요.
