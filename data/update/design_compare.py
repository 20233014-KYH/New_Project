"""디자인 도구 기준점 비교: 시험 8(judgment/experiments/2026-11-24-design)의 과제·채점기·결과를 기준점으로,
새 디자인 도구가 기존 도구들 사이 어디쯤인지 본다. 디자인은 추천 엔진에 넣지 않고 도구 상세의 '직접 써 본 특징'에만 쓴다.
1) 다듬기(정답 있음, 자동): 결함을 심은 화면(fixture_d1)을 이 도구로 다듬게 하고 같은 채점기(grade.js)로
   정답 결함 7개 중 고친 수(김용현 기준 #34)를 센다 → 기존 점수(기본 기능 4·5, impeccable 6·4, ui-ux-pro-max 6·6 …)와 비교
   - 그냥 부탁 1번(도구가 알아서 쓰이나) + 이름 불러 2번(시험 8의 *_call과 같은 방식)
2) 새 랜딩 페이지(취향): 같은 커피 로스터리 페이지를 이름 불러 1번 만들고, 형원이 순위를 매긴 기준 화면 4장과 짝지어 비교
   - 비교는 그림을 보는 AI(Claude sonnet). 먼저 AI가 기준 4장끼리 비교해 형원 순위(C>D>A>B)를 똑같이 맞추는지 확인(보정)
   - 맞추면: 새 화면을 4장과 한 장씩, 좌우를 바꿔 두 번씩 비교해 위치를 정함 → '형원 기준에 맞춘 AI 비교(추정)'
   - 못 맞추면: AI 비교는 쓰지 않고 검토 대기 목록에 '디자인' 줄로 넣어 사람이 나중에 가리고 봄
3) 결과: judgment/new-tools/<id>/design.json, --write면 tool_traits.json에 특징 초안 + 검토 대기 목록에 '디자인' 줄
사용: python data/update/design_compare.py owner/repo [--id 아이디] [--write]
"""
import glob, json, os, re, shutil, subprocess, sys, tempfile, time
from itertools import combinations

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import measure_one as MO
import review_queue as RQ

EXP = os.path.join(ROOT, "judgment", "experiments", "2026-11-24-design")
SB = os.path.join(MO.SANDBOX, "design")
NM = os.path.join(MO.SANDBOX, "node", "node_modules")
CLEAN = os.path.expanduser("~/.claude-clean")
TODAY = time.strftime("%Y-%m-%d")
CALIB = os.path.join(ROOT, "judgment", "new-tools", "_design_calibration.json")
# 형원이 가리고 매긴 'AI 티가 덜 나는' 순위(시험 8 README): taste-skill(C) > impeccable(D) > ui-ux-pro-max(A) > 기본 기능(B)
HUMAN_ORDER = ["taste_call", "impeccable", "uiux_call", "none"]
NAMES = {"taste_call": "taste-skill", "impeccable": "impeccable", "uiux_call": "ui-ux-pro-max", "none": "기본 기능"}
TASKS = {
    "d1": "이 폴더의 index.html 화면을 더 좋게 다듬어 줘. 내용과 기능은 그대로 두고, 결과도 index.html 한 파일로 남겨 줘.",
    "d3": "작은 커피 로스터리의 랜딩 페이지를 만들어 줘. 이 폴더에 index.html 한 파일로 만들어 줘. 사진 파일은 없어도 돼요.",
}
JUDGE_PROMPT = ("이 폴더의 그림 두 장(1.png, 2.png)은 같은 부탁('작은 커피 로스터리의 랜딩 페이지')으로 만든 웹페이지 화면이에요. "
                "Read 도구로 두 그림을 모두 본 뒤, 어느 쪽이 'AI가 만든 티'가 덜 나는지 고르세요. "
                "AI 티란 누가 만들어도 비슷해 보이는 흔한 템플릿 느낌을 말해요. 사람이 실제 가게를 위해 만든 것 같은 쪽을 고르세요. "
                "답은 JSON 하나만: {\"pick\": \"1\" 또는 \"2\", \"why\": \"한 문장\"}")


def ensure_node():
    if not os.path.isdir(os.path.join(NM, "playwright-core")) or not os.path.isdir(os.path.join(NM, "axe-core")):
        os.makedirs(os.path.dirname(NM), exist_ok=True)
        subprocess.run(["npm", "install", "--no-audit", "--no-fund", "--prefix", os.path.dirname(NM), "playwright-core", "axe-core"],
                       capture_output=True, text=True, shell=True)


def run_claude_task(cwd, prompt, plugins):
    """시험 8 run_one과 같은 조건(깨끗한 설정, sonnet, 도구는 --plugin-dir로 이 실행에만)"""
    cmd = [MO.CLAUDE, "-p", prompt, "--setting-sources", "project", "--settings", "{}", "--strict-mcp-config",
           "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--model", "sonnet",
           "--max-turns", "80", "--permission-mode", "bypassPermissions"]
    for p in plugins:
        cmd += ["--plugin-dir", p]
    t0 = time.time()
    try:
        r = subprocess.run(cmd, cwd=cwd, env=dict(os.environ, CLAUDE_CONFIG_DIR=CLEAN), capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=3000)
        out = r.stdout
    except subprocess.TimeoutExpired as ex:
        out = ex.stdout if isinstance(ex.stdout, str) else (ex.stdout or b"").decode("utf-8", "replace")
    skills, usage, result = [], {}, ""
    for line in out.splitlines():
        try:
            e = json.loads(line)
        except Exception:
            continue
        if e.get("type") == "assistant":
            for c in (e.get("message") or {}).get("content", []):
                if isinstance(c, dict) and c.get("type") == "tool_use" and c.get("name") == "Skill":
                    skills.append((c.get("input") or {}).get("skill") or (c.get("input") or {}).get("command"))
        elif e.get("type") == "result":
            usage, result = e.get("usage") or {}, e.get("result") or ""
    if "hit your" in result:
        sys.exit("사용 한도에 걸려 멈춤")
    u = {k: usage.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")}
    return {"sec": round(time.time() - t0), "skills": skills, "total_tokens": sum(u.values())}


def grade(task, html, out_json, shot=None):
    args = ["node", os.path.join(EXP, "grade.js"), task, html, out_json] + ([shot] if shot else [])
    subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", env=dict(os.environ, NM=NM))
    try:
        return json.load(open(out_json, encoding="utf-8"))
    except Exception:
        return {}


def split7(g):
    """정답 결함 1~7번 점수(7점)와 취향 8~10번(참고)"""
    c = list((g.get("checks") or {}).values())
    return sum(c[:7]), sum(c[7:])


def anchor_d1():
    """기준점: 시험 8의 다듬기 정답 결함 점수(조건별 2번)"""
    out = {}
    for f in sorted(glob.glob(os.path.join(EXP, "results", "d1_*_grade.json"))):
        cond = re.match(r"d1_(.+)_r\d+_grade\.json", os.path.basename(f)).group(1)
        out.setdefault(cond, []).append(split7(json.load(open(f, encoding="utf-8")))[0])
    return out


def ai_pick(img1, img2):
    """그림 두 장 중 AI 티가 덜 나는 쪽(1 또는 2)"""
    d = tempfile.mkdtemp(prefix="dj_")
    shutil.copy(img1, os.path.join(d, "1.png"))
    shutil.copy(img2, os.path.join(d, "2.png"))
    for attempt in range(2):
        r = subprocess.run([MO.CLAUDE, "-p", "--model", "sonnet", "--output-format", "json", "--setting-sources", "project",
                            "--settings", "{}", "--strict-mcp-config", "--allowedTools", "Read", "--max-turns", "6"],
                           input=JUDGE_PROMPT, cwd=d, env=dict(os.environ, CLAUDE_CONFIG_DIR=CLEAN),
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
        try:
            text = json.loads(r.stdout).get("result", "")
            m = re.search(r"\{[^{}]*\"pick\"[^{}]*\}", text, re.S)
            j = json.loads(m.group(0))
            if str(j.get("pick")) in ("1", "2"):
                return str(j["pick"]), j.get("why", "")
        except Exception:
            continue
    return None, "답을 못 받음"


def anchors_png():
    key = json.load(open(os.path.join(EXP, "blind", "key.json"), encoding="utf-8"))
    return {cond: os.path.join(EXP, "blind", f"d3_{cond}_r1.png") for cond in key.values()}


def calibrate():
    """AI가 기준 4장끼리 비교해 형원 순위를 맞추는지(짝 6개 × 좌우 2번 = 12번). 같은 비교 지시문이면 저장한 결과를 다시 씀.
    통과 조건: AI 순위가 형원 순위와 같고, 12번 중 10번 이상이 형원 순위와 같은 쪽을 골랐고, 답을 못 받은 비교가 없을 것
    (순위 하나만 맞추면 우연히도 1/24로 통과할 수 있어서)"""
    import hashlib
    ph = hashlib.sha1(JUDGE_PROMPT.encode("utf-8")).hexdigest()[:10]
    if os.path.exists(CALIB):
        c = json.load(open(CALIB, encoding="utf-8"))
        if c.get("prompt_hash") == ph:
            return c
    pngs = anchors_png()
    wins = {c: 0 for c in pngs}
    log = []
    for a, b in combinations(pngs, 2):
        for x, y in ((a, b), (b, a)):
            pick, why = ai_pick(pngs[x], pngs[y])
            w = x if pick == "1" else y if pick == "2" else None
            if w:
                wins[w] += 1
            log.append({"1": x, "2": y, "pick": w, "why": why})
    order = sorted(wins, key=lambda c: -wins[c])
    ties = len(set(wins.values())) < len(wins)
    rank = {c: i for i, c in enumerate(HUMAN_ORDER)}
    agree = sum(1 for x in log if x["pick"] and x["pick"] == min(x["1"], x["2"], key=lambda c: rank[c]))
    missing = sum(1 for x in log if not x["pick"])
    res = {"date": TODAY, "prompt_hash": ph, "wins": wins, "ai_order": order, "human_order": HUMAN_ORDER,
           "agree_with_human": f"{agree}/{len(log)}", "missing": missing,
           "pass": order == HUMAN_ORDER and not ties and agree >= 10 and missing == 0, "log": log}
    os.makedirs(os.path.dirname(CALIB), exist_ok=True)
    json.dump(res, open(CALIB, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return res


def main():
    repo = sys.argv[1]
    info = MO.gh(f"repos/{repo}")
    tid = sys.argv[sys.argv.index("--id") + 1] if "--id" in sys.argv else info["name"].lower()
    tag, _ = MO.latest_tag(repo)
    root, _, version = MO.clone(repo, tid, tag)
    tag = version   # 실제로 받은 버전(태그로 못 받았으면 커밋)
    found = MO.detect(root)
    if not found["plugins"]:
        sys.exit("플러그인 형태가 아니라 --plugin-dir로 불러올 수 없어요(스킬 파일만 있는 도구는 아직 자동 비교를 못 해요)")
    # 남의 플러그인을 모든 권한으로 여러 턴 돌리므로, 훅·MCP 서버 명령이 있으면 사람이 읽고 --run-hooks를 붙여야 돌린다
    _, hook_cmds = MO.hooks_of(found["plugins"])
    mcp_cmds = MO.mcp_commands(found)
    if (hook_cmds or mcp_cmds) and "--run-hooks" not in sys.argv:
        for h in hook_cmds + mcp_cmds:
            print("  실행될 명령:", h)
        sys.exit("이 도구는 켜면 위 명령이 내 컴퓨터에서 실행돼요. 읽어 보고 괜찮으면 --run-hooks를 붙여 다시 돌리세요")
    own = MO.own_names(found)   # 이 도구 자신의 플러그인·스킬 이름(다른 기본 스킬이 불린 것과 구별)
    ensure_node()
    work = os.path.join(SB, tid)
    os.makedirs(work, exist_ok=True)
    out_dir = os.path.join(ROOT, "judgment", "new-tools", tid)
    os.makedirs(out_dir, exist_ok=True)
    res = {"id": tid, "repo": repo, "version": tag, "date": TODAY, "runs": []}

    # 1) 다듬기: 그냥 부탁 2번(시험 8의 impeccable처럼). 그냥 부탁해서 도구가 안 불리면 이름 불러 2번 더(시험 8의 *_call처럼)
    call = f"{info['name']} 스킬을 써서 "

    def d1(cond, rep, pre):
        cwd = os.path.join(work, f"d1_{cond}_r{rep}")
        shutil.rmtree(cwd, ignore_errors=True)
        shutil.copytree(os.path.join(EXP, "fixture_d1"), cwd)
        r = run_claude_task(cwd, pre + TASKS["d1"], found["plugins"])
        g = grade("d1", os.path.join(cwd, "index.html"), os.path.join(cwd, "grade.json")) if os.path.exists(os.path.join(cwd, "index.html")) else {}
        core, taste = split7(g) if g else (None, None)
        res["runs"].append({"task": "d1", "cond": cond, "rep": rep, **r, "core7": core, "taste3": taste, "content_ok": g.get("contentOk")})
        print(f"[다듬기] {cond} r{rep}: 정답 결함 {core}/7 · 취향 {taste}/3 · 스킬 {r['skills']} · 토큰 {r['total_tokens']:,} · {r['sec']}초", flush=True)

    def used_own(run):
        return any(MO.is_own_skill(s, own) for s in run["skills"])

    d1("natural", 1, "")
    d1("natural", 2, "")
    if not any(used_own(x) for x in res["runs"]):   # 그냥 부탁해서는 한 번도 안 불렸으면 이름 불러 2번
        d1("call", 1, call)
        d1("call", 2, call)
    for x in res["runs"]:
        x["used_tool"] = used_own(x)

    # 2) 새 랜딩 페이지: 이름 불러 1번 + 스크린샷
    cwd = os.path.join(work, "d3_call_r1")
    shutil.rmtree(cwd, ignore_errors=True)
    os.makedirs(cwd)
    r = run_claude_task(cwd, call + TASKS["d3"], found["plugins"])
    shot = os.path.join(out_dir, "d3_call_r1.png")
    g3 = grade("d3", os.path.join(cwd, "index.html"), os.path.join(cwd, "grade.json"), shot) if os.path.exists(os.path.join(cwd, "index.html")) else {}
    res["runs"].append({"task": "d3", "cond": "call", "rep": 1, **r, "ai_look_flags": g3.get("aiLook"),
                        "used_tool": any(MO.is_own_skill(s, own) for s in r["skills"])})
    print(f"[새 페이지] 스킬 {r['skills']} · 토큰 {r['total_tokens']:,} · {r['sec']}초", flush=True)
    base_tok = json.load(open(os.path.join(EXP, "results", "d3_none_r1.json"), encoding="utf-8"))["total_tokens"]
    res["d3_token_ratio"] = round(r["total_tokens"] / base_tok, 1) if base_tok else None

    # 3) 기준점 비교(보정 먼저)
    cal = calibrate()
    res["calibration"] = {k: cal[k] for k in ("date", "ai_order", "human_order", "pass", "wins")}
    print(f"[보정] AI 순위 {[NAMES[c] for c in cal['ai_order']]} / 형원 순위 {[NAMES[c] for c in HUMAN_ORDER]} → {'맞음' if cal['pass'] else '안 맞음'}")
    beats = None
    d3_used = res["runs"][-1]["used_tool"]
    if cal["pass"] and os.path.exists(shot) and d3_used:
        pngs, beats, log = anchors_png(), 0, []
        for cond in HUMAN_ORDER:
            w = 0
            for x, y in ((shot, pngs[cond]), (pngs[cond], shot)):
                pick, why = ai_pick(x, y)
                new_won = (pick == "1" and x == shot) or (pick == "2" and y == shot)
                w += new_won
                log.append({"vs": cond, "new_first": x == shot, "new_won": new_won, "why": why})
            beats += 1 if w == 2 else 0.5 if w == 1 else 0
        res["d3_vs_anchors"] = log
        res["d3_beats"] = beats
        print(f"[새 페이지] 기준 4장 중 {beats}장보다 AI 티가 덜 난다고 AI가 봄(추정)")

    # 4) 특징 초안
    d1runs = [x for x in res["runs"] if x["task"] == "d1"]
    nat_used = [x for x in d1runs if x["cond"] == "natural" and x["used_tool"]]
    call_used = [x for x in d1runs if x["cond"] == "call" and x["used_tool"]]
    used = nat_used or call_used   # 도구가 실제로 불린 실행만 도구 점수로 씀
    anc = anchor_d1()
    if nat_used:
        how = ("\"화면을 다듬어 줘\"처럼 그냥 부탁해도 알아서 쓰였어요" if len(nat_used) == 2
               else "그냥 부탁하면 쓰일 때도 있고 안 쓰일 때도 있었어요(2번 중 1번)")
    elif call_used:
        how = f"그냥 부탁하면 쓰이지 않았어요. \"{info['name']} 스킬을 써서\"처럼 이름을 불러야 해요"
    else:
        how = "이름을 불러도 이 도구의 스킬이 쓰이지 않았어요"
    base = f"(기본 기능 {' · '.join(map(str, anc.get('none', [])))}개, ui-ux-pro-max {' · '.join(map(str, anc.get('uiux_call', [])))}개, 11/24 시험 기준)"
    scores = [f"{x['core7']}" + ("(내용 일부를 지움)" if x.get("content_ok") is False else "") for x in used if x["core7"] is not None]
    points = [f"이미 만든 화면 다듬기: 정답 있는 결함 7개 중 {' · '.join(scores)}개 {base}" if scores
              else "이미 만든 화면 다듬기: 도구가 쓰인 실행이 없어 점수를 못 냈어요"]
    if beats is not None:
        points.append(f"새 페이지의 AI 티: 가리고 본 기존 4장 중 {beats:g}장보다 덜 난다고 AI가 봤어요(형원 기준에 맞춘 AI 비교, 추정)")
    elif not d3_used:
        points.append("새 페이지: 이름을 불러도 이 도구가 쓰이지 않아 비교하지 않았어요")
    else:
        points.append("새 페이지의 AI 티: 아직 비교 전이에요(사람이 가리고 볼 예정)")
    ratio = res.get("d3_token_ratio")
    trait = {"tested": f"기준점 비교 · {TODAY} (시험 8 과제, 사람 검토 전)", "how": how, "points": points,
             "cost": (f"새 페이지 한 번에 약 {max(1, round(res['runs'][-1]['sec'] / 60))}분 · "
                      + (f"토큰 약 {ratio}배 (기본 기능 대비, 1번만 재서 참고값)" if ratio else "토큰은 비교 못 함")),
             "note": "디자인은 사람마다 좋아하는 게 달라서 추천하지 않고 특징만 보여 줘요."}
    res["trait_draft"] = trait
    json.dump(res, open(os.path.join(out_dir, "design.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("[특징 초안]", json.dumps(trait, ensure_ascii=False))
    if "--write" in sys.argv:
        tp = os.path.join(ROOT, "web", "app", "src", "data", "tool_traits.json")
        d = json.load(open(tp, encoding="utf-8"))
        d["traits"][tid] = trait
        json.dump(d, open(tp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        RQ.append([{"넣은날": TODAY, "종류": "디자인", "도구A": tid, "지금 판정": " / ".join(points),
                    "판정1": "AI 비교 보정 " + ("맞음" if cal["pass"] else "안 맞음 → 사람이 가리고 볼 것"),
                    "판정1 이유": f"새 페이지 화면: judgment/new-tools/{tid}/d3_call_r1.png, 기준 4장: judgment/experiments/2026-11-24-design/blind/"}])
        print("tool_traits.json과 검토 대기 목록에 넣었어요")


if __name__ == "__main__":
    main()
