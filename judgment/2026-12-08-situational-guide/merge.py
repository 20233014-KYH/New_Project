"""초안(out/draft_b*.json) + 검수(out/check_b*.json)를 합쳐 결과(out/result.json)를 만든다. 화면 데이터(compat.json)는 건드리지 않는다.
- 검수 ok → 초안 그대로 / fix → 검수자가 고친 값 / wrong → 못 씀(지금 화면 한 줄 유지)
- 겹침으로 올린 쌍은 기존 기준(docs/judgment-criteria.md: 작은 쪽 처음 읽는 양 ≥ compat criteria.overlap_min_tokens)을 다시 적용해
  못 넘으면 상황따라로 둔다(11/21에 일부러 낮춘 판정과 기준을 같게)
- 토큰 줄은 프로그램이 붙인다: 하나를 끄면 대화 시작에 그 도구의 처음 읽는 양만큼 덜 읽음(entries.json 실측)
"""
import json, os, glob, collections

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, "..", "..", "web", "app", "src", "data")
entries = {e["id"]: e for e in json.load(open(os.path.join(D, "entries.json"), encoding="utf-8"))["entries"]}
crit = json.load(open(os.path.join(D, "compat.json"), encoding="utf-8"))["criteria"]
MIN = crit["overlap_min_tokens"]
fmt = lambda n: f"{n:,}"

rows = []
for b in sorted(glob.glob(os.path.join(HERE, "batches", "b*.json"))):
    name = os.path.basename(b)[:-5]
    inp = json.load(open(b, encoding="utf-8"))["pairs"]
    draft = json.load(open(os.path.join(HERE, "out", f"draft_{name}.json"), encoding="utf-8"))
    check = json.load(open(os.path.join(HERE, "out", f"check_{name}.json"), encoding="utf-8"))
    assert len(inp) == len(draft) == len(check), name
    for i, d, c in zip(inp, draft, check):
        assert (i["a"], i["b"]) == (d["a"], d["b"]) == (c["a"], c["b"]), (name, i["a"], i["b"])
        final = dict(d)
        if c["verdict"] == "fix" and c.get("fixed"):
            final.update({k: v for k, v in c["fixed"].items() if v is not None})
        ta, tb = entries[i["a"]].get("always_on_tokens_est"), entries[i["b"]].get("always_on_tokens_est")
        note = ""
        if final["relation"] == "overlap" and (ta is None or tb is None or min(ta, tb) < MIN):
            final["relation"] = "situational"
            note = f"겹침 기준({fmt(MIN)}토큰) 못 넘어 상황따라 유지"
        v = lambda n: f"약 {fmt(n)}" if n is not None else "못 잼"
        tok = f"끄면 대화 시작에 덜 읽는 양(토큰): {i['a']} {v(ta)} · {i['b']} {v(tb)}"
        rows.append({
            "a": i["a"], "b": i["b"], "batch": name, "근거 종류": i["근거 종류"],
            "지금 화면 한 줄": i["지금 화면 한 줄"],
            "verdict": c["verdict"], "problem": c.get("problem", ""),
            "relation": final["relation"], "confidence": final.get("confidence", ""),
            "same_feature": final.get("same_feature", ""), "choose_ko": final.get("choose_ko", ""),
            "keep_both_ko": final.get("keep_both_ko", ""), "change_reason": final.get("change_reason", ""),
            "merge_note": note, "token_line": tok, "tokens": [ta, tb],
            "usable": c["verdict"] != "wrong",
        })

json.dump(rows, open(os.path.join(HERE, "out", "result.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
cnt = collections.Counter
print("쌍", len(rows))
print("검수", dict(cnt(r["verdict"] for r in rows)))
print("최종 판정", dict(cnt(r["relation"] for r in rows)))
print("확신 낮음", sum(r["confidence"] == "low" for r in rows))
print("근거 종류별 판정 바뀜", dict(cnt((r["근거 종류"], r["relation"]) for r in rows if r["relation"] != "situational")))
print("기준으로 되돌림", [(r["a"], r["b"]) for r in rows if r["merge_note"]])
lens = sorted(len(r["choose_ko"]) for r in rows if r["usable"])
print("한 줄 길이 중앙값/최대", lens[len(lens) // 2], lens[-1])
