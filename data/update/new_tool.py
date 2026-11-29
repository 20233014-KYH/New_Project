"""새 도구 넣기(명령 하나): 재기 → 기능 목록 → 두 AI 판정 → 카탈로그 두 벌 → 사람 검토 대기 목록.
기존 36개와 같은 과정으로 한다.
1) 재기: measure_one.py (도구 하나만 켜고 '켜 두면 드는 토큰'·기능 목록·역할 범위. 훅이 있으면 사람이 읽은 뒤 --run-hooks)
2) 판정: judgment/2026-11-21-cross-ai의 같은 지시문·같은 입력 모양(기능 목록 + 비슷한 기능 후보)으로 AI 두 개가 따로 판정
   - 판정자: Claude sonnet + Codex. Codex를 못 쓰면(사용 한도 등) Claude haiku로 대신하고 이유에 'Claude 두 모델'이라고 적는다
   - 합치기(merge.py와 같음): 같으면 그 판정 / 다르면 한쪽이라도 겹침·상황따라면 상황따라, 아니면 관계 없음
   - 겹침 기준(compat.json criteria): 두 도구 모두 켜 두면 드는 토큰이 기준 이상일 때만 겹침, 아니면 상황따라(같은 일 표시는 남김)
3) 한국어 소개: AI 초안을 넣고 'AI 초안'으로 표시(사람 검토 전)
4) 검토 대기 목록(judgment/review/검토대기.csv)에 더함: 같은 분야 쌍 전부(기존 90쌍은 전부 사람이 봄) +
   다른 분야 쌍 중 두 AI 의견이 다르거나 확신이 낮은 것(기존 158줄과 같은 기준) + 한국어 소개
5) 화면 표시: entries에 added_at·review_pending → 도구 상세·목록에 '새로 넣음 · 사람 검토 전'
사용: python data/update/new_tool.py owner/repo 분야번호 [--id 아이디] [--run-hooks] [--write] [--pr]
  --write 없이는 judgment/new-tools/<id>/ 에 결과만 쓴다(미리보기). --pr은 브랜치·커밋·PR까지.
"""
import datetime, json, math, os, re, subprocess, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "judgment", "2026-11-21-cross-ai", "code"))
import build_input as BI     # 도구 정보(profile)·기능 목록·낱말 나누기
import run_judge as RJ       # 지시문·판정자 호출·결과 검사
import measure_one as MO
import review_queue as RQ

D = os.path.join(ROOT, "web", "app", "src", "data")
S = os.path.join(ROOT, "server", "sample-data")
TODAY = datetime.date.today().isoformat()
KO = {"overlap": "겹침", "situational": "상황따라", "complement": "보완", "none": "관계 없음"}


def load(p):
    return json.load(open(p, encoding="utf-8"))


def save(p, d):
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def flist(feats):
    """build_input.profile과 같은 기능 목록 모양(아주 많으면 이름만)"""
    items = list(feats.items())
    if len(items) > 40:
        return [n for n, _ in items[:80]] + ([f"... 외 {len(items) - 80}개"] if len(items) > 80 else [])
    return [f"{n}: {(d or '')[:90]}" for n, d in items]


def similar(new_id, new_feats, others):
    """비슷한 기능 후보: 기능 설명 TF-IDF 코사인 상위 3(build_input과 같은 방식, 새 도구 기능까지 넣어 다시 계산)"""
    allf = {e["id"]: BI.feats.get(e["id"], {}) for e in others}
    allf[new_id] = new_feats
    docs = {(t, n): BI.tok(n + " " + (d or "")) for t, f in allf.items() for n, d in f.items()}
    N = max(len(docs), 1)
    df = Counter(w for t in docs.values() for w in set(t))

    def vec(t):
        c = Counter(t)
        v = {w: (1 + math.log(n)) * math.log((N + 1) / (df[w] + 1)) for w, n in c.items()}
        nrm = math.sqrt(sum(x * x for x in v.values())) or 1
        return {w: x / nrm for w, x in v.items()}
    V = {k: vec(t) for k, t in docs.items()}
    cos = lambda x, y: sum(p * y.get(w, 0) for w, p in x.items())
    out = {}
    for e in others:
        fy = allf[e["id"]]
        m = sorted(((cos(V[(new_id, a)], V[(e["id"], b)]), a, b) for a in new_feats for b in fy), reverse=True)[:3]
        out[e["id"]] = " | ".join(f"{a} ~ {b} ({s:.2f})" for s, a, b in m if s > 0.1) or "없음"
    return out


def judge_pair(prompt, batch):
    """판정자 둘: Claude sonnet + Codex(못 쓰면 Claude haiku)"""
    def one(name):
        err = None
        for attempt in range(2):
            try:
                if name == "codex":
                    text, usage = RJ.run_codex(prompt)
                else:
                    text, usage = RJ.run_claude(prompt, "haiku" if name == "claude-haiku" else "sonnet")
                got = RJ.parse(text, batch)
                odd = [g for g in got if g.get("relation") not in KO]
                if odd:   # 네 가지 밖의 판정이 오면 다시 묻는다
                    raise ValueError(f"낯선 판정 {odd[0].get('relation')}")
                return name, got, usage, None
            except Exception as ex:
                err = repr(ex)[:300]
        return name, None, None, err
    with ThreadPoolExecutor(2) as ex:
        res = dict((n, (p, u, e)) for n, p, u, e in ex.map(one, ["claude", "codex"]))
    notes = []
    if res["codex"][0] is None:
        notes.append(f"Codex를 못 써서({res['codex'][2]}) Claude haiku로 대신 판정")
        n, p, u, e = one("claude-haiku")
        res.pop("codex")
        res["claude-haiku"] = (p, u, e)
    if res["claude"][0] is None:
        sys.exit(f"Claude 판정 실패: {res['claude'][2]}")
    second = "codex" if "codex" in res else "claude-haiku"
    if res[second][0] is None:
        sys.exit(f"두 번째 판정 실패: {res[second][2]}")
    return res, second, notes


def card_draft(name, desc, readme, feats):
    """한국어 소개 초안(기존 cards_ko.json 말투에 맞춤). 사람이 검토하기 전까지 'AI 초안'으로 표시"""
    p = ("Claude Code용 도구를 처음 보는 사람에게 소개하는 한국어 문장을 쓰세요.\n"
         "- summary_ko: 이 도구가 무엇을 하는지 한 문장. '~예요/~해요' 말투, 70자 안팎. README에 적힌 사실만, 효과를 부풀리지 말 것.\n"
         "- when_ko: 이 도구가 쓸모 있는 상황을 '…할 때'로 끝나는 짧은 구절로.\n"
         "- 도구 이름·명령어는 영어 그대로. 어려운 말 대신 쉬운 일상어.\n"
         "예: {\"summary_ko\": \"코드와 문서·SQL 구조·설정·PDF를 하나의 지식 그래프로 만들어 물어볼 수 있게 해 주는 /graphify 스킬이에요.\", "
         "\"when_ko\": \"내 코드 말고 설계 문서·PDF·이미지까지 같이 연결해서 찾아야 할 때\"}\n"
         "JSON 하나만 출력(앞뒤 설명 금지).\n\n"
         f"## 도구\n이름: {name}\n설명: {desc}\n기능 목록: {json.dumps(flist(feats), ensure_ascii=False)}\nREADME 앞부분:\n{readme[:2500]}")
    for attempt in range(2):
        try:
            text, _ = RJ.run_claude(p, "sonnet")
            s, e = text.find("{"), text.rfind("}")
            d = json.loads(text[s:e + 1])
            if d.get("summary_ko"):
                return {"summary_ko": d.get("summary_ko"), "when_ko": d.get("when_ko")}
        except Exception:
            continue
    return None   # 초안을 못 받으면 화면은 영어 원문을 보여 주고, 판정은 그대로 넣는다


def install_basis(how):
    """마켓플레이스에 플러그인이 여러 개면 '전체 설치' 기준으로 잰 값"""
    first = (how or [""])[0]
    mm = re.match(r"marketplace\.json 플러그인 (\d+)개", first)
    return "전체 설치" if mm and int(mm.group(1)) > 1 else None


def main():
    repo, cat = sys.argv[1], int(sys.argv[2])
    want_id = sys.argv[sys.argv.index("--id") + 1] if "--id" in sys.argv else None
    info = MO.gh(f"repos/{repo}")
    if not info:
        sys.exit(f"저장소를 못 읽었어요: {repo}")
    tid = want_id or info["name"].lower()
    entries = load(os.path.join(D, "entries.json"))
    old = next((e for e in entries["entries"] if e["id"] == tid or e["repo"].lower() == info["full_name"].lower()), None)
    if old and old.get("added_by") != "data/update/new_tool.py":
        sys.exit(f"이미 카탈로그에 있는 기존 도구예요: {old['id']}")
    out = os.path.join(ROOT, "judgment", "new-tools", tid)
    os.makedirs(out, exist_ok=True)

    # 1) 재기
    m = MO.measure(repo, tid, "--run-hooks" in sys.argv)
    print(f"[재기] {m['status']} · 토큰 {m['tokens']} · 설치 {m['install_how']}")
    if m.get("needs_ok"):
        for h in m["hook_commands"] + m.get("mcp_commands", []):
            print("  실행될 명령:", h)
        sys.exit("켜면 위 명령이 내 컴퓨터에서 실행돼요. 읽어 보고 괜찮으면 --run-hooks를 붙여 다시 돌리세요")
    feats = m.get("features") or {}
    readme = MO.gh(f"repos/{repo}/readme", raw=True) or ""
    readme = re.sub(r"<[^>]+>|!\[[^\]]*\]\([^)]*\)", "", readme)
    readme = re.sub(r"\n{3,}", "\n\n", readme)[:3000]

    # 2) 판정 (새 도구 × 기존 도구 전부, 한 묶음)
    others = [e for e in entries["entries"] if e["id"] != tid]
    sim = similar(tid, feats, others)
    new_profile = {"id": tid, "분야": BI.CATS[cat], "설명(원문)": info.get("description"), "한국어 소개": None, "이럴 때": None,
                   "역할 범위": m.get("scope"), "처음 읽는 양(토큰)": m.get("tokens"), "기능 목록": flist(feats),
                   "README 앞부분": readme}
    batch = {"batch": f"new_{tid}", "tools": [new_profile] + [BI.profile(e) for e in others],
             # 같은 분야 쌍은 하는 일이 겹칠 가능성이 높아서 표시해 둔다(기존 같은 분야 90쌍은 사람이 전부 봄 → 검토 대기에도 전부 넣음)
             "pairs": [{"a": tid, "b": e["id"], "비슷한 기능 후보": sim[e["id"]],
                        **({"같은 분야": "예(하는 일이 겹치는지 기능 목록을 꼼꼼히 비교)"} if e["category"] == cat else {})} for e in others]}
    save(os.path.join(out, "batch.json"), batch)
    res, second, notes = judge_pair(RJ.prompt(batch), batch)
    for n in notes:
        print("[판정]", n)
    names = {"claude": "Claude", "codex": "Codex", "claude-haiku": "Claude haiku"}
    n1, n2 = "Claude", names[second]
    who = "Claude·Codex" if second == "codex" else "Claude 두 모델(sonnet·haiku)"
    C = {(p["a"], p["b"]): p for p in res["claude"][0]}
    X = {(p["a"], p["b"]): p for p in res[second][0]}
    limit = load(os.path.join(D, "compat.json")).get("criteria", {}).get("overlap_min_tokens", 1000)
    by_id = {e["id"]: e for e in others}
    pairs, queue = [], []
    for k in C:
        c, x = C[k], X[k]
        b = k[1]
        if c["relation"] == x["relation"]:
            rel, reason = c["relation"], f"[AI 추정·{who} 같은 판정 {TODAY}] {c['reason_ko']}"
        else:
            rel = "situational" if {c["relation"], x["relation"]} & {"overlap", "situational"} else "none"
            reason = (f"[AI 추정·두 AI 의견 다름 {TODAY}: {n1} {KO[c['relation']]} / {n2} {KO[x['relation']]}] "
                      f"{n1}: {c['reason_ko']} / {n2}: {x['reason_ko']}")
        same_role = rel == "overlap"
        if rel == "overlap":
            ta, tb = m.get("tokens"), by_id[b].get("always_on_tokens_est")
            if not (isinstance(ta, int) and isinstance(tb, int) and ta >= limit and tb >= limit):
                rel = "situational"
                reason += (f" [겹침 기준 적용: 켜 두면 드는 토큰 {tid} {ta}, {b} {tb}] → 한쪽이 {limit:,}토큰 미만(또는 모름)이라 상황따라로 낮춤"
                           "(같은 일을 하는 도구라는 사실은 남김)")
        same_cat = by_id[b]["category"] == cat
        if same_cat or c["relation"] != x["relation"] or "low" in (c.get("confidence"), x.get("confidence")):
            queue.append({"넣은날": TODAY, "종류": "판정", "도구A": tid, "도구B": b, "지금 판정": KO[rel],
                          "판정1": f"{n1} {KO[c['relation']]}({c.get('confidence')})", "판정2": f"{n2} {KO[x['relation']]}({x.get('confidence')})",
                          "판정1 이유": c["reason_ko"], "판정2 이유": x["reason_ko"]})
        pairs.append({"a": tid, "b": b, "relation": rel, "reason_ko": reason,
                      "evidence": [{"claim": reason, "type": "ai", "checked_at": TODAY,
                                    "source": f"judgment/2026-11-21-cross-ai/판정지시문.md ({who} 교차, data/update/new_tool.py)"}],
                      "a_version": m.get("version"), "b_version": by_id[b].get("version"),
                      "judged_at": TODAY, "criteria_version": f"v3-overlap-5pct-{limit}", "review_state": "ai_estimate",
                      **({"same_role": True} if same_role else {})})

    # 3) 한국어 소개 초안
    card = card_draft(info["name"], info.get("description") or "", readme, feats)
    if card:
        queue.append({"넣은날": TODAY, "종류": "소개", "도구A": tid, "지금 판정": card["summary_ko"], "판정1": card["when_ko"],
                      "판정1 이유": "AI(Claude sonnet)가 README·기능 목록으로 쓴 초안. 틀리면 검수_고친판정에 '소개 || 이럴 때'로"})

    ok_measure = m["tokens"] is not None
    entry = {"id": tid, "repo": info["full_name"], "aliases": [], "name": info["name"], "category": cat,
             "summary_ko": None, "role_summary": None, "install_basis": install_basis(m.get("install_how")),
             "version": m.get("version"), "checked_at": TODAY if ok_measure else None,
             "scope": m.get("scope"), "always_on_tokens_est": m.get("tokens"), "token_effect": None,
             "token_note": (f"첫 응답 기준 실측({TODAY}, Claude Code {m.get('claude_code')}, 도구 없음 대비)" if ok_measure else m["status"]),
             "install": None, "cautions": None if m["status"] == "잼" else m["status"], "reviews": [],
             "auto": {"stars": info.get("stargazers_count"), "pushed_at": info.get("pushed_at"),
                      "license": (info.get("license") or {}).get("spdx_id"), "open_issues": info.get("open_issues_count"),
                      "archived": info.get("archived"), "latest_release": m.get("version"),
                      "latest_release_at": m.get("release_at"), "refreshed_at": TODAY},
             "added_at": TODAY, "added_by": "data/update/new_tool.py", "review_pending": True}
    save(os.path.join(out, "judge.json"), {"judged_at": TODAY, "judges": [n1, n2], "notes": notes,
                                           "usage": {k: v[1] for k, v in res.items()},
                                           "raw": {k: v[0] for k, v in res.items()}, "pairs": pairs, "card": card})
    save(os.path.join(out, "entry.json"), entry)
    cnt = Counter(KO[p["relation"]] for p in pairs)
    print(f"[판정] {tid}: {len(pairs)}쌍 {dict(cnt)} · 판정자 {n1}+{n2} · 검토 대기 {len(queue)}줄")
    for p in pairs:
        if p["relation"] != "none":
            print(f"  - {p['b']}: {KO[p['relation']]}{' (같은 일)' if p.get('same_role') else ''}")
    print(f"[소개 초안] {card['summary_ko']} / {card['when_ko']}" if card else "[소개 초안] 못 받음(영어 원문으로 보여 줌)")

    if "--write" in sys.argv or "--pr" in sys.argv:
        for base in (D, S):
            ep = os.path.join(base, "entries.json")
            d = load(ep)
            d["entries"] = [e for e in d["entries"] if e["id"] != tid] + [entry]
            save(ep, d)
            cp = os.path.join(base, "compat.json")
            d = load(cp)
            d["pairs"] = [p for p in d["pairs"] if tid not in (p["a"], p["b"])] + pairs
            save(cp, d)
        dp = os.path.join(D, "desc_en.json")
        d = load(dp)
        d["desc"][tid] = info.get("description") or ""
        save(dp, d)
        if card:
            kp = os.path.join(D, "cards_ko.json")
            d = load(kp)
            d["cards"][tid] = {**card, "draft": True}
            save(kp, d)
        if feats:
            MO.save_features(info["full_name"], feats)
        RQ.append(queue)
        print("카탈로그 두 벌·소개 초안·기능 목록·검토 대기 목록에 넣었어요")
    if "--pr" in sys.argv:
        make_pr(tid, repo, cat, m, pairs, cnt, n1, n2, queue)


def make_pr(tid, repo, cat, m, pairs, cnt, n1, n2, queue):
    """이 도구가 바꾼 파일만 새 브랜치에 커밋하고 PR을 연다. 한 단계라도 실패하면 멈추고, 끝나면 원래 브랜치로 돌아간다"""
    run = lambda *a: subprocess.run(list(a), cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")

    def must(r, what):
        if r.returncode != 0:
            sys.exit(f"{what} 실패: {(r.stderr or r.stdout)[-300:]}")
        return r
    start = must(run("git", "rev-parse", "--abbrev-ref", "HEAD"), "지금 브랜치 확인").stdout.strip()
    branch = f"new-tool-{tid}"
    if run("git", "rev-parse", "--verify", branch).returncode == 0:
        sys.exit(f"브랜치 {branch}가 이미 있어요. 지우거나 이름을 바꾼 뒤 다시 돌리세요")
    files = [f"web/app/src/data/{n}" for n in ("entries.json", "compat.json", "desc_en.json", "cards_ko.json")] + \
            [f"server/sample-data/{n}" for n in ("entries.json", "compat.json")] + \
            ["data/features.json", f"judgment/new-tools/{tid}", "judgment/review/검토대기.csv"]
    files = [f for f in files if os.path.exists(os.path.join(ROOT, f))]
    must(run("git", "checkout", "-b", branch), "브랜치 만들기")
    try:
        must(run("git", "add", "--", *files), "파일 담기")
        must(run("git", "commit", "-m", f"새 도구 넣기: {tid} (재기·두 AI 판정·소개 초안, 사람 검토 전)", "--", *files), "커밋")
        must(run("git", "push", "-u", "origin", branch), "올리기")
        body = (f"`data/update/new_tool.py {repo} {cat}`로 넣었어요.\n\n- 켜 두면 드는 토큰: {m['tokens']} ({m['status']})\n"
                f"- 판정 {len(pairs)}쌍: {dict(cnt)} · 판정자 {n1}+{n2}\n- 검토 대기 {len(queue)}줄 → `judgment/review/검토대기.csv`(몰아서 검토)\n"
                f"- 화면에는 '새로 넣음 · 사람 검토 전'으로 보여요.")
        r = must(run("gh", "pr", "create", "--base", "main", "--head", branch, "--title", f"[새 도구] {tid}", "--body", body), "PR 만들기")
        print(r.stdout.strip())
    finally:
        run("git", "checkout", start)


if __name__ == "__main__":
    main()
