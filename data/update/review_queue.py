"""사람 검토 대기 목록(judgment/review/검토대기.csv) 하나에 모아 두고, 나중에 한 번에 검토한다.
- 새 도구를 넣을 때(new_tool.py, design_compare.py) 사람이 봐야 할 줄을 여기에 더한다.
- 팀원은 이 파일을 엑셀·구글 시트로 열어 '검수_' 칸 3개만 채운다 → apply_review.py가 한 번에 반영하고 '반영일'을 적는다.
종류
- 판정: 두 도구의 관계(도구A·도구B). 같은 분야 쌍은 전부, 다른 분야 쌍은 두 AI 의견이 다르거나 확신이 낮은 것(기존 과정과 같음)
- 소개: AI가 쓴 한국어 소개(도구A만). 맞음이면 'AI 초안' 표시를 떼고, 틀림이면 검수_고친판정 칸의 글로 바꾼다
- 디자인: 디자인 기준점 비교 결과(도구A만). AI 비교가 형원 기준을 못 맞췄을 때 사람이 가리고 본다
"""
import csv, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PATH = os.path.join(ROOT, "judgment", "review", "검토대기.csv")
HEADER = ["넣은날", "종류", "도구A", "도구B", "지금 판정", "판정1", "판정2", "판정1 이유", "판정2 이유",
          "검수_맞음/틀림/모름", "검수_고친판정", "검수_이유·출처", "반영일"]


def load():
    if not os.path.exists(PATH):
        return []
    return list(csv.DictReader(open(PATH, encoding="utf-8-sig")))


def save(rows):
    os.makedirs(os.path.dirname(PATH), exist_ok=True)
    with open(PATH, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=HEADER)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in HEADER})


def key(r):
    return (r.get("종류", ""), *sorted([r.get("도구A", ""), r.get("도구B", "")]))


def append(new_rows):
    """같은 줄(종류·도구 짝)이 아직 반영 전이면 새 내용으로 바꾸고, 아니면 끝에 더한다"""
    rows = load()
    idx = {key(r): i for i, r in enumerate(rows) if not r.get("반영일")}
    for n in new_rows:
        k = key(n)
        if k in idx:
            rows[idx[k]] = n
        else:
            rows.append(n)
            idx[k] = len(rows) - 1
    save(rows)
    return len(new_rows)


def pending(tid):
    """이 도구에 아직 반영 안 된 검토 줄이 있나"""
    return any(not r.get("반영일") and tid in (r.get("도구A"), r.get("도구B")) for r in load())
