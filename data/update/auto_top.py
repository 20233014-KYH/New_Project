"""분야마다 상위 N개(기본 10개) 자동 유지. 규칙은 data/update/top_rules.json.
한 번 돌면:
1) 후보 찾기: GitHub에서 Claude Code 관련 주제의 저장소 중 별 min_stars 이상, 최근 active_days일 안에 업데이트된 것
2) 거르기·분야 정하기: Claude(sonnet)가 README 앞부분을 읽고 'Claude Code에 넣어 쓰는 도구인가', '6개 분야 중 어디인가'를 정함
   (한 번 정한 결과는 ~/inventory-sandbox/top_state.json에 저장해 다시 묻지 않음. AI가 정한 것이라 보고서에 '분야 추정'으로 적음)
3) 줄 세우기(분야마다): 상위 = 최근 업데이트된 것 중 별 많은 순. 고정 도구(직접 시험·추천 규칙·직접 써 본 특징)는 순위와 상관없이 남김
   - 자리가 비면 별 많은 후보부터 넣고, 꽉 찼으면 새 후보가 맨 아래(고정 아닌) 도구보다 별이 replace_margin(20%) 이상 많을 때만 바꿈
     (맨 아래 도구가 active_days 동안 업데이트가 없으면 이 조건 없이 바꿈)
4) 넣기: new_tool.add(재기·Claude 3번 판정·소개 초안·검토 대기). 한 번에 max_new_per_run개까지.
   훅·MCP 명령이 있는 도구는 사람이 읽어야 해서 자동으로 넣지 않고 보고서의 '사람 확인 필요'에 적음
5) 빼기 = 보관: 밀려난 도구는 화면에서 빠지지만 data/archive/<id>.json에 판정·검토 기록을 모두 남김.
   다시 순위 안에 들면 새로 재고 판정하되, 예전에 사람이 검토·직접 시험한 판정은 그대로 살림
6) 보고서: data/update/top_report_<날짜>.md (분야별 순위, 넣은 것·뺀 것·못 넣은 것과 이유)
사용: python data/update/auto_top.py            # 미리보기: 계획과 보고서만(재기·카탈로그 변경 없음)
      python data/update/auto_top.py --apply    # 실제로 넣고 빼기
      python data/update/auto_top.py --apply --pr   # 그리고 브랜치·커밋·PR
      --max N 을 붙이면 이번만 넣는 수 상한을 바꿈
"""
import datetime, json, os, re, subprocess, sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import new_tool as NT
import measure_one as MO
import review_queue as RQ

D = os.path.join(ROOT, "web", "app", "src", "data")
S = os.path.join(ROOT, "server", "sample-data")
ARCHIVE = os.path.join(ROOT, "data", "archive")
STATE = os.path.join(MO.SANDBOX, "top_state.json")   # 후보 분류 결과·못 넣은 후보 기록(이 컴퓨터에만 두는 캐시, 커밋 안 함)
RULES = json.load(open(os.path.join(HERE, "top_rules.json"), encoding="utf-8"))
TODAY = datetime.date.today()
load, save = NT.load, NT.save


def days_ago(iso):
    try:
        return (TODAY - datetime.date.fromisoformat(str(iso)[:10])).days
    except Exception:
        return 10 ** 6


def pinned_ids(entries):
    """고정 도구: 직접 시험(tested.json·직접 시험 판정), 추천 규칙(situation_rules·priority), 직접 써 본 특징(tool_traits), 손으로 고정"""
    ids = {e["id"]: e for e in entries}
    names = {e["id"]: {e["id"].lower(), (e.get("name") or "").lower()} for e in entries}
    why = {}

    def mark(text, reason):
        t = str(text or "").lower()
        for i, ns in names.items():
            if any(n and re.search(r"(?<![\w-])" + re.escape(n) + r"(?![\w-])", t) for n in ns):
                why.setdefault(i, reason)
    pin = set(RULES.get("pin", []))
    if "tested" in pin:
        for t in load(os.path.join(D, "tested.json")):
            mark(t.get("tool"), "직접 시험")
        for p in load(os.path.join(D, "compat.json"))["pairs"]:
            if p.get("review_state") == "tested":
                why.setdefault(p["a"], "직접 시험")
                why.setdefault(p["b"], "직접 시험")
    if "rules" in pin:
        import csv
        for r in csv.DictReader(open(os.path.join(D, "situation_rules.csv"), encoding="utf-8-sig")):
            mark(r.get("추천 도구"), "추천 규칙")
        for r in csv.DictReader(open(os.path.join(D, "situation_priority.csv"), encoding="utf-8-sig")):
            mark(r.get("고를 도구"), "추천 규칙")
    if "traits" in pin:
        for i in load(os.path.join(D, "tool_traits.json")).get("traits", {}):
            if i in ids:
                why.setdefault(i, "직접 써 본 특징")
    for i in RULES.get("always_keep", []):
        why.setdefault(i, "손으로 고정")
    return why


def load_state():
    return load(STATE) if os.path.exists(STATE) else {"classified": {}, "skipped": {}}


def find_candidates(entries):
    since = (TODAY - datetime.timedelta(days=RULES["active_days"])).isoformat()
    have = {e["repo"].lower() for e in entries}
    found = {}
    for t in RULES["topics"]:
        q = f"topic:{t} stars:>={RULES['min_stars']} pushed:>={since}"
        r = subprocess.run(["gh", "api", "-X", "GET", "search/repositories", "-f", f"q={q}", "-f", "sort=stars", "-f", "per_page=50"],
                           capture_output=True, text=True, encoding="utf-8")
        for it in (json.loads(r.stdout).get("items", []) if r.returncode == 0 else []):
            n = it["full_name"]
            if n.lower() in have or it.get("archived") or n in RULES.get("exclude", []):
                continue
            if days_ago(it.get("created_at")) < RULES.get("min_age_days", 0):
                continue   # 생긴 지 얼마 안 된 반짝 저장소는 순위에 안 넣음
            found[n] = {"repo": n, "stars": it["stargazers_count"], "pushed": it["pushed_at"][:10], "created": (it.get("created_at") or "")[:10],
                        "desc": (it.get("description") or "")[:300], "topics": it.get("topics", [])[:10]}
    return found


PROMPT_HEAD = ("아래 GitHub 저장소마다 두 가지를 정하세요. 우리 카탈로그는 'Claude Code로 소프트웨어를 만드는 개발자'가 쓰는 도구만 모아요.\n"
               "1) claude_code_tool: Claude Code에 넣어서 쓰는 개발 도구인가(플러그인·스킬·MCP 서버·훅·Claude Code가 부르는 명령줄 도구). "
               "다음은 false: 앱·게임·영상·TV 같은 일반 프로그램, 모음 목록(awesome-*·카탈로그), 개발과 관계없는 업무 스킬"
               "(마케팅·SEO·투자·주식·글쓰기·소설·드라마·영상 제작·의학·인물 흉내 등)"
               + ("" if RULES.get("allow_offensive_security") else ", 해킹·레드팀·버그바운티·CTF 같은 공격용 보안 도구") + ".\n"
               "2) category: true일 때 아래 6개 분야 중 주 기능에 딱 맞는 번호 하나. "
               "**딱 맞는 분야가 없으면 억지로 넣지 말고 claude_code_tool을 false로.**\n")


def classify(cands, state):
    """Claude Code에 넣어 쓰는 도구인지·분야를 AI가 정함(새 후보만, 결과는 저장해 다시 안 물음. 지시문이 바뀌면 처음부터 다시)"""
    import hashlib
    ph = hashlib.sha1(PROMPT_HEAD.encode("utf-8")).hexdigest()[:10]
    if state.get("prompt_hash") != ph:
        state["classified"], state["prompt_hash"] = {}, ph
    todo = [c for c in cands.values() if c["repo"] not in state["classified"]]
    cats = load(os.path.join(S, "categories.json"))["categories"]
    cat_txt = "\n".join(f"{c['id']}. {c['name']}: {c.get('desc') or ''} ({c.get('when') or ''})" for c in cats)
    for i in range(0, len(todo), 30):
        chunk = todo[i:i + 30]
        for c in chunk:
            rd = MO.gh(f"repos/{c['repo']}/readme", raw=True) or ""
            c["readme"] = re.sub(r"\s+", " ", re.sub(r"<[^>]+>|!\[[^\]]*\]\([^)]*\)", "", rd))[:700]
        p = (PROMPT_HEAD + f"## 분야\n{cat_txt}\n"
             "JSON 배열만 출력: [{\"repo\": \"owner/name\", \"claude_code_tool\": true, \"category\": 3, \"why\": \"한 문장\"}]\n\n## 저장소\n"
             + json.dumps([{k: c.get(k) for k in ("repo", "desc", "topics", "readme")} for c in chunk], ensure_ascii=False))
        for attempt in range(2):
            try:
                text, _ = NT.RJ.run_claude(p, "sonnet")
                s, e = text.find("["), text.rfind("]")
                for x in json.loads(text[s:e + 1]):
                    if x.get("repo") in cands:
                        state["classified"][x["repo"]] = {"tool": bool(x.get("claude_code_tool")), "category": x.get("category"),
                                                         "why": x.get("why", ""), "date": TODAY.isoformat()}
                break
            except Exception:
                continue
    return state


def live_meta(entries):
    """지금 도구들의 별·최근 업데이트를 GitHub에서 바로 읽는다(읽기만, 카탈로그는 안 바꿈). 못 읽으면 카탈로그 값"""
    out = {}
    for e in entries:
        info = MO.gh(f"repos/{e['repo']}")
        a = e.get("auto") or {}
        out[e["id"]] = ((info or {}).get("stargazers_count") or a.get("stars") or 0, (info or {}).get("pushed_at") or a.get("pushed_at"))
    return out


def plan(entries, cands, state, pins, live=None):
    """분야마다: 지금 도구·후보를 줄 세워 넣을 것·뺄 것을 정한다"""
    out = {}
    live = live or {}
    for cat in range(1, 7):
        cur = [e for e in entries if e["category"] == cat]
        rows = [{"id": e["id"], "repo": e["repo"],
                 "stars": live.get(e["id"], ((e.get("auto") or {}).get("stars") or 0, None))[0],
                 "pushed": live.get(e["id"], (None, (e.get("auto") or {}).get("pushed_at")))[1],
                 "pinned": pins.get(e["id"])} for e in cur]
        for r in rows:
            r["active"] = days_ago(r["pushed"]) <= RULES["active_days"]
        cand = []
        for c in cands.values():
            cl = state["classified"].get(c["repo"])
            sk = state["skipped"].get(c["repo"])
            if not cl or not cl["tool"] or cl.get("category") != cat:
                continue
            if sk and days_ago(sk["date"]) < RULES["retry_skipped_days"]:
                continue
            cand.append({**c, "why": cl.get("why", "")})
        cand.sort(key=lambda c: -c["stars"])
        free = RULES["per_category"] - len(rows)
        adds, swaps = [], []
        for c in cand:
            if free > 0:
                adds.append(c)
                free -= 1
                continue
            movable = sorted([r for r in rows if not r["pinned"] and r["id"] not in [s[1]["id"] for s in swaps]],
                             key=lambda r: (r["active"], r["stars"]))   # 업데이트 없는 것, 별 적은 것부터
            if not movable:
                break
            low = movable[0]
            if (not low["active"]) or c["stars"] >= low["stars"] * (1 + RULES["replace_margin"]):
                swaps.append((c, low))
        out[cat] = {"rows": sorted(rows, key=lambda r: -r["stars"]), "adds": adds, "swaps": swaps, "cand": cand[:8]}
    return out


def archive(tid, reason):
    """도구를 화면에서 빼고 판정·검토 기록은 data/archive/<id>.json에 남긴다"""
    os.makedirs(ARCHIVE, exist_ok=True)
    rec = {"archived_at": TODAY.isoformat(), "reason": reason}
    for base in (D, S):
        ep, cp = os.path.join(base, "entries.json"), os.path.join(base, "compat.json")
        de, dc = load(ep), load(cp)
        rec.setdefault("entry", next((e for e in de["entries"] if e["id"] == tid), None))
        rec.setdefault("pairs", [p for p in dc["pairs"] if tid in (p["a"], p["b"])])
        de["entries"] = [e for e in de["entries"] if e["id"] != tid]
        dc["pairs"] = [p for p in dc["pairs"] if tid not in (p["a"], p["b"])]
        save(ep, de)
        save(cp, dc)
    save(os.path.join(ARCHIVE, f"{tid}.json"), rec)
    rows = RQ.load()   # 이 도구의 남은 검토 줄은 '보관됨'으로 닫는다
    for r in rows:
        if not r.get("반영일") and tid in (r.get("도구A"), r.get("도구B")):
            r["반영일"] = f"보관됨 {TODAY.isoformat()}"
    if rows:
        RQ.save(rows)


def archived_keep(repo):
    """예전에 보관한 같은 저장소의 사람 검토·직접 시험 판정"""
    for f in os.listdir(ARCHIVE) if os.path.isdir(ARCHIVE) else []:
        rec = load(os.path.join(ARCHIVE, f))
        if (rec.get("entry") or {}).get("repo", "").lower() == repo.lower():
            return rec["entry"]["id"], [p for p in rec.get("pairs", []) if p.get("review_state") in ("human_review", "tested")], f
    return None, None, None


def report(pl, done, skipped, state, cands, apply):
    cats = {c["id"]: c["name"] for c in load(os.path.join(S, "categories.json"))["categories"]}
    L = [f"# 분야별 상위 {RULES['per_category']}개 유지 보고서 ({TODAY})", "",
         f"- 규칙: 최근 {RULES['active_days']}일 안에 업데이트된 것 중 별 많은 순 · 꽉 찼으면 별 {int(RULES['replace_margin'] * 100)}% 이상 많아야 교체 · "
         f"한 번에 최대 {RULES['max_new_per_run']}개 · 고정 도구는 안 빠짐",
         f"- {'실제로 넣고 뺐어요' if apply else '미리보기예요(아직 아무것도 바꾸지 않음)'}",
         f"- 후보 {len(cands)}개 중 Claude Code 도구로 본 것 {sum(1 for c in cands if state['classified'].get(c, {}).get('tool'))}개(분야는 AI 추정)", ""]
    if done:
        L += ["## 넣은 것 / 뺀 것", "| 한 일 | 도구 | 분야 | 이유 |", "|---|---|---|---|"] + \
             [f"| {d['what']} | {d['id']} | {cats.get(d['cat'], d['cat'])} | {d['why']} |" for d in done] + [""]
    if skipped:
        L += ["## 자동으로 못 넣은 것(사람 확인 필요)", "| 후보 | 이유 |", "|---|---|"] + \
             [f"| {s['repo']} | {s['why'][:200]} |" for s in skipped] + [""]
    for cat, p in pl.items():
        L += [f"## {cat}. {cats.get(cat, '')} (지금 {len(p['rows'])}개)", "| 도구 | 별 | 최근 업데이트 | 고정 |", "|---|---|---|---|"]
        L += [f"| {r['id']} | {r['stars']:,} | {str(r['pushed'])[:10]}{'' if r['active'] else ' (오래됨)'} | {r['pinned'] or ''} |" for r in p["rows"]]
        if p["cand"]:
            L += ["", "후보(별 순): " + ", ".join(f"{c['repo']}({c['stars']:,})" for c in p["cand"])]
        plans = [f"넣기 {c['repo']}" for c in p["adds"]] + [f"{c['repo']} 넣고 {low['id']} 보관" for c, low in p["swaps"]]
        L += ["", "계획: " + (" · ".join(plans) if plans else "바꿀 것 없음"), ""]
    path = os.path.join(HERE, f"top_report_{TODAY}.md")
    n = 2
    while apply and os.path.exists(path):   # 같은 날 두 번 돌리면 앞 보고서를 덮지 않게
        path, n = os.path.join(HERE, f"top_report_{TODAY}_{n}.md"), n + 1
    open(path, "w", encoding="utf-8").write("\n".join(L))
    return path


def main():
    apply = "--apply" in sys.argv or "--pr" in sys.argv
    entries = load(os.path.join(D, "entries.json"))["entries"]
    state = load_state()
    cands = find_candidates(entries)
    state = classify(cands, state)
    save(STATE, state)
    pins = pinned_ids(entries)
    pl = plan(entries, cands, state, pins, live_meta(entries))
    done, skipped, budget = [], [], int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else RULES["max_new_per_run"]
    if apply:
        # 자리가 빈 분야를 먼저, 그다음 교체. 후보가 못 들어가면(훅·MCP 등) 같은 분야 다음 후보로
        # 분야를 돌아가며 하나씩(한 번에 3개를 넣을 때 한 분야에 몰리지 않게), 도구가 적은 분야부터
        order = sorted(pl, key=lambda cat: len(pl[cat]["rows"]))
        rr = lambda key: [(cat, x) for i in range(10) for cat in order if i < len(pl[cat][key]) for x in [pl[cat][key][i]]]
        jobs = [(cat, c, None) for cat, c in rr("adds")] + [(cat, c, low) for cat, (c, low) in rr("swaps")]
        filled = {}
        for cat, c, low in jobs:
            if budget <= 0:
                break
            if low and filled.get((cat, low["id"])):
                continue
            old_id, keep, arch_file = archived_keep(c["repo"])
            try:
                r = NT.add(c["repo"], cat, tid=old_id, write=True, keep_pairs=keep,
                           extra={"rank": {"basis": "stars", "stars": c["stars"], "pushed": c["pushed"], "date": TODAY.isoformat()}})
            except NT.Skip as ex:
                state["skipped"][c["repo"]] = {"date": TODAY.isoformat(), "reason": str(ex)}
                skipped.append({"repo": c["repo"], "why": str(ex)})
                continue
            except SystemExit as ex:   # 재기 중 멈춤(사용 한도·빈 세션 실패 등)은 이번엔 건너뜀
                skipped.append({"repo": c["repo"], "why": f"멈춤: {ex}"})
                continue
            except Exception as ex:   # 판정 실패 등
                skipped.append({"repo": c["repo"], "why": f"실패: {repr(ex)[:200]}"})
                continue
            budget -= 1
            done.append({"what": "넣음" + (" (보관에서 복귀)" if old_id else ""), "id": r["id"], "cat": cat,
                         "why": f"별 {c['stars']:,} · {c['pushed']} 업데이트 · 판정 {r['pairs']}쌍 · 검토 대기 {r['queue']}줄"})
            if arch_file:
                os.remove(os.path.join(ARCHIVE, arch_file))
            if low:
                archive(low["id"], f"{c['repo']}(별 {c['stars']:,})에 밀림: 별 {low['stars']:,}"
                        + ("" if low["active"] else f", {RULES['active_days']}일 넘게 업데이트 없음"))
                done.append({"what": "보관", "id": low["id"], "cat": cat,
                             "why": f"{r['id']}에 밀림(별 {low['stars']:,} vs {c['stars']:,}" + ("" if low["active"] else ", 오래 업데이트 없음") + ")"})
                filled[(cat, low["id"])] = True
        save(STATE, state)
    path = report(pl, done, skipped, state, cands, apply)
    print(f"보고서: {os.path.relpath(path, ROOT)}")
    for d in done:
        print(f"  {d['what']}: {d['id']} · {d['why']}")
    for s in skipped:
        print(f"  못 넣음: {s['repo']} · {s['why'][:120]}")
    if "--pr" in sys.argv and done:
        make_pr(path, done)


def make_pr(report_path, done):
    run = lambda *a: subprocess.run(list(a), cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")

    def must(res, what):
        if res.returncode != 0:
            sys.exit(f"{what} 실패: {(res.stderr or res.stdout)[-300:]}")
        return res
    start = must(run("git", "rev-parse", "--abbrev-ref", "HEAD"), "지금 브랜치 확인").stdout.strip()
    branch = f"auto-top-{TODAY}"
    if run("git", "rev-parse", "--verify", branch).returncode == 0:
        sys.exit(f"브랜치 {branch}가 이미 있어요")
    files = [f"web/app/src/data/{n}" for n in ("entries.json", "compat.json", "desc_en.json", "cards_ko.json")] + \
            [f"server/sample-data/{n}" for n in ("entries.json", "compat.json")] + \
            ["data/features.json", "data/archive", "judgment/new-tools", "judgment/review/검토대기.csv",
             os.path.relpath(report_path, ROOT).replace("\\", "/")]
    files = [f for f in files if os.path.exists(os.path.join(ROOT, f))]
    must(run("git", "checkout", "-b", branch), "브랜치 만들기")
    try:
        must(run("git", "add", "--", *files), "파일 담기")
        must(run("git", "commit", "-m", f"[자동] 분야별 상위 {RULES['per_category']}개 유지 {TODAY}", "--", *files), "커밋")
        must(run("git", "push", "-u", "origin", branch), "올리기")
        body = "\n".join([f"`data/update/auto_top.py --apply --pr`가 만든 PR이에요. 자세한 순위는 `{os.path.relpath(report_path, ROOT)}`.", ""] +
                         [f"- {d['what']}: **{d['id']}** · {d['why']}" for d in done] +
                         ["", "새로 넣은 도구는 '새로 넣음 · 사람 검토 전'으로 보이고, 검토할 줄은 `judgment/review/검토대기.csv`에 쌓였어요."])
        res = must(run("gh", "pr", "create", "--base", "main", "--head", branch, "--title", f"[자동] 분야별 상위 {RULES['per_category']}개 유지 {TODAY}", "--body", body), "PR 만들기")
        print(res.stdout.strip())
    finally:
        run("git", "checkout", start)


if __name__ == "__main__":
    main()
