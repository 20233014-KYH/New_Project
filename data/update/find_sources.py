"""새 도구 후보를 여러 곳에서 모은다 (discover.py · auto_top.py가 같이 씀, 2026-12-15 넓힘).

왜 넓혔나 (12/15 후보 4,168개 비교에서 찾은 구멍)
1) 예전에는 주제(topic)마다 별 순 50개(1쪽)만 받았다. claude-code 주제는 50번째가 별 43,266개라
   그보다 작은 도구는 아무리 좋아도 안 보였다.
2) 주제를 안 단 저장소는 아예 안 보였다. 예: mattpocock/skills(별 34만, 주제 0개), cloudflare/security-audit-skill.

그래서 출처를 5가지로 늘렸다 (모두 GitHub를 읽기만 함)
1) 주제 검색: 쪽당 100개씩 끝까지(최대 max_pages쪽, GitHub 검색 한도는 1,000개)
2) 낱말 검색: 이름·설명에 "claude code" 같은 낱말이 있는 저장소(주제를 안 단 것)
3) README 낱말 검색: 설명엔 없고 README에만 'Claude Code 플러그인'이라고 적은 저장소(별 기준은 따로 높게)
4) Anthropic 공식 플러그인 마켓 목록(anthropics/claude-plugins-official)에 있는 바깥 저장소
5) 사람이 고른 목록 awesome-claude-code의 GitHub 링크
각 후보에 어디서 찾았는지(sources)를 남겨 보고서에 적는다.
"""
import json, re, subprocess, time

BAD_OWNERS = {"orgs", "features", "topics", "settings", "sponsors", "marketplace", "apps", "about", "login", "join",
              "collections", "search", "trending", "site", "contact", "pricing", "enterprise", "team", "security",
              "explore", "notifications", "new", "codespaces", "users", "advisories"}


def _gh(args):
    return subprocess.run(["gh", "api", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")


def repo_of(url):
    """GitHub 주소 → owner/repo (저장소가 아니면 None)"""
    m = re.match(r"https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", url or "")
    if not m or m.group(1).lower() in BAD_OWNERS:
        return None
    name = re.sub(r"\.git$", "", m.group(2))
    return None if name.lower() in {"issues", "pulls", "discussions", "wiki"} else f"{m.group(1)}/{name}"


SEARCH_FAILS = []   # 한도 초과·1,000개 끝이 아닌 이유로 검색이 멈춘 경우(로그인 만료·인터넷 끊김 등). 12/15 김용현 리뷰


def search_all(q, max_pages, log=print):
    """GitHub 저장소 검색을 쪽당 100개씩 끝까지 읽는다. 검색은 1분에 30번까지라 쪽마다 2.1초 쉬고, 한도에 걸리면 1분 기다린다.
    다른 오류로 멈추면 그때까지 찾은 것만 돌려주고, 이유를 SEARCH_FAILS에 남긴다."""
    items = []
    for page in range(1, max_pages + 1):
        for attempt in range(3):
            r = _gh(["-X", "GET", "search/repositories", "-f", f"q={q}", "-f", "sort=stars", "-f", "order=desc",
                     "-f", "per_page=100", "-f", f"page={page}"])
            time.sleep(2.1)
            if r.returncode == 0:
                break
            err = (r.stderr or r.stdout).lower()
            if "rate limit" in err or "secondary" in err:
                log("  검색 한도에 걸려 65초 기다려요")
                time.sleep(65)
                continue
            if "1000 search results" not in err:   # GitHub는 검색 결과를 1,000개까지만 줘요. 그건 정상 끝
                why = (r.stderr or r.stdout).strip().splitlines()[-1:] or ["이유 없음"]
                SEARCH_FAILS.append(f"{q} {page}쪽: {why[0][:120]}")
                log(f"  검색이 멈췄어요({q} {page}쪽): {why[0][:120]}")
            return items
        else:
            SEARCH_FAILS.append(f"{q} {page}쪽: 한도 초과가 3번 이어짐")
            return items
        got = json.loads(r.stdout).get("items", [])
        items += got
        if len(got) < 100:
            break
    return items


def _row(it, source):
    return {"repo": it["full_name"], "stars": it.get("stargazers_count") or 0, "pushed": (it.get("pushed_at") or "")[:10],
            "created": (it.get("created_at") or "")[:10], "archived": bool(it.get("archived")),
            "license": ((it.get("license") or {}).get("spdx_id") or ""),
            "desc": (it.get("description") or "")[:300], "topics": (it.get("topics") or [])[:10], "sources": {source}}


def list_repos(lists, log=print):
    """사람이 고른 목록 두 곳에서 저장소 이름만 모은다 → {owner/repo: 출처}"""
    out = {}
    mk = lists.get("official_marketplace")
    if mk:
        r = _gh([f"repos/{mk}/contents/.claude-plugin/marketplace.json", "-H", "Accept: application/vnd.github.raw"])
        try:
            for p in json.loads(r.stdout).get("plugins", []):
                s = p.get("source")
                rp = None
                if isinstance(s, dict):
                    rp = s.get("repo") or repo_of(s.get("url"))
                rp = rp or repo_of(p.get("homepage"))
                if rp:
                    out.setdefault(rp, "공식 마켓")
        except (json.JSONDecodeError, AttributeError):
            log(f"  공식 마켓 목록을 못 읽었어요({mk})")
    aw = lists.get("awesome")
    if aw:
        r = _gh([f"repos/{aw}/readme", "-H", "Accept: application/vnd.github.raw"])
        for u in re.findall(r"https?://github\.com/[^\s)\]\"'<>#?]+", r.stdout or ""):
            rp = repo_of(u)
            if rp and rp.lower() != aw.lower():
                out.setdefault(rp, "awesome 목록")
    return out


def _meta_query(chunk):
    """저장소 묶음 하나를 GraphQL로 물어본다 → (찾은 것들, GitHub이 '너무 크다'며 거절했는지)"""
    parts = []
    for j, rp in enumerate(chunk):
        o, n = rp.split("/", 1)
        parts.append(f'r{j}: repository(owner: {json.dumps(o)}, name: {json.dumps(n)}) {{ nameWithOwner stargazerCount pushedAt createdAt '
                     f'isArchived description licenseInfo {{ spdxId }} repositoryTopics(first: 10) {{ nodes {{ topic {{ name }} }} }} }}')
    r = _gh(["graphql", "-f", "query={ " + " ".join(parts) + " }"])
    try:
        body = json.loads(r.stdout)
    except json.JSONDecodeError:
        return [], True
    too_big = any(e.get("type") == "RESOURCE_LIMITS_EXCEEDED" or "Resource limits" in (e.get("message") or "")
                  for e in body.get("errors") or [])
    out = []
    for v in (body.get("data") or {}).values():
        if v:
            out.append({"full_name": v["nameWithOwner"], "stargazers_count": v["stargazerCount"], "pushed_at": v["pushedAt"],
                        "created_at": v["createdAt"], "archived": v["isArchived"], "description": v["description"],
                        "license": {"spdx_id": (v.get("licenseInfo") or {}).get("spdxId")},
                        "topics": [x["topic"]["name"] for x in v["repositoryTopics"]["nodes"]]})
    return out, too_big


def meta_batch(repos, log=print, size=50):
    """저장소 여러 개의 별·업데이트·생긴 날을 GraphQL로 묶어서 읽는다(없어진 저장소는 빠짐).
    12/15 고침: 100개씩 물으면 GitHub이 가끔 '너무 크다'며 묶음 전체를 비워 돌려줘서 후보가 소리 없이 빠졌음
    (공식 마켓의 mattpocock/skills ★34만이 이렇게 빠짐) → 50개씩 묻고, 거절되면 반으로 나눠 다시 묻는다."""
    out = []
    todo = [list(repos)[i:i + size] for i in range(0, len(repos), size)]
    while todo:
        chunk = todo.pop()
        got, too_big = _meta_query(chunk)
        if too_big and len(chunk) > 1:
            todo += [chunk[:len(chunk) // 2], chunk[len(chunk) // 2:]]
            continue
        if too_big:
            log(f"  저장소 정보를 못 읽었어요: {chunk[0]}")
        out += got
    return out


def collect(min_stars, since, topics, keywords=(), lists=None, max_pages=10, log=print, readme=()):
    """여러 출처에서 모은 후보 → {owner/repo 소문자: 후보}. 별 min_stars 이상, since 이후 업데이트만 남긴다.
    readme: [{"q": 낱말, "min_stars": 별}] — 설명엔 없고 README에만 'Claude Code'를 적은 도구를 찾는다.
    README 검색은 결과가 너무 많아서(별 500 이상이면 2천 개 넘음) 별 기준을 따로 높게 둔다."""
    found = {}

    def add(it, source):
        key = it["full_name"].lower()
        if key in found:
            found[key]["sources"].add(source)
        else:
            found[key] = _row(it, source)
    base = f"stars:>={min_stars} pushed:>={since}"
    for t in topics:
        items = search_all(f"topic:{t} {base}", max_pages, log)
        log(f"  주제 {t}: {len(items)}개")
        for it in items:
            add(it, f"주제 {t}")
    for kw in keywords:
        items = search_all(f"{kw} in:name,description {base}", max_pages, log)
        log(f"  낱말 {kw}: {len(items)}개")
        for it in items:
            add(it, f"낱말 {kw}")
    for rd in readme:
        items = search_all(f"{rd['q']} in:readme stars:>={max(min_stars, rd.get('min_stars', 0))} pushed:>={since}", max_pages, log)
        log(f"  README 낱말 {rd['q']}: {len(items)}개")
        for it in items:
            add(it, f"README {rd['q']}")
    if lists:
        named = list_repos(lists, log)
        todo = [rp for rp in named if rp.lower() not in found]
        log(f"  목록 저장소 {len(named)}개(새로 읽을 것 {len(todo)}개)")
        for rp in named:
            if rp.lower() in found:
                found[rp.lower()]["sources"].add(named[rp])
        for it in meta_batch(todo, log):
            if it["stargazers_count"] >= min_stars and (it.get("pushed_at") or "")[:10] >= since:
                add(it, named.get(it["full_name"]) or next((v for k, v in named.items() if k.lower() == it["full_name"].lower()), "목록"))
    return found
