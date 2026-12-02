# 새 오픈소스 판정 시험: 카탈로그에 없는 새 도구를 GitHub에서 읽어(README 앞부분) 서버와 같은 형식으로
# 기존 36개 도구 전부와 판정시킨다. 정답이 없어서 모델끼리 비교하고, 갈린 쌍은 사람이 본다.
# 사용: python new_run.py <모델> <결과파일>
import base64, json, os, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

REPO = r"C:\Users\User\Desktop\오픈소스_팀플\New_Project"
D = os.path.join(REPO, "web", "app", "src", "data")
HERE = os.path.dirname(os.path.abspath(__file__))
model, out = sys.argv[1], sys.argv[2]

NEW = [  # (repo, 분야 추정) — 우리 6개 분야에 들어갈 만한 것만 골랐다(2026-10 이후 생긴 저장소)
    ("microsoft/TokenEconomizer", 2),
    ("haydenschmitty/floorplan", 3),
    ("felipebasurto/unslop-ui", 4),
    ("openqodex/openqodex", 6),
    ("erkamyaman/safe-anything", 6),
    ("KKKKhazix/agent-autoloop", 1),
]

entries = json.load(open(os.path.join(D, "entries.json"), encoding="utf-8"))["entries"]
desc = json.load(open(os.path.join(D, "desc_en.json"), encoding="utf-8"))["desc"]
cards = json.load(open(os.path.join(D, "cards_ko.json"), encoding="utf-8"))["cards"]
guide = open(os.path.join(REPO, "judgment", "2026-11-21-cross-ai", "판정지시문.md"), encoding="utf-8").read()
exe = shutil.which("claude") or os.path.expanduser("~/.local/bin/claude.exe")

def old_line(e):
    i, c = e["id"], cards.get(e["id"], {})
    s = f"- {i} (분야 {e['category']}) 설명: {desc.get(i)}"
    if c.get("summary_ko"): s += f" / 한국어 소개: {c['summary_ko']}"
    if c.get("when_ko"): s += f" / 이럴 때: {c['when_ko']}"
    if e.get("scope") is not None: s += f" / 역할 범위: {json.dumps(e['scope'], ensure_ascii=False)}"
    t = e.get("always_on_tokens_est")
    return s + f" / 처음 읽는 양: {str(t) + '토큰' if t is not None else '모름'}"

def new_info(repo):
    cache = os.path.join(HERE, "readme_" + repo.replace("/", "__") + ".json")
    if os.path.exists(cache):
        return json.load(open(cache, encoding="utf-8"))
    meta = json.loads(subprocess.run(["gh", "api", f"repos/{repo}"], capture_output=True, text=True, encoding="utf-8").stdout)
    rd = json.loads(subprocess.run(["gh", "api", f"repos/{repo}/readme"], capture_output=True, text=True, encoding="utf-8").stdout or "{}")
    text = base64.b64decode(rd.get("content", "")).decode("utf-8", "replace") if rd.get("content") else ""
    text = re.sub(r"<[^>]+>|!\[[^\]]*\]\([^)]*\)", "", text)          # 그림·HTML 태그 빼기
    text = re.sub(r"\n{2,}", "\n", text).strip()[:1500]
    info = {"repo": repo, "id": repo.split("/")[1].lower(), "desc": meta.get("description") or "", "readme": text,
            "stars": meta.get("stargazers_count"), "created": (meta.get("created_at") or "")[:10]}
    json.dump(info, open(cache, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return info

def judge(item):
    repo, cat = item
    n = new_info(repo)
    line = (f"- {n['id']} (분야 {cat}, 새 도구·분야는 추정) 설명: {n['desc']} / README 앞부분: {n['readme'].replace(chr(10), ' ')}"
            f" / 처음 읽는 양: 모름")
    prompt = guide + "\n\n## 도구 정보\n" + line + "\n" + "\n".join(old_line(e) for e in entries)
    prompt += f"\n\n## 판정할 쌍 ({len(entries)}개, 전부)\n" + "\n".join(f"- {n['id']} / {e['id']}" for e in entries) + "\n"
    r = subprocess.run([exe, "-p", "--model", model, "--output-format", "json"], input=prompt.encode("utf-8"), capture_output=True)
    meta = json.loads(r.stdout.decode("utf-8"))
    m = re.search(r"\[\s*\{.*\}\s*\]", meta.get("result", ""), re.S)
    got = json.loads(m.group(0)) if m else []
    for g in got:
        g["relation_raw"] = g.get("relation")
        if g.get("relation") == "overlap":   # 서버와 같음: 새 도구는 아직 안 재서(모름) 겹침이면 상황따라로 낮춤
            g["relation"] = "situational"
            g["same_role"] = True
    return {"repo": repo, "id": n["id"], "stars": n["stars"], "created": n["created"], "answered": len(got),
            "duration_ms": meta.get("duration_ms"), "pairs": got}

with ThreadPoolExecutor(3) as ex:
    res = list(ex.map(judge, NEW))
json.dump({"model": model, "tools": res}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for t in res:
    hits = [f"{g['b'] if g['a'] == t['id'] else g['a']}({g['relation_raw'][:4]})" for g in t["pairs"] if g.get("relation_raw") != "none"]
    print(f"{t['id']}: 답 {t['answered']}/36 · 겹침·상황따라·보완: {', '.join(hits) or '없음'}")
