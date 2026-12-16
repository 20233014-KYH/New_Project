"""분야마다 상위 N개(기본 10개) 자동 유지. 규칙은 data/update/top_rules.json.
한 번 돌면:
1) 후보 찾기: GitHub에서 Claude Code 관련 주제의 저장소 중 별 min_stars 이상, 최근 active_days일 안에 업데이트, 생긴 지 min_age_days 넘은 것
2) 거르기·분야 정하기: Claude(sonnet)가 README 앞부분을 읽고 'Claude Code로 개발할 때 넣어 쓰는 도구인가', '6개 분야 중 어디인가'를 정함
   (결과는 ~/inventory-sandbox/top_state.json에 저장해 다시 묻지 않음. AI가 정한 것이라 보고서에 '분야 추정'으로 적음)
3) 줄 세우기(분야마다): 상위 = 최근 업데이트된 것 중 별 많은 순. 고정 도구(직접 시험·추천 규칙·직접 써 본 특징·always_keep)는 순위와 상관없이 남김
4) 넣기(실행할 때마다 그 분야의 지금 개수를 다시 셈):
   - N개보다 적으면 보관 없이 넣음
   - 꽉 찼으면 그때의 맨 아래(고정 아닌) 도구보다 별이 replace_margin(20%) 이상 많을 때만 교체
     (맨 아래 도구가 active_days 동안 업데이트가 없으면 이 조건 없이 교체. GitHub에서 못 읽은 도구는 그 주에 교체 대상에서 뺌)
   - new_tool.add(재기·Claude 3번 판정·소개 초안·검토 대기). 한 번에 max_new_per_run개까지
   - 훅·MCP 명령이 있는 후보는 사람이 읽어야 해서 자동으로 넣지 않고 보고서 '사람 확인 필요'에 적음
5) 빼기 = 보관: 밀려난 도구는 화면에서 빠지고 data/archive/<id>.json에 도구 정보·판정·소개·검토 중이던 줄을 남김.
   다시 순위 안에 들면 새로 재고 판정하되, 예전 사람 검토·직접 시험 판정과 사람이 확인한 소개는 그대로 살림
6) 보고서: data/update/top_report_<날짜>.md (미리보기는 top_report_<날짜>_미리보기.md)
사용: python data/update/auto_top.py                # 미리보기: 계획과 보고서만(재기·카탈로그 변경 없음)
      python data/update/auto_top.py --apply        # 실제로 넣고 빼기
      python data/update/auto_top.py --apply --pr   # 그리고 브랜치·커밋·PR
      --max N 을 붙이면 이번만 넣는 수 상한을 바꿈
"""
import csv, datetime, hashlib, json, os, re, subprocess, sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import new_tool as NT
import measure_one as MO
import review_queue as RQ
import find_sources as FS

D = os.path.join(ROOT, "web", "app", "src", "data")
S = os.path.join(ROOT, "server", "sample-data")
ARCHIVE = os.path.join(ROOT, "data", "archive")
STATE = os.path.join(MO.SANDBOX, "top_state.json")   # 후보 분류 결과·못 넣은 후보 기록(이 컴퓨터에만 두는 캐시, 커밋 안 함)
RULES = json.load(open(os.path.join(HERE, "top_rules.json"), encoding="utf-8"))
TODAY = datetime.date.today()
N = RULES["per_category"]
load, save = NT.load, NT.save


def days_ago(iso):
    try:
        return (TODAY - datetime.date.fromisoformat(str(iso)[:10])).days
    except Exception:
        return 10 ** 6


def pinned_ids(entries):
    """고정 도구(id가 정확히 같을 때만): 직접 시험(tested.json·직접 시험 판정), 추천 규칙(situation_rules '추천 도구'·priority '고를 도구',
    여러 개면 | 로 나눔), 직접 써 본 특징(tool_traits), always_keep"""
    ids = {e["id"] for e in entries}
    why = {}

    def mark(cell, reason):
        for t in re.split(r"[|,/]", str(cell or "")):
            t = t.strip()
            if t in ids:
                why.setdefault(t, reason)
    pin = set(RULES.get("pin", []))
    if "tested" in pin:
        for t in load(os.path.join(D, "tested.json")):
            mark(t.get("tool"), "직접 시험")
        for p in load(os.path.join(D, "compat.json"))["pairs"]:
            if p.get("review_state") == "tested":
                why.setdefault(p["a"], "직접 시험")
                why.setdefault(p["b"], "직접 시험")
    if "rules" in pin:
        for r in csv.DictReader(open(os.path.join(D, "situation_rules.csv"), encoding="utf-8-sig")):
            mark(r.get("추천 도구"), "추천 규칙")
        for r in csv.DictReader(open(os.path.join(D, "situation_priority.csv"), encoding="utf-8-sig")):
            mark(r.get("고를 도구"), "추천 규칙")
    if "traits" in pin:
        for i in load(os.path.join(D, "tool_traits.json")).get("traits", {}):
            mark(i, "직접 써 본 특징")
    for i in RULES.get("always_keep", []):
        mark(i, "손으로 고정")
    return why


def load_state():
    return load(STATE) if os.path.exists(STATE) else {"classified": {}, "skipped": {}}


def find_candidates(entries):
    since = (TODAY - datetime.timedelta(days=RULES["active_days"])).isoformat()
    have = {e["repo"].lower() for e in entries} | {a.lower() for e in entries for a in (e.get("aliases") or [])}
    # 12/15: 주제마다 50개만 보던 것을 다섯 출처(주제 여러 쪽 · 낱말 · README 낱말 · 공식 마켓 · awesome 목록)로 넓힘 → find_sources.py
    pool = FS.collect(RULES["min_stars"], since, RULES["topics"], RULES.get("keywords", []), RULES.get("lists"),
                      RULES.get("max_pages", 10),
                      readme=RULES.get("readme_keywords", []))
    found = {}
    for c in pool.values():
        n = c["repo"]
        if n.lower() in have or c["archived"] or n in RULES.get("exclude", []):
            continue
        if days_ago(c["created"]) < RULES.get("min_age_days", 0):
            continue   # 생긴 지 얼마 안 된 반짝 저장소는 순위에 안 넣음
        found[n] = {k: c[k] for k in ("repo", "stars", "pushed", "created", "desc", "topics")} | {"sources": sorted(c["sources"])}
    return found


PROMPT_HEAD = ("아래 GitHub 저장소마다 두 가지를 정하세요. 우리 카탈로그는 'Claude Code로 소프트웨어를 만드는 개발자'가 쓰는 도구만 모아요.\n"
               "1) claude_code_tool: Claude Code에 넣어서 쓰는 개발 도구인가(플러그인·스킬·MCP 서버·훅·Claude Code가 부르는 명령줄 도구). "
               "다음은 false: 앱·게임·영상·TV 같은 일반 프로그램, 모음 목록(awesome-*·카탈로그), 개발과 관계없는 업무 스킬"
               "(마케팅·SEO·투자·주식·글쓰기·소설·드라마·영상 제작·의학·인물 흉내 등)"
               + ("" if RULES.get("allow_offensive_security") else ", 해킹·레드팀·버그바운티·CTF 같은 공격용 보안 도구") + ".\n"
               "2) category: true일 때 아래 6개 분야 중 주 기능에 딱 맞는 번호 하나. "
               "**딱 맞는 분야가 없으면 억지로 넣지 말고 claude_code_tool을 false로.**\n")


CLASSIFY_FAILS = []   # AI 분류에 실패한 묶음의 이유(보고서·화면에 알림)


def classify(cands, state):
    """Claude Code에 넣어 쓰는 도구인지·분야를 AI가 정함(새 후보만, 결과는 저장해 다시 안 물음. 지시문이 바뀌면 처음부터 다시)
    12/15 고침: 실패한 묶음을 소리 없이 넘기던 것을 이유와 함께 알림(로그인이 끝나 14묶음이 다 실패한 걸 모르고 지나감)"""
    ph = hashlib.sha1(PROMPT_HEAD.encode("utf-8")).hexdigest()[:10]
    if state.get("prompt_hash") != ph:
        state["classified"], state["prompt_hash"] = {}, ph
    # 별 많은 순으로 classify_max개까지만 새로 물음(후보가 수천 개라 한 번에 다 묻지 않음. 나머지는 다음에)
    todo = sorted((c for c in cands.values() if c["repo"] not in state["classified"]), key=lambda c: -c["stars"])
    todo = todo[:RULES.get("classify_max", len(todo))]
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
        err = ""
        for attempt in range(2):
            try:
                text, _ = NT.RJ.run_claude(p, "sonnet")
                s, e = text.find("["), text.rfind("]")
                if s < 0 or e < s:
                    raise ValueError(text.strip()[:200] or "빈 답")
                for x in json.loads(text[s:e + 1]):
                    if x.get("repo") in cands:
                        try:
                            cat = int(x.get("category")) if x.get("category") not in (None, "") else None
                        except (TypeError, ValueError):
                            cat = None
                        state["classified"][x["repo"]] = {"tool": bool(x.get("claude_code_tool")) and cat in range(1, 7),
                                                         "category": cat, "why": x.get("why", ""), "date": TODAY.isoformat()}
                break
            except Exception as ex:
                err = str(ex)
                continue
        else:
            CLASSIFY_FAILS.append(err)
            print(f"  AI 분류 실패({i // 30 + 1}번째 묶음): {err[:150]}")
    return state


def live_meta(entries):
    """지금 도구들의 별·최근 업데이트를 GitHub에서 바로 읽는다(읽기만). 못 읽은 도구는 ok=False → 그 주엔 교체 대상에서 뺌"""
    out = {}
    for e in entries:
        info = MO.gh(f"repos/{e['repo']}")
        a = e.get("auto") or {}
        if info:
            out[e["id"]] = {"stars": info.get("stargazers_count") or 0, "pushed": info.get("pushed_at"), "ok": True}
        else:
            out[e["id"]] = {"stars": a.get("stars") or 0, "pushed": a.get("pushed_at"), "ok": False}
    return out


def rows_of(cat, entries, pins, live):
    rows = []
    for e in entries:
        if e["category"] != cat:
            continue
        m = live.get(e["id"]) or {"stars": (e.get("rank") or {}).get("stars") or (e.get("auto") or {}).get("stars") or 0,
                                  "pushed": (e.get("auto") or {}).get("pushed_at"), "ok": True}
        rows.append({"id": e["id"], "repo": e["repo"], "stars": m["stars"], "pushed": m["pushed"], "ok": m["ok"],
                     "active": days_ago(m["pushed"]) <= RULES["active_days"], "pinned": pins.get(e["id"])})
    return sorted(rows, key=lambda r: -r["stars"])


def lowest_movable(rows):
    """교체될 수 있는 맨 아래 도구: 고정 아님 + GitHub에서 읽힘. 업데이트 없는 것, 별 적은 것부터"""
    movable = [r for r in rows if not r["pinned"] and r["ok"]]
    return min(movable, key=lambda r: (r["active"], r["stars"])) if movable else None


def can_take(c, rows):
    """후보 c가 이 분야에 들어갈 수 있나 → (넣을 수 있음, 보관할 도구 또는 None, 이유)"""
    if len(rows) < N:
        return True, None, "빈자리"
    low = lowest_movable(rows)
    if not low:
        return False, None, "고정 도구로 꽉 참"
    if not low["active"]:
        return True, low, f"{low['id']}가 {RULES['active_days']}일 넘게 업데이트 없음"
    if c["stars"] >= low["stars"] * (1 + RULES["replace_margin"]):
        return True, low, f"별 {c['stars']:,} ≥ {low['id']} {low['stars']:,} × {1 + RULES['replace_margin']:.1f}"
    return False, None, f"맨 아래 {low['id']}(별 {low['stars']:,})보다 {int(RULES['replace_margin'] * 100)}% 이상 많지 않음"


def candidates_for(cat, cands, state):
    out = []
    for c in cands.values():
        cl = state["classified"].get(c["repo"])
        sk = state["skipped"].get(c["repo"])
        if not cl or not cl["tool"] or cl.get("category") != cat:
            continue
        if sk and days_ago(sk["date"]) < RULES["retry_skipped_days"]:
            continue
        out.append({**c, "why": cl.get("why", "")})
    return sorted(out, key=lambda c: -c["stars"])


def plan(entries, cands, state, pins, live):
    """보고서용 계획(실제 실행은 넣을 때마다 다시 계산함)"""
    out = {}
    for cat in range(1, 7):
        rows = rows_of(cat, entries, pins, live)
        sim, steps = [dict(r) for r in rows], []
        for c in candidates_for(cat, cands, state):
            ok, low, why = can_take(c, sim)
            if not ok:
                continue
            steps.append((c, low, why))
            sim = [r for r in sim if not low or r["id"] != low["id"]] + [{"id": c["repo"], "stars": c["stars"], "pinned": None, "ok": True, "active": True}]
        out[cat] = {"rows": rows, "steps": steps, "cand": candidates_for(cat, cands, state)[:8]}
    return out


def archive(tid, reason):
    """도구를 화면에서 빼고 도구 정보·판정·소개·검토 중이던 줄은 data/archive/<id>.json에 남긴다"""
    os.makedirs(ARCHIVE, exist_ok=True)
    rec = {"archived_at": TODAY.isoformat(), "reason": reason}
    for base in (D, S):
        ep, cp = os.path.join(base, "entries.json"), os.path.join(base, "compat.json")
        de, dc = load(ep), load(cp)
        if rec.get("entry") is None:
            rec["entry"] = next((e for e in de["entries"] if e["id"] == tid), None)
        if not rec.get("pairs"):
            rec["pairs"] = [p for p in dc["pairs"] if tid in (p["a"], p["b"])]
        de["entries"] = [e for e in de["entries"] if e["id"] != tid]
        dc["pairs"] = [p for p in dc["pairs"] if tid not in (p["a"], p["b"])]
        save(ep, de)
        save(cp, dc)
    rec["card"] = load(os.path.join(D, "cards_ko.json"))["cards"].get(tid)
    rows = RQ.load()
    # 검토 중이던 줄(사람이 칸을 채웠지만 아직 반영 안 한 줄 포함)은 기록에 옮기고 목록에서는 '보관됨'으로 닫는다
    rec["pending_reviews"] = [dict(r) for r in rows if not r.get("반영일") and tid in (r.get("도구A"), r.get("도구B"))]
    for r in rows:
        if not r.get("반영일") and tid in (r.get("도구A"), r.get("도구B")):
            r["반영일"] = f"보관됨 {TODAY.isoformat()}"
    if rows:
        RQ.save(rows)
    save(os.path.join(ARCHIVE, f"{tid}.json"), rec)


def archived_rec(repo):
    """같은 저장소의 보관 기록 → (기록 파일, 기록)"""
    for f in sorted(os.listdir(ARCHIVE)) if os.path.isdir(ARCHIVE) else []:
        rec = load(os.path.join(ARCHIVE, f))
        if (rec.get("entry") or {}).get("repo", "").lower() == repo.lower():
            return f, rec
    return None, None


def queue_writable():
    """검토대기.csv가 엑셀 등에 열려 있으면 쓰다가 멈추므로 시작 전에 확인"""
    if not os.path.exists(RQ.PATH):
        return True
    try:
        with open(RQ.PATH, "a", encoding="utf-8-sig"):
            return True
    except PermissionError:
        return False


def source_counts(cands):
    """출처 종류별 후보 수(주제 검색·낱말 검색은 하나로 묶어 셈)"""
    out = {}
    for c in cands.values():
        for k in {s.split(" ")[0] if s.startswith(("주제", "낱말")) else s for s in c.get("sources", [])}:
            out[k] = out.get(k, 0) + 1
    return out


def report(pl, done, skipped, state, cands, apply):
    cats = {c["id"]: c["name"] for c in load(os.path.join(S, "categories.json"))["categories"]}
    L = [f"# 분야별 상위 {N}개 유지 보고서 ({TODAY})", "",
         f"- 규칙: 최근 {RULES['active_days']}일 안에 업데이트 + 생긴 지 {RULES.get('min_age_days', 0)}일 넘은 것 중 별 많은 순 · "
         f"꽉 찼으면 별 {int(RULES['replace_margin'] * 100)}% 이상 많아야 교체 · 한 번에 최대 {RULES['max_new_per_run']}개 · 고정 도구는 안 빠짐",
         f"- {'실제로 넣고 뺐어요' if apply else '미리보기예요(아직 아무것도 바꾸지 않음)'}. 아래 분야별 표와 계획은 돌리기 전 상태예요.",
         f"- 후보 {len(cands)}개 중 Claude Code 개발 도구로 본 것 {sum(1 for c in cands if state['classified'].get(c, {}).get('tool'))}개(분야는 AI 추정)",
         "- 후보를 찾은 곳(한 후보가 여러 곳에서 나오면 겹쳐 셈): " + " · ".join(
             f"{k} {v}개" for k, v in sorted(source_counts(cands).items(), key=lambda kv: -kv[1]))]
    if FS.SEARCH_FAILS:
        L += [f"- **주의: 검색이 중간에 멈춘 곳 {len(FS.SEARCH_FAILS)}개**(첫 이유: {FS.SEARCH_FAILS[0][:160]}). 그곳에서는 후보를 덜 찾았을 수 있어요."]
    if CLASSIFY_FAILS:
        L += [f"- **주의: AI 분류를 못 한 묶음 {len(CLASSIFY_FAILS)}개**(이유: {CLASSIFY_FAILS[0][:120]}). "
              "그 후보들은 이번에 판단하지 못했어요. 고친 뒤 다시 돌리세요"]
    L += [""]
    if done:
        L += ["## 넣은 것 / 뺀 것", "| 한 일 | 도구 | 분야 | 이유 |", "|---|---|---|---|"] + \
             [f"| {d['what']} | {d['id']} | {cats.get(d['cat'], d['cat'])} | {d['why']} |" for d in done] + [""]
    if skipped:
        L += ["## 자동으로 못 넣은 것(사람 확인 필요)", "| 후보 | 이유 |", "|---|---|"] + \
             [f"| {s['repo']} | {s['why'][:200]} |" for s in skipped] + [""]
    for cat, p in pl.items():
        L += [f"## {cat}. {cats.get(cat, '')} (지금 {len(p['rows'])}개)", "| 도구 | 별 | 최근 업데이트 | 고정 |", "|---|---|---|---|"]
        L += [f"| {r['id']} | {r['stars']:,} | {str(r['pushed'])[:10]}{'' if r['active'] else ' (오래됨)'}{'' if r['ok'] else ' (GitHub 못 읽음)'} | {r['pinned'] or ''} |"
              for r in p["rows"]]
        if p["cand"]:
            L += ["", "후보(별 순): " + ", ".join(f"{c['repo']}({c['stars']:,})" for c in p["cand"])]
        steps = [f"{c['repo']} 넣기" + (f"(→ {low['id']} 보관)" if low else "") for c, low, _ in p["steps"]]
        L += ["", "계획: " + (" · ".join(steps) if steps else "바꿀 것 없음"), ""]
    path = os.path.join(HERE, f"top_report_{TODAY}{'' if apply else '_미리보기'}.md")
    n = 2
    while apply and os.path.exists(path):   # 같은 날 두 번 돌리면 앞 보고서를 덮지 않게
        path, n = os.path.join(HERE, f"top_report_{TODAY}_{n}.md"), n + 1
    open(path, "w", encoding="utf-8").write("\n".join(L))
    return path


def main():
    apply = "--apply" in sys.argv or "--pr" in sys.argv
    if apply and not queue_writable():
        sys.exit("judgment/review/검토대기.csv가 다른 프로그램(엑셀 등)에 열려 있어요. 닫고 다시 돌리세요")
    entries = load(os.path.join(D, "entries.json"))["entries"]
    state = load_state()
    cands = find_candidates(entries)
    state = classify(cands, state)
    save(STATE, state)
    pins = pinned_ids(entries)
    live = live_meta(entries)
    pl = plan(entries, cands, state, pins, live)
    done, skipped = [], []
    budget = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else RULES["max_new_per_run"]
    if apply:
        # 분야를 돌아가며 하나씩(도구가 적은 분야부터). 넣을지·무엇을 보관할지는 넣기 직전의 지금 상태로 다시 정함
        order = sorted(pl, key=lambda cat: len(pl[cat]["rows"]))
        queues = {cat: candidates_for(cat, cands, state) for cat in order}
        while budget > 0 and any(queues.values()):
            for cat in order:
                if budget <= 0 or not queues[cat]:
                    continue
                c = queues[cat].pop(0)
                cur = load(os.path.join(D, "entries.json"))["entries"]
                rows = rows_of(cat, cur, pinned_ids(cur), live)
                ok, low, why = can_take(c, rows)
                if not ok:
                    queues[cat] = []   # 이 후보가 못 들어가면 별이 더 적은 다음 후보도 못 들어감
                    continue
                arch_file, rec = archived_rec(c["repo"])
                keep = [p for p in (rec or {}).get("pairs", []) if p.get("review_state") in ("human_review", "tested")]
                try:
                    r = NT.add(c["repo"], cat, tid=(rec or {}).get("entry", {}).get("id") if rec else None, write=True,
                               keep_pairs=keep, restore=rec,
                               extra={"rank": {"basis": "stars", "stars": c["stars"], "pushed": c["pushed"], "date": TODAY.isoformat()}})
                except NT.Skip as ex:
                    state["skipped"][c["repo"]] = {"date": TODAY.isoformat(), "reason": str(ex)}
                    skipped.append({"repo": c["repo"], "why": str(ex)})
                    continue
                except SystemExit as ex:   # 재기 중 멈춤(사용 한도·빈 세션 실패 등)은 이번엔 건너뜀
                    skipped.append({"repo": c["repo"], "why": f"멈춤: {ex}"})
                    continue
                except Exception as ex:   # 판정 실패 등(카탈로그는 아직 안 바뀜: 검토 대기 목록을 먼저 쓰고 그다음 카탈로그를 씀)
                    skipped.append({"repo": c["repo"], "why": f"실패: {repr(ex)[:200]}"})
                    continue
                budget -= 1
                done.append({"what": "넣음" + (" (보관에서 복귀)" if rec else ""), "id": r["id"], "cat": cat,
                             "why": f"{why} · 별 {c['stars']:,} · {c['pushed']} 업데이트 · 찾은 곳 {', '.join(c.get('sources', []))} · "
                                    f"판정 {r['pairs']}쌍 · 검토 대기 {r['queue']}줄"})
                if arch_file:   # 복귀: 지금 카탈로그에 없는 상대와의 사람 판정은 보관 기록에 남겨 둠
                    have = {e["id"] for e in load(os.path.join(D, "entries.json"))["entries"]}
                    left = [p for p in rec.get("pairs", []) if p.get("review_state") in ("human_review", "tested") and not {p["a"], p["b"]} <= have]
                    if left:
                        save(os.path.join(ARCHIVE, arch_file), {**rec, "pairs": left, "restored_at": TODAY.isoformat()})
                    else:
                        os.remove(os.path.join(ARCHIVE, arch_file))
                if low:
                    archive(low["id"], f"{r['id']}(별 {c['stars']:,})에 밀림: {why}")
                    done.append({"what": "보관", "id": low["id"], "cat": cat, "why": f"{r['id']}에 밀림({why})"})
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
    branch = f"auto-top-{datetime.datetime.now():%Y-%m-%d-%H%M}"
    added = [d["id"] for d in done if d["what"].startswith("넣음")]
    archived = [d["id"] for d in done if d["what"] == "보관"]
    files = [f"web/app/src/data/{n}" for n in ("entries.json", "compat.json", "desc_en.json", "cards_ko.json")] + \
            [f"server/sample-data/{n}" for n in ("entries.json", "compat.json")] + \
            ["data/features.json", "judgment/review/검토대기.csv", os.path.relpath(report_path, ROOT).replace("\\", "/")] + \
            [f"judgment/new-tools/{i}" for i in added]
    files = [f for f in files if os.path.exists(os.path.join(ROOT, f))]
    # 보관 기록: 새로 보관한 파일 + 복귀해서 지운 파일(이미 커밋돼 있던 것)
    if os.path.isdir(ARCHIVE) or run("git", "ls-files", "data/archive").stdout.strip():
        files.append("data/archive")
    must(run("git", "checkout", "-b", branch), "브랜치 만들기")
    try:
        must(run("git", "add", "-A", "--", *files), "파일 담기")
        must(run("git", "commit", "-m", f"[자동] 분야별 상위 {N}개 유지 {TODAY}"), "커밋")
        must(run("git", "push", "-u", "origin", branch), "올리기")
        body = "\n".join([f"`data/update/auto_top.py --apply --pr`가 만든 PR이에요. 자세한 순위는 `{os.path.relpath(report_path, ROOT)}`.", ""] +
                         [f"- {d['what']}: **{d['id']}** · {d['why']}" for d in done] +
                         ["", "새로 넣은 도구는 '새로 넣음 · 사람 검토 전'으로 보이고, 검토할 줄은 `judgment/review/검토대기.csv`에 쌓였어요."])
        res = must(run("gh", "pr", "create", "--base", "main", "--head", branch, "--title", f"[자동] 분야별 상위 {N}개 유지 {TODAY}", "--body", body), "PR 만들기")
        print(res.stdout.strip())
    finally:
        run("git", "checkout", start)


if __name__ == "__main__":
    main()
