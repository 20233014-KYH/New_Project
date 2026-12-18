"""예전 찾기(주제 6개 × 50개) vs 새 찾기(find_sources.collect)를 같은 규칙으로 비교.

기준 목록(ref_143_2026-12-15.csv): 12/15에 따로 넓게 모은 후보 풀 4,168개에서
Claude가 설명을 읽고 6개 분야 도구로 분류한 것 중 규칙 통과 + 별 2,000 이상 + 카탈로그 밖인 143개.

다시 재기 (저장소 맨 위에서):
    python -X utf8 data/update/finder_check/compare_old_new.py . data/update/finder_check/ref_143_2026-12-15.csv 결과.json
- GitHub 검색 결과는 날마다 바뀌어서 숫자가 조금 달라질 수 있어요.
- 기준 목록 중 그 뒤 카탈로그에 들어간 도구는 저절로 빠져요(그래서 143보다 작아질 수 있어요).
- 12/15 결과: 예전 방법 27개, 새 방법 139개 (README 출처를 빼면 125개)."""
import csv, datetime, json, os, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")
repo_root, pool_csv, out_json = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, os.path.join(repo_root, "data", "update"))
import find_sources as FS
R = json.load(open(os.path.join(repo_root, "data", "update", "top_rules.json"), encoding="utf-8"))
today = datetime.date.today()
since = (today - datetime.timedelta(days=R["active_days"])).isoformat()
entries = json.load(open(os.path.join(repo_root, "web", "app", "src", "data", "entries.json"), encoding="utf-8"))["entries"]
have = {e["repo"].lower() for e in entries}
def ok(name, created, archived):
    if name.lower() in have or archived: return False
    try: age = (today - datetime.date.fromisoformat(created[:10])).days
    except Exception: age = 10**6
    return age >= R["min_age_days"]
# 예전 방법
old = {}
for t in R["topics"]:
    r = subprocess.run(["gh", "api", "-X", "GET", "search/repositories", "-f", f"q=topic:{t} stars:>={R['min_stars']} pushed:>={since}",
                        "-f", "sort=stars", "-f", "per_page=50"], capture_output=True, text=True, encoding="utf-8")
    for it in json.loads(r.stdout).get("items", []):
        if ok(it["full_name"], it.get("created_at") or "", it.get("archived")):
            old[it["full_name"].lower()] = it["stargazers_count"]
print("예전 방법 후보:", len(old), flush=True)
# 새 방법
pool = FS.collect(R["min_stars"], since, R["topics"], R.get("keywords", []), R.get("lists"), R.get("max_pages", 10), readme=R.get("readme_keywords", []))
json.dump({k: v | {"sources": sorted(v["sources"])} for k, v in pool.items()}, open(out_json.replace(".json", "_pool.json"), "w", encoding="utf-8"), ensure_ascii=False)
new = {k: v for k, v in pool.items() if ok(v["repo"], v["created"], v["archived"])}
print("새 방법 후보:", len(new), flush=True)
# 기준 목록
rows = list(csv.DictReader(open(pool_csv, encoding="utf-8-sig")))
ref = [r for r in rows if r["category"] in list("123456") and r["rule_check"] == "자격 있음" and int(r["stars"]) >= 2000 and r["in_catalog"] == "N"]
ref = [r for r in ref if r["repo"].lower() not in have]
hit_old = [r for r in ref if r["repo"].lower() in old]
hit_new = [r for r in ref if r["repo"].lower() in new]
print(f"기준 목록 {len(ref)}개 중 예전 방법 {len(hit_old)}개, 새 방법 {len(hit_new)}개", flush=True)
def kinds(srcs):
    return {s.split(" ")[0] if s.startswith(("주제", "낱말", "README")) else s for s in srcs}
src_count, only_by = {}, {}
for r in hit_new:
    ks = kinds(new[r["repo"].lower()]["sources"])
    for k in ks:
        src_count[k] = src_count.get(k, 0) + 1
    if "주제" not in ks:
        only_by[r["repo"]] = sorted(ks)
only_new = sorted([r for r in hit_new if r["repo"].lower() not in old], key=lambda r: -int(r["stars"]))
json.dump({"date": today.isoformat(), "old_candidates": len(old), "new_candidates": len(new), "ref": len(ref),
           "ref_hit_old": len(hit_old), "ref_hit_new": len(hit_new), "ref_hit_new_by_source": src_count, "ref_found_without_topic": only_by,
           "missed_by_new": sorted([r["repo"] for r in ref if r["repo"].lower() not in new]),
           "only_new_top": [{"repo": r["repo"], "stars": int(r["stars"]), "category": r["category"],
                             "sources": sorted(new[r["repo"].lower()]["sources"])} for r in only_new[:40]]},
          open(out_json, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("출처별(기준 목록 중 새 방법이 찾은 것, 저장소당 한 번):", src_count)
print("주제 검색 없이 찾은 것:", len(only_by))
for r in only_new[:15]:
    print(f"  {r['repo']} {r['stars']} 분야{r['category']} ← {sorted(new[r['repo'].lower()]['sources'])}")
