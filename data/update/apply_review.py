"""사람 검수표(검수_맞음/틀림/모름 · 검수_고친판정 · 검수_이유·출처)를 카탈로그에 넣는다. 몰아서 한 번에 검토한 뒤 돌린다.
- 판정(종류 칸이 없거나 '판정'): compat.json 두 벌
  - 맞음: 판정은 그대로, 검토 상태만 '사람 검토'로 바꾸고 검수 이유를 덧붙임
  - 틀림: 고친 판정으로 바꾸고 이유를 검수 이유로 바꿈(원래 AI 이유는 근거 칸에 남김)
  - 모름·빈칸: 건드리지 않음. 직접 시험한 쌍(tested)도 건드리지 않음
- 소개: cards_ko.json. 맞음이면 'AI 초안' 표시를 떼고, 틀림이면 검수_고친판정 칸의 글로 바꾼 뒤 표시를 뗌
- 디자인: tool_traits.json의 tested 칸에 '사람 확인'을 적음(틀림이면 고칠 곳을 알려 주고 그대로 둠)
- 검토 대기 목록(judgment/review/검토대기.csv)을 넣으면 반영한 줄에 '반영일'을 적고,
  남은 검토 줄이 없는 새 도구는 '사람 검토 전' 표시(review_pending)를 뗀다.
처음 쓴 곳: 다른 분야 540쌍 중 확인필요 158줄을 김용현이 검수(PR #30, judgment/review/2026-11-22-cross-ai-review/검수표_v0.csv)
사용: python apply_review.py <검수표.csv> <출처 표시> [--date YYYY-MM-DD] [--write]   (날짜를 안 주면 오늘)
  예전 검수표를 다시 돌릴 땐 그때 날짜를 주세요(예: 검수표_v0.csv는 --date 2026-11-22).
  '틀림' 줄의 원래 AI 이유는 그 판정의 첫 근거 출처와 함께 근거 칸에 남겨요.
"""
import csv, datetime, json, os, sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
NP = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import review_queue as RQ

D = os.path.join(NP, "web", "app", "src", "data")
COMPATS = [os.path.join(D, "compat.json"), os.path.join(NP, "server", "sample-data", "compat.json")]
ENTRIES = [os.path.join(D, "entries.json"), os.path.join(NP, "server", "sample-data", "entries.json")]
REL = {"겹침": "overlap", "상황따라": "situational", "보완": "complement", "관계 없음": "none"}


def load(p):
    return json.load(open(p, encoding="utf-8"))


def save(p, d):
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def main():
    src_csv, SRC, WRITE = sys.argv[1], sys.argv[2], "--write" in sys.argv
    DATE = sys.argv[sys.argv.index("--date") + 1] if "--date" in sys.argv else datetime.date.today().isoformat()
    is_queue = os.path.abspath(src_csv) == os.path.abspath(RQ.PATH)
    rows = list(csv.DictReader(open(src_csv, encoding="utf-8-sig")))
    todo = {i for i, r in enumerate(rows) if not r.get("반영일") and (r.get("검수_맞음/틀림/모름") or "").strip() in ("맞음", "틀림")}
    applied = set()

    # 1) 판정
    for path in COMPATS:
        d = load(path)
        pm = {frozenset([p["a"], p["b"]]): p for p in d["pairs"]}
        stat = {"맞음": 0, "틀림": 0, "건너뜀": 0}
        for i, r in enumerate(rows):
            if i not in todo or (r.get("종류") or "판정") != "판정":
                continue
            ok, why = r["검수_맞음/틀림/모름"].strip(), (r.get("검수_이유·출처") or "").strip()
            p = pm.get(frozenset([r["도구A"], r["도구B"]]))
            if p is None or p.get("review_state") == "tested":
                stat["건너뜀"] += 1
                continue
            if p.get("review_state") == "human_review" and why and why in (p.get("reason_ko") or ""):
                stat["건너뜀"] += 1   # 이미 반영한 줄(같은 검수표를 두 번 돌려도 이유가 두 번 붙지 않게)
                applied.add(i)
                continue
            now = (r.get("지금 판정") or "").strip()
            if ok == "맞음" and now in REL and REL[now] != p["relation"]:
                # 검토 줄을 넣은 뒤 판정이 다시 바뀐 경우(12/13 발견: ecc×unslop-ui는 줄을 넣을 때 상황따라, 그 뒤 3번 다시 판정해 관계 없음 →
                # 사람이 '상황따라 맞음'이라고 했는데 데이터는 관계 없음으로 남음). 사람이 맞다고 한 판정으로 바꾸고 바꾸기 전 AI 판정은 근거에 남긴다
                first = (p.get("evidence") or [{}])[0]
                p["evidence"].append({"claim": f"AI 판정(고치기 전 {p['relation']}): {p['reason_ko']}"[:600], "type": "ai",
                                      "source": first.get("source", "AI 판정"), "checked_at": first.get("checked_at") or p.get("judged_at")})
                p["relation"] = REL[now]
            if ok == "틀림":
                fixed = (r.get("검수_고친판정") or "").strip()
                if fixed not in REL:
                    print(f"  건너뜀(고친 판정 칸이 비었거나 낯선 말 '{fixed}'): {r['도구A']} / {r['도구B']}")
                    stat["건너뜀"] += 1
                    continue
                first = (p.get("evidence") or [{}])[0]
                p["evidence"].append({"claim": f"AI 판정(고치기 전 {p['relation']}): {p['reason_ko']}"[:600], "type": "ai",
                                      "source": first.get("source", "AI 판정"), "checked_at": first.get("checked_at") or p.get("judged_at")})
                p["relation"], p["reason_ko"] = REL[fixed], why
            elif why:   # 2026-12-12: 이유 칸이 빈 '맞음'은 판정 이유를 그대로 둠(빈 ' / 사람 검토: '가 붙지 않게)
                p["reason_ko"] = p["reason_ko"] + f" / 사람 검토: {why}"
            p["evidence"].append({"claim": why or "사람이 판정과 이유를 확인함(맞음)", "type": "review", "source": SRC, "checked_at": DATE})
            p["review_state"], p["judged_at"] = "human_review", DATE
            stat[ok] += 1
            applied.add(i)
        print("판정", os.path.relpath(path, NP), stat)
        if WRITE:
            save(path, d)

    # 2) 소개·디자인
    kp, tp = os.path.join(D, "cards_ko.json"), os.path.join(D, "tool_traits.json")
    cards, traits = load(kp), load(tp)
    for i, r in enumerate(rows):
        kind = r.get("종류") or "판정"
        if i not in todo or kind == "판정":
            continue
        ok, tid = r["검수_맞음/틀림/모름"].strip(), r["도구A"]
        if kind == "소개" and tid in cards["cards"]:
            c = cards["cards"][tid]
            if ok == "틀림" and (r.get("검수_고친판정") or "").strip():
                fixed = r["검수_고친판정"].strip()   # '소개 || 이럴 때'로 쓰면 둘 다 고침
                summary, _, when = fixed.partition("||")
                c["summary_ko"] = summary.strip()
                if when.strip():
                    c["when_ko"] = when.strip()
            elif ok == "틀림":
                print(f"  소개 틀림인데 고친 글이 없어 그대로 둠: {tid}")
                continue
            c.pop("draft", None)
            applied.add(i)
            print(f"소개 {tid}: {ok} → AI 초안 표시 뗌")
        elif kind == "디자인" and tid in traits.get("traits", {}):
            if ok == "틀림":
                print(f"  디자인 {tid}: 틀림 → tool_traits.json을 손으로 고쳐 주세요({r.get('검수_이유·출처')})")
                continue
            t = traits["traits"][tid].get("tested", "")
            traits["traits"][tid]["tested"] = (t.replace("사람 검토 전", f"사람 확인 {DATE}") if "사람 검토 전" in t
                                               else t + f" · 사람 확인 {DATE}")
            applied.add(i)
            print(f"디자인 {tid}: 사람 확인")
    if WRITE:
        save(kp, cards)
        save(tp, traits)

    # 3) 검토 대기 목록 표시 + '사람 검토 전' 떼기
    #    시트에서 내려받은 사본을 넣어도 원본 검토대기.csv의 같은 줄(종류·도구 짝)에 반영일을 적는다
    if WRITE:
        done = {RQ.key({**rows[i], "종류": rows[i].get("종류") or "판정"}) for i in applied}
        queue = rows if is_queue else RQ.load()
        for q in queue:
            if not q.get("반영일") and RQ.key(q) in done:
                q["반영일"] = DATE
        if queue:
            RQ.save(queue)
    if WRITE:
        for path in ENTRIES:
            d = load(path)
            for e in d["entries"]:
                if e.get("review_pending") and not RQ.pending(e["id"]):
                    e.pop("review_pending")
                    print(f"{e['id']}: 남은 검토 줄이 없어 '사람 검토 전' 표시를 뗌 ({os.path.relpath(path, NP)})")
            save(path, d)
    print(f"반영 {len(applied)}줄 · 날짜 {DATE} · " + ("저장함" if WRITE else "미리보기(--write 없음)"))


if __name__ == "__main__":
    main()
