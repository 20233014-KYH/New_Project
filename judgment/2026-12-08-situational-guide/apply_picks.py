# 12/8 형원 확정본을 화면 데이터(web/app/src/data/reasons_easy.json)에 넣는다.
# 입력: picks_final.json = [{key, line_before, line_after, pick, ...}] (초안 → 초안 안 본 도우미 검사 → 고친 값)
# - picks[key] = 고르는 법 한 줄(상황따라 쌍 아랫줄)
# - line_after가 지금 줄과 다르면('둘 중 하나를 고르면 돼요'류 빈 문장을 지운 경우) reasons[key]도 바꾼다
import json, pathlib
HERE = pathlib.Path(__file__).parent
DATA = HERE.parents[1] / 'web/app/src/data/reasons_easy.json'
final = json.loads((HERE / 'picks_final.json').read_text(encoding='utf-8'))
d = json.loads(DATA.read_text(encoding='utf-8'))
reasons = d['reasons']
picks = {}
changed = 0
for o in final:
    k = o['key']
    assert reasons.get(k, '').strip() == o['line_before'].strip(), f'지금 줄이 바뀜: {k}'
    after = ' '.join(o['line_after'].split())
    if after != reasons[k].strip():
        reasons[k] = after
        changed += 1
    picks[k] = o['pick'].strip()
d['picks'] = dict(sorted(picks.items()))
d['_note_picks'] = ('picks = 상황따라 쌍 아랫줄 "어느 쪽을 켜면 되는지" 한 줄(2026-12-08). 윗줄만으로 고르는 법을 알 수 없는 쌍에만 둔다. '
                    'judgment/2026-12-08-situational-guide 의 검수 통과 줄(문서 대조)을 쉬운 말로 줄였고, 초안을 안 본 도우미가 다시 대조함. '
                    '판정이 바뀌면 이 줄도 고쳐야 함.')
DATA.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print('picks', len(picks), '| 윗줄 바꿈', changed)
