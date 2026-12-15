"""'상황따라' 155쌍에 "이럴 땐 어느 쪽을 켜세요" 한 줄을 붙여 보는 시험(2026-12-08, 화면에는 아직 안 넣음).
- 도구 정보는 11/21 다른 분야 판정과 같은 profile()을 그대로 쓴다(2026-11-21-cross-ai/code/build_input.py)
- 지금 compat.json의 situational 쌍만 골라 3묶음(batches/b1~b3.json)으로 나눈다
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "2026-11-21-cross-ai", "code"))
import build_input as bi  # noqa: E402  (도구 정보·profile()만 빌려 씀, 그 파일의 main은 안 돎)

compat = json.load(open(os.path.join(bi.D, "compat.json"), encoding="utf-8"))["pairs"]
easy = json.load(open(os.path.join(bi.D, "reasons_easy.json"), encoding="utf-8"))["reasons"]
byid = {e["id"]: e for e in bi.entries}
STATE = {"tested": "직접 시험", "human_review": "AI 초안·사람 확인", "ai_estimate": "AI 추정"}

pairs = sorted((p for p in compat if p["relation"] == "situational"), key=lambda p: (p["a"], p["b"]))
N_BATCH = 3
size = -(-len(pairs) // N_BATCH)
os.makedirs(os.path.join(HERE, "batches"), exist_ok=True)
for i in range(N_BATCH):
    chunk = pairs[i * size:(i + 1) * size]
    ids = sorted({t for p in chunk for t in (p["a"], p["b"])})
    out = {
        "pairs": [{
            "a": p["a"], "b": p["b"],
            "지금 판정": "situational",
            "근거 종류": STATE.get(p.get("review_state"), p.get("review_state")),
            "지금 화면 한 줄": easy.get("|".join(sorted([p["a"], p["b"]])), ""),
            "판정 메모(원문)": p.get("reason_ko", ""),
        } for p in chunk],
        "tools": {t: bi.profile(byid[t]) for t in ids},
    }
    path = os.path.join(HERE, "batches", f"b{i + 1}.json")
    json.dump(out, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(path, len(chunk), "쌍", len(ids), "도구", os.path.getsize(path) // 1024, "KB")
