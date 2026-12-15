"""새 도구 하나 재기: 켜 두면 드는 토큰 + 기능 목록 + 역할 범위(스킬·명령·MCP·훅 수)를 기존 36개와 같은 방법으로 잰다.
- 같은 방법 = judgment/review/2026-10-18-measure36/code/measure36.py: 깨끗한 폴더에서 이 도구만 켜고
  (--setting-sources project, 사용자 플러그인 끔, --strict-mcp-config) haiku에게 "ok" 한 마디를 2번 묻고,
  같은 때 잰 '도구 없음'(빈 세션) 값을 뺀다. 2회차 값을 쓴다.
- 기능 목록은 그 실행에서 Claude Code가 알려 준 스킬·명령·MCP 도구 + 저장소 SKILL.md·commands/*.md 설명(build_review.py와 같음).
- 저장소는 저장소 밖 작업 폴더(~/inventory-sandbox)에 받는다. 훅이 있으면 기본은 재지 않고 훅 내용을 보여 준다
  (도구를 켜면 그 훅이 내 컴퓨터에서 실행되므로 사람이 읽고 --run-hooks를 붙여 다시 돌린다).
- 결과: judgment/new-tools/<id>/measure.json (커밋), data/features.json 에 기능 목록 추가(--write)
사용: python data/update/measure_one.py owner/repo [--id 아이디] [--run-hooks] [--write]
"""
import glob, json, os, re, shutil, subprocess, sys, time

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SANDBOX = os.environ.get("INVENTORY_SANDBOX") or os.path.expanduser("~/inventory-sandbox")
CLAUDE = shutil.which("claude") or os.path.expanduser("~/.local/bin/claude.exe")
FEATURES = os.path.join(ROOT, "data", "features.json")
FAKE = "dummy-not-real"
TODAY = time.strftime("%Y-%m-%d")


def gh(path, raw=False):
    cmd = ["gh", "api", path] + (["-H", "Accept: application/vnd.github.raw"] if raw else [])
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        return None
    return r.stdout if raw else json.loads(r.stdout)


def latest_tag(repo):
    rel = gh(f"repos/{repo}/releases/latest")
    if rel and rel.get("tag_name"):
        return rel["tag_name"], (rel.get("published_at") or "")[:10]
    tags = gh(f"repos/{repo}/tags?per_page=1")
    return (tags[0]["name"], None) if tags else (None, None)


def claude_version():
    r = subprocess.run([CLAUDE, "--version"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return (r.stdout.strip().split(" ") or ["?"])[0]


def remove_tree(path):
    """윈도우에서는 .git 안 파일이 읽기 전용이라 그냥 지우면 반쯤 남는다 → 쓰기 가능으로 바꿔 지우고, 남으면 멈춘다"""
    import stat

    def onexc(func, p, exc):
        os.chmod(p, stat.S_IWRITE)
        func(p)
    shutil.rmtree(path, onexc=onexc)
    if os.path.exists(path):
        sys.exit(f"예전에 받은 폴더를 다 못 지웠어요: {path}")


def clone(repo, tid, tag):
    """저장소를 받아 둔다. 이미 받은 것이 다른 버전이면 다시 받는다. 돌려주는 값: (폴더, 커밋, 실제로 받은 버전 이름)"""
    dst = os.path.join(SANDBOX, "repos", tid)
    mark = os.path.join(SANDBOX, "repos", f".{tid}.tag")
    if os.path.isdir(dst) and not os.path.exists(mark):   # 표시 파일이 없던 예전 폴더: 받은 태그를 직접 확인
        have = subprocess.run(["git", "-C", dst, "describe", "--tags", "--exact-match"], capture_output=True, text=True).stdout.strip()
        if have and have == str(tag):
            open(mark, "w", encoding="utf-8").write(str(tag))
    if os.path.isdir(dst) and (not os.path.exists(mark) or open(mark, encoding="utf-8").read().strip() != str(tag)):
        remove_tree(dst)   # 예전에 받은 버전과 최신 버전이 다르면 새로 받기
    if not os.path.isdir(os.path.join(dst, ".git")):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        cmd = ["git", "clone", "--depth", "1"] + (["--branch", tag] if tag else []) + [f"https://github.com/{repo}.git", dst]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0 and tag:   # 태그 이름이 브랜치로 안 받아지면 기본 브랜치로
            r = subprocess.run(cmd[:4] + cmd[6:], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            sys.exit(f"저장소를 못 받았어요: {r.stderr[-300:]}")
        open(mark, "w", encoding="utf-8").write(str(tag))
    head = subprocess.run(["git", "-C", dst, "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    exact = subprocess.run(["git", "-C", dst, "describe", "--tags", "--exact-match"], capture_output=True, text=True).stdout.strip()
    # 태그로 받았으면 그 태그, 기본 브랜치로 받았으면 커밋(화면의 '우리가 확인한 버전'이 실제 잰 코드와 같게)
    return dst, head, exact or f"커밋 {head}"


def detect(root):
    """설치 형태 찾기: 마켓플레이스(플러그인 여러 개) → 플러그인 하나 → 스킬·명령 파일 → MCP 설정."""
    found = {"plugins": [], "skill_files": [], "command_files": [], "mcp": {}, "how": []}
    mk = os.path.join(root, ".claude-plugin", "marketplace.json")
    if os.path.exists(mk):
        d = json.load(open(mk, encoding="utf-8"))
        for p in d.get("plugins", []):
            src = p.get("source")
            if isinstance(src, str) and os.path.isdir(os.path.normpath(os.path.join(root, src))):
                found["plugins"].append(os.path.normpath(os.path.join(root, src)))
        if found["plugins"]:
            found["how"].append(f"marketplace.json 플러그인 {len(found['plugins'])}개(전체 설치 기준)")
    if not found["plugins"] and os.path.exists(os.path.join(root, ".claude-plugin", "plugin.json")):
        found["plugins"].append(root)
        found["how"].append("plugin.json 플러그인 1개")
    if not found["plugins"]:
        # 예제·문서·시험 폴더의 SKILL.md까지 설치하면 토큰이 부풀어서 뺀다
        skip = re.compile(r"[\\/](node_modules|examples?|docs?|tests?|fixtures?|samples?)[\\/]", re.I)
        skills = [f for f in glob.glob(os.path.join(root, "**", "SKILL.md"), recursive=True) if not skip.search(f[len(root):])]
        cmds = [f for f in glob.glob(os.path.join(root, "**", "commands", "*.md"), recursive=True) if not skip.search(f[len(root):])]
        if skills:
            found["skill_files"] = skills
            found["how"].append(f"SKILL.md {len(skills)}개(프로젝트 .claude/skills에 둠)")
        if cmds:
            found["command_files"] = cmds
            found["how"].append(f"명령 파일 {len(cmds)}개(프로젝트 .claude/commands에 둠)")
    mj = os.path.join(root, ".mcp.json")
    if not found["plugins"] and os.path.exists(mj):
        found["mcp"] = json.load(open(mj, encoding="utf-8")).get("mcpServers", {})
        if found["mcp"]:
            found["how"].append(f".mcp.json MCP 서버 {len(found['mcp'])}개")
    return found


def plugin_mcp(d):
    """--strict-mcp-config 에서는 플러그인 안의 MCP가 안 붙어서 .mcp.json / plugin.json mcpServers 를 직접 넘긴다(measure36과 같음)."""
    srcs = []
    if os.path.exists(os.path.join(d, ".mcp.json")):
        srcs.append(json.load(open(os.path.join(d, ".mcp.json"), encoding="utf-8")).get("mcpServers", {}))
    pj = os.path.join(d, ".claude-plugin", "plugin.json")
    if os.path.exists(pj):
        v = json.load(open(pj, encoding="utf-8")).get("mcpServers")
        if isinstance(v, str) and os.path.exists(os.path.join(d, v)):
            srcs.append(json.load(open(os.path.join(d, v), encoding="utf-8")).get("mcpServers", {}))
        elif isinstance(v, dict):
            srcs.append(v)
    out = {}
    for s in srcs:
        out.update(s)
    # 플러그인 폴더 표시는 그 플러그인 자기 폴더로(마켓플레이스 하위 폴더 플러그인이면 저장소 뿌리가 아님, measure36과 같음)
    return json.loads(json.dumps(out).replace("${CLAUDE_PLUGIN_ROOT}", d.replace("\\", "/"))) if out else out


def mcp_commands(found):
    """켜면 실행될 MCP 서버 명령(사람이 먼저 읽게 보여 줌)"""
    servers = dict(found["mcp"])
    for d in found["plugins"]:
        servers.update(plugin_mcp(d))
    out = []
    for name, v in servers.items():
        if isinstance(v, dict) and v.get("command"):
            out.append(f"MCP {name}: {v['command']} {' '.join(map(str, v.get('args', [])))}".strip())
        elif isinstance(v, dict) and v.get("url"):
            out.append(f"MCP {name}: 원격 주소 {v['url']}")
    return out


def own_names(found):
    """이 도구 자신의 플러그인 이름과 스킬·명령 이름(다른 기본 스킬이 불린 것과 구별하려고)"""
    names = set()
    for d in found["plugins"]:
        pj = os.path.join(d, ".claude-plugin", "plugin.json")
        if os.path.exists(pj):
            names.add(str(json.load(open(pj, encoding="utf-8")).get("name") or "").lower())
    names |= {n.lower() for n in skill_descs(found["plugins"])}
    names.discard("")
    return names


def is_own_skill(skill, own):
    """Skill 호출 이름이 이 도구 것인가(예: 'unslop-ui:unslop-ui' → 앞이 플러그인 이름)"""
    s = str(skill or "").lower()
    return bool(s) and (s.split(":")[0] in own or s.split(":")[-1] in own)


def fake_keys(mcp, root):
    """키 자리(${VAR})에는 가짜 값을 넣는다. 플러그인 폴더 표시는 실제 경로로."""
    txt = json.dumps(mcp).replace("${CLAUDE_PLUGIN_ROOT}", root.replace("\\", "/"))
    txt = re.sub(r"\$\{user_config\.[^}]*\}", "", txt)
    txt = re.sub(r"\$\{[A-Z0-9_]+\}", FAKE, txt)
    return json.loads(txt)


def hooks_of(plugins):
    """플러그인의 훅(이벤트별 개수와 실행 명령)"""
    ev, cmds = {}, []
    for d in plugins:
        srcs = []
        hj = os.path.join(d, "hooks", "hooks.json")
        if os.path.exists(hj):
            srcs.append(json.load(open(hj, encoding="utf-8")).get("hooks", {}))
        pj = os.path.join(d, ".claude-plugin", "plugin.json")
        if os.path.exists(pj):
            h = json.load(open(pj, encoding="utf-8")).get("hooks")
            if isinstance(h, dict):
                srcs.append(h)
            elif isinstance(h, str) and os.path.exists(os.path.join(d, h)):
                srcs.append(json.load(open(os.path.join(d, h), encoding="utf-8")).get("hooks", {}))
        for s in srcs:
            for event, groups in s.items():
                for g in groups if isinstance(groups, list) else []:
                    for h in g.get("hooks", []) if isinstance(g, dict) else []:
                        ev[event] = ev.get(event, 0) + 1
                        cmds.append(f"{event}: {h.get('command') or h.get('type')}")
    return ev, cmds


# Claude 앱(데스크톱·VS Code 등) 안에서 이 스크립트를 돌리면 앱이 넣어 둔 환경 변수가 그대로 물려 들어가서
# 잰 Claude Code도 "앱 안"처럼 켜진다 → 앱 전용 도구·스킬이 붙어 빈 세션이 커짐
# (12/13 같은 CLI 2.1.318로 실측: 앱 안 32,913토큰·도구 26개 / 터미널 18,675토큰·도구 25개, 차이는 Artifact 도구+스킬 2개).
# 도구 하나하나의 증가량은 같은 날 같은 환경의 빈 세션과 빼서 구하니 어디서 돌려도 거의 같지만,
# 빈 세션 값 자체(compat.json criteria.empty_session_tokens)는 어디서 돌렸는지에 따라 달라진다.
# 그래서 앱이 넣는 변수는 빼고, 로그인용(API 키·토큰·설정 폴더)만 남겨 늘 터미널과 같은 조건으로 잰다.
KEEP_ENV = {"ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CONFIG_DIR"}


def clean_env():
    env = {k: v for k, v in os.environ.items()
           if k in KEEP_ENV or not (k.upper().startswith(("CLAUDE", "ANTHROPIC", "MCP_"))
                                    or k.upper() in ("DISABLE_MICROCOMPACT", "DISABLE_AUTOUPDATER"))}
    env.update(MCP_CONNECTION_NONBLOCKING="0", DO_NOT_TRACK="1")
    return env


def run_once(cwd, plugins, mcp, label, rep):
    """measure36.run 과 같은 명령으로 한 번 잰다"""
    settings = {"enabledPlugins": {}}
    cmd = [CLAUDE, "-p", "Reply with exactly one word: ok", "--setting-sources", "project", "--settings", json.dumps(settings),
           "--strict-mcp-config", "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--include-hook-events",
           "--model", "haiku", "--max-turns", "1", "--permission-mode", "bypassPermissions"]
    for d in plugins:
        cmd += ["--plugin-dir", d]
    if mcp:
        cmd += ["--mcp-config", json.dumps({"mcpServers": mcp})]
    env = clean_env()
    t0 = time.time()
    try:
        r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
        out = r.stdout
    except subprocess.TimeoutExpired as ex:
        out = ex.stdout if isinstance(ex.stdout, str) else (ex.stdout or b"").decode("utf-8", "replace")
    init = result = None
    hooks_bad = []
    for line in out.splitlines():
        try:
            e = json.loads(line)
        except Exception:
            continue
        if e.get("type") == "system" and e.get("subtype") == "init":
            init = e
        elif e.get("type") == "result":
            result = e
        elif e.get("type") == "system" and e.get("subtype") == "hook_response":
            if e.get("outcome") not in ("success", None) or str(e.get("exit_code")) not in ("0", "None"):
                hooks_bad.append({"hook": e.get("hook_name"), "exit": e.get("exit_code")})
    if "hit your" in ((result or {}).get("result") or ""):
        sys.exit(f"사용 한도에 걸려 멈춤: {label}_{rep}")
    u = (result or {}).get("usage", {}) or {}
    tools = (init or {}).get("tools", [])
    return {"label": label, "rep": rep, "wall_s": round(time.time() - t0, 1),
            "context_in_tokens": sum((u.get(k) or 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")),
            "skills": (init or {}).get("skills", []), "slash_commands": (init or {}).get("slash_commands", []),
            "agents_count": len((init or {}).get("agents", [])), "mcp_tools": [x for x in tools if str(x).startswith("mcp__")],
            "mcp_servers": (init or {}).get("mcp_servers"), "hooks_bad": hooks_bad, "ok": bool(result and init)}


def baseline(ver):
    """빈 세션 값(같은 Claude Code 버전이면 그날 잰 값을 다시 씀)"""
    cache = os.path.join(SANDBOX, "results", f"_none_{ver}_{TODAY}.json")
    if os.path.exists(cache):
        return json.load(open(cache, encoding="utf-8"))
    cwd = os.path.join(SANDBOX, "cwd", "_none")
    os.makedirs(cwd, exist_ok=True)
    runs = [run_once(cwd, [], {}, "_none", i) for i in (1, 2)]
    # 기존 측정처럼 두 번 값이 거의 같아야 믿고 쓴다(10/18·11/21 모두 차이 몇 토큰). 실패하면 저장하지 않고 멈춘다
    if not all(r["ok"] and r["context_in_tokens"] > 0 for r in runs):
        sys.exit("빈 세션 재기 실패(Claude Code 응답 없음) → 잠시 뒤 다시 돌리세요")
    if abs(runs[0]["context_in_tokens"] - runs[1]["context_in_tokens"]) > 20:
        sys.exit(f"빈 세션 값이 두 번 다르게 나왔어요({runs[0]['context_in_tokens']} / {runs[1]['context_in_tokens']}) → 다시 돌리세요")
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    json.dump(runs, open(cache, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return runs


def skill_descs(roots):
    """SKILL.md 와 commands/*.md 에서 이름·설명(build_review.skill_descs 와 같음)"""
    out = {}
    for r in roots:
        files = glob.glob(os.path.join(r, "**", "SKILL.md"), recursive=True) + glob.glob(os.path.join(r, "**", "commands", "*.md"), recursive=True)
        for f in files:
            if "node_modules" in f:
                continue
            txt = open(f, encoding="utf-8", errors="ignore").read()
            m = re.match(r"---\s*\n(.*?)\n---", txt, re.S)
            fm = m.group(1) if m else ""
            nm = re.search(r"^name:\s*(.+)$", fm, re.M)
            ds = re.search(r"^description:\s*(.+?)(?=\n[a-z_-]+:|\Z)", fm, re.M | re.S)
            name = (nm.group(1).strip().strip("\"'") if nm else os.path.basename(os.path.dirname(f)) if f.endswith("SKILL.md") else os.path.splitext(os.path.basename(f))[0])
            out[name] = re.sub(r"\s+", " ", ds.group(1)).strip().strip("\"'>|- ")[:400] if ds else ""
    return out


def measure(repo, tid=None, run_hooks=False):
    info = gh(f"repos/{repo}")
    if not info:
        sys.exit(f"저장소를 못 읽었어요: {repo}")
    tid = tid or info["name"].lower()
    tag, published = latest_tag(repo)
    root, head, version = clone(repo, tid, tag)
    found = detect(root)
    ev, hook_cmds = hooks_of(found["plugins"])
    mcp_cmds = mcp_commands(found)
    out_dir = os.path.join(ROOT, "judgment", "new-tools", tid)
    os.makedirs(out_dir, exist_ok=True)
    res = {"id": tid, "repo": info["full_name"], "version": version, "release_at": published if version == tag else None,
           "commit": head, "measured_at": TODAY, "install_how": found["how"], "hooks": ev, "hook_commands": hook_cmds,
           "mcp_commands": mcp_cmds, "status": None, "needs_ok": False, "tokens": None}
    if not found["how"]:
        res["status"] = "설치 형태를 못 찾음(플러그인·SKILL.md·.mcp.json 없음) → 토큰은 못 잼, 기능 목록은 README로만"
    elif (hook_cmds or mcp_cmds) and not run_hooks:
        # 훅과 MCP 서버(npx 등)는 켜는 순간 내 컴퓨터에서 실행되므로 사람이 먼저 읽는다
        res["needs_ok"] = True
        res["status"] = "켜면 실행되는 명령(훅·MCP)이 있어 재기 전에 멈춤: 명령을 읽고 괜찮으면 --run-hooks로 다시 돌리세요"
    if res["status"]:
        json.dump(res, open(os.path.join(out_dir, "measure.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        return res

    cwd = os.path.join(SANDBOX, "cwd", tid)
    shutil.rmtree(cwd, ignore_errors=True)
    os.makedirs(cwd, exist_ok=True)
    for f in found["skill_files"]:   # 스킬 폴더를 통째로 프로젝트 범위에 둔다(이름이 겹치면 뒤에 번호)
        src = os.path.dirname(f)
        name, n = os.path.basename(src), 2
        while os.path.exists(os.path.join(cwd, ".claude", "skills", name)):
            name, n = f"{os.path.basename(src)}-{n}", n + 1
        shutil.copytree(src, os.path.join(cwd, ".claude", "skills", name))
    for f in found["command_files"]:
        os.makedirs(os.path.join(cwd, ".claude", "commands"), exist_ok=True)
        shutil.copy(f, os.path.join(cwd, ".claude", "commands", os.path.basename(f)))
    mcp = dict(found["mcp"])
    for d in found["plugins"]:
        mcp.update(plugin_mcp(d))
    mcp = fake_keys(mcp, root) if mcp else {}

    ver = claude_version()
    base = baseline(ver)
    runs = [run_once(cwd, found["plugins"], mcp, tid, i) for i in (1, 2)]
    b2, t2 = base[1], runs[1]
    res["claude_code"] = ver
    res["baseline"] = [x["context_in_tokens"] for x in base]
    res["runs"] = [x["context_in_tokens"] for x in runs]
    res["tokens"] = max(t2["context_in_tokens"] - b2["context_in_tokens"], 0) if t2["ok"] and b2["ok"] else None
    res["spread"] = abs(runs[0]["context_in_tokens"] - runs[1]["context_in_tokens"])
    base_skills, base_cmds = set(b2["skills"]), set(b2["slash_commands"])
    new_skills = [s for s in t2["skills"] if s not in base_skills]
    new_cmds = [c for c in t2["slash_commands"] if c not in base_cmds]
    res["scope"] = {"skills": len(new_skills), "agents": max(t2["agents_count"] - b2["agents_count"], 0),
                    "commands": len(new_cmds), "mcp": len(t2["mcp_tools"]), "hooks_total": sum(ev.values()), "hook_events": ev}
    res["mcp_servers"] = [(m.get("name"), m.get("status")) for m in (t2.get("mcp_servers") or [])]
    res["hooks_bad"] = runs[0]["hooks_bad"] + runs[1]["hooks_bad"]
    roots = found["plugins"] + ([os.path.join(cwd, ".claude")] if os.path.isdir(os.path.join(cwd, ".claude")) else [])
    feats = skill_descs(roots)
    for s in new_skills:            # Claude Code가 불러왔다고 알려 준 것 중 설명을 못 찾은 것도 이름은 남긴다
        feats.setdefault(s.split(":")[-1], "")
    for x in t2["mcp_tools"]:
        feats.setdefault("mcp:" + x.split("__", 2)[-1], "")
    res["features"] = feats
    bad = [n for n, s in res["mcp_servers"] if s not in ("connected", None)]
    if res["tokens"] is None:
        res["status"] = "재기 실패(Claude Code 응답 없음)"
    elif bad:
        res["status"] = f"재긴 했지만 MCP 서버가 안 붙음({', '.join(bad)}) → 키·로그인이 필요할 수 있어 토큰·기능이 실제보다 적을 수 있음"
    elif res["spread"] > 50:
        res["status"] = f"재긴 했지만 두 번 값 차이가 큼({res['runs'][0]} / {res['runs'][1]}) → 다시 재 보세요"
    else:
        res["status"] = "잼"
    json.dump(res, open(os.path.join(out_dir, "measure.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return res


def save_features(repo, feats):
    d = json.load(open(FEATURES, encoding="utf-8")) if os.path.exists(FEATURES) else {}
    d[repo] = feats
    json.dump(d, open(FEATURES, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    repo = sys.argv[1]
    tid = sys.argv[sys.argv.index("--id") + 1] if "--id" in sys.argv else None
    r = measure(repo, tid, "--run-hooks" in sys.argv)
    print(f"{r['id']}: {r['status']} · 토큰 {r['tokens']} · 설치 {r['install_how']} · 훅 {r['hooks']}")
    for h in (r["hook_commands"] + r.get("mcp_commands", []))[:30]:
        print("  실행될 명령:", h)
    if r.get("features") and "--write" in sys.argv:
        save_features(r["repo"], r["features"])
        print("기능 목록을 data/features.json 에 넣었어요")
