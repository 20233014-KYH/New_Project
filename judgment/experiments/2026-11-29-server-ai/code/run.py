# 서버 AI 판정 미리 시험: 서버(AiJudgeService.prompt)와 같은 요청 문장을 만들어
# claude -p(구독)로 판정시키고, 사람이 검토한 판정과 비교한다. 정답은 요청에 넣지 않는다.
# 사용: python run.py <모델> <결과파일> [seed]
import json, random, subprocess, sys, collections, os, re

REPO = r"C:\Users\User\Desktop\오픈소스_팀플\New_Project"
D = os.path.join(REPO, "web", "app", "src", "data")
model, out = sys.argv[1], sys.argv[2]
seed = int(sys.argv[3]) if len(sys.argv) > 3 else 7

entries = {e["id"]: e for e in json.load(open(os.path.join(D, "entries.json"), encoding="utf-8"))["entries"]}
desc = json.load(open(os.path.join(D, "desc_en.json"), encoding="utf-8"))["desc"]
cards = json.load(open(os.path.join(D, "cards_ko.json"), encoding="utf-8"))["cards"]
compat = json.load(open(os.path.join(D, "compat.json"), encoding="utf-8"))
MIN = compat["criteria"]["overlap_min_tokens"]
FEATS_ALL = json.load(open(os.path.join(REPO, "judgment", "review", "2026-10-18-measure36", "features.json"), encoding="utf-8"))
guide = open(os.path.join(REPO, "judgment", "2026-11-21-cross-ai", "판정지시문.md"), encoding="utf-8").read()

# 사람 검토·직접 시험한 판정에서 골고루 30쌍
rng = random.Random(seed)
pool = collections.defaultdict(list)
for p in compat["pairs"]:
    if p.get("review_state") in ("human_review", "tested"):
        pool[p["relation"]].append(p)
want = {"overlap": 3, "complement": 5, "situational": 11, "none": 11}
batch = []
for rel, n in want.items():
    batch += rng.sample(pool[rel], min(n, len(pool[rel])))
rng.shuffle(batch)

def tool_line(i):
    e, c = entries[i], cards.get(i, {})
    s = f"- {i} (분야 {e['category']}) 설명: {desc.get(i)}"
    if c.get("summary_ko"): s += f" / 한국어 소개: {c['summary_ko']}"
    if c.get("when_ko"): s += f" / 이럴 때: {c['when_ko']}"
    if e.get("scope") is not None: s += f" / 역할 범위: {json.dumps(e['scope'], ensure_ascii=False)}"
    t = e.get("always_on_tokens_est")
    s += f" / 처음 읽는 양: {t if t is not None else '모름'}{'토큰' if t is not None else ''}"
    if os.environ.get("FEATS"):   # 미리 판정 때(build_input.py)처럼 기능 목록을 같이 줌
        items = list((FEATS_ALL.get(e["repo"]) or {}).items())
        if len(items) > 40:
            fl = [n for n, _ in items[:80]] + ([f"... 외 {len(items) - 80}개"] if len(items) > 80 else [])
        else:
            fl = [f"{n}: {(d or '')[:90]}" for n, d in items]
        s += " / 기능 목록: " + "; ".join(fl)
    return s

ids = list(dict.fromkeys(x for p in batch for x in (p["a"], p["b"])))
prompt = guide + "\n\n## 도구 정보\n" + "\n".join(tool_line(i) for i in ids)
prompt += f"\n\n## 판정할 쌍 ({len(batch)}개, 전부)\n" + "\n".join(f"- {p['a']} / {p['b']}" for p in batch) + "\n"

import shutil
exe = shutil.which("claude") or os.path.expanduser("~/.local/bin/claude.exe")
r = subprocess.run([exe, "-p", "--model", model, "--output-format", "json"],
                   input=prompt.encode("utf-8"), capture_output=True)
try:
    meta = json.loads(r.stdout.decode("utf-8"))
except Exception:
    print("rc", r.returncode, r.stdout[:500].decode("utf-8", "replace"), r.stderr[:800].decode("cp949", "replace")); sys.exit(1)
text = meta.get("result", "")
m = re.search(r"\[\s*\{.*\}\s*\]", text, re.S)
got = json.loads(m.group(0)) if m else []

def key(a, b): return "|".join(sorted([a, b]))
gmap = {key(g["a"], g["b"]): g for g in got if g.get("a") and g.get("b")}
rows, ok = [], 0
for p in batch:
    g = gmap.get(key(p["a"], p["b"]))
    raw = g["relation"] if g else None
    rel = raw
    # 서버와 같은 겹침 기준: 겹침인데 한쪽이 기준 미만이면 상황따라로 낮춤
    if rel == "overlap":
        ta = entries[p["a"]].get("always_on_tokens_est") or 0
        tb = entries[p["b"]].get("always_on_tokens_est") or 0
        if not (ta >= MIN and tb >= MIN): rel = "situational"
    hit = rel == p["relation"]
    ok += hit
    rows.append({"a": p["a"], "b": p["b"], "human": p["relation"], "ai_raw": raw, "ai": rel, "hit": hit,
                 "confidence": g.get("confidence") if g else None, "ai_reason": g.get("reason_ko") if g else None,
                 "human_reason": p.get("reason_ko")})
res = {"model": model, "seed": seed, "pairs": len(batch), "answered": len(gmap), "hit": ok,
       "usage": meta.get("usage"), "cost_usd": meta.get("total_cost_usd"), "duration_ms": meta.get("duration_ms"),
       "prompt_chars": len(prompt), "rows": rows}
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
conf = collections.Counter((x["human"], x["ai"]) for x in rows)
print(f"{model}: {ok}/{len(batch)} 맞음, 답 {len(gmap)}개, {meta.get('duration_ms')}ms")
for (h, a), n in sorted(conf.items(), key=str): print(f"  사람 {h:12} AI {a}: {n}")
