package kr.ac.team1.inventory;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kr.ac.team1.inventory.dto.Dtos.AddItem;
import kr.ac.team1.inventory.dto.Dtos.Answers;
import kr.ac.team1.inventory.dto.Dtos.JudgeItem;
import kr.ac.team1.inventory.dto.Dtos.RecommendResult;
import kr.ac.team1.inventory.dto.Dtos.ToolDto;
import kr.ac.team1.inventory.dto.Dtos.ToolPairDto;
import kr.ac.team1.inventory.service.BadRequestException;
import kr.ac.team1.inventory.service.JudgeService;
import kr.ac.team1.inventory.service.NotFoundException;
import kr.ac.team1.inventory.service.ToolService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** 화면 로컬 모드 시험(web/app/src/api.test.js)과 같은 경우를 서버에서 확인한다. DB는 내장 H2. */
@SpringBootTest
class JudgeServiceTest {

    @Autowired
    JudgeService judge;

    @Autowired
    ToolService tools;

    private static final Answers NONE = new Answers("", "", "", null, null, null);

    @Test
    void 처음_데이터가_DB에_다_들어감() throws Exception {
        assertThat(tools.categories()).hasSize(6);
        // 도구는 자동으로 넣고 빠지므로(분야별 상위 10개) 숫자를 박지 않고 처음 데이터 파일(seed/entries.json)과 비교
        assertThat(tools.list(null, null)).hasSize(seedEntries());
        assertThat(tools.list(null, null).size()).isBetween(36, kr.ac.team1.inventory.service.JudgeService.MAX_TOOLS);
    }

    @Test
    void 겹침_1쌍과_빼기_후보_ecc() {
        List<JudgeItem> pairs = judge.judge(List.of("superpowers", "ecc", "caveman"));
        List<JudgeItem> overlaps = pairs.stream().filter(p -> "overlap".equals(p.relation())).toList();
        assertThat(overlaps).hasSize(1);
        assertThat(overlaps.get(0).a()).isEqualTo("superpowers");
        assertThat(overlaps.get(0).b()).isEqualTo("ecc");

        RecommendResult rec = judge.recommend(List.of("superpowers", "ecc", "caveman"), NONE);
        assertThat(rec.remove()).hasSize(1);
        assertThat(rec.remove().get(0).tool()).isEqualTo("ecc");
        assertThat(rec.remove().get(0).save()).isEqualTo(17491);   // 2026-11-21 Claude Code 2.1.318로 다시 잰 값
        assertThat(rec.remove().get(0).group()).isNull();
    }

    @Test
    void 같은_일_묶음_3개는_둘씩은_상황따라여도_합쳐서_기준을_넘으면_하나만_남긴다() {
        // graphify 795 · codegraph 1,109 · understand-anything 1,355: 둘씩은 작은 쪽이 기준(1,642) 미만이라 상황따라
        List<String> box = List.of("graphify", "codegraph", "understand-anything");
        assertThat(judge.judge(box)).noneMatch(p -> "overlap".equals(p.relation()));
        RecommendResult rec = judge.recommend(box, NONE);
        // 가장 큰 것을 남겨도 795 + 1,109 = 1,904 ≥ 1,642 → 가장 작은 graphify만 남김
        assertThat(rec.remove()).extracting(r -> r.tool()).containsExactly("codegraph", "understand-anything");
        assertThat(rec.remove()).allMatch(r -> r.keep().equals("graphify") && r.group().equals(box));
        assertThat(rec.remove().get(0).reason()).contains("1,904").contains("1,642");
    }

    @Autowired
    kr.ac.team1.inventory.repo.ToolRepository toolRepo;

    @Autowired
    kr.ac.team1.inventory.ai.AiJudgeService ai;

    @Test
    @org.springframework.transaction.annotation.Transactional   // 끝나면 넣은 가짜 도구를 되돌림
    void 안_잰_새_도구는_같은_일_묶음에서_남길_도구로_뽑히지_않는다() {
        toolRepo.save(new kr.ac.team1.inventory.domain.Tool("new-graph", "new-graph", "x/new-graph", 3, "a new code graph", null, null,
                null, null, null, null, null, null, "아직 재지 않음", null, 99));
        for (String o : List.of("graphify", "codegraph", "understand-anything")) {
            pairRepo.save(new kr.ac.team1.inventory.domain.ToolPair("new-graph", o, "situational", "ai_estimate", "같은 일", "[]", "2026-11-29", true));
        }
        RecommendResult rec = judge.recommend(List.of("graphify", "codegraph", "understand-anything", "new-graph"), NONE);
        assertThat(rec.remove()).extracting(r -> r.tool()).containsExactly("codegraph", "understand-anything");
        assertThat(rec.remove()).allMatch(r -> r.keep().equals("graphify") && !r.group().contains("new-graph"));
    }

    @Test
    void 기존_도구는_새로_넣음_표시가_없고_서버_AI는_기능_목록을_받는다() throws Exception {
        ToolDto t = tools.detail("graphify").tool();
        assertThat(t.reviewPending()).isFalse();
        // 소개가 사람 확인 전 초안(11/30 쉬운 말로 다시 씀)인지는 cards_ko.json의 draft를 그대로 따른다
        assertThat(t.summaryDraft()).isEqualTo(cardDraft("graphify"));
        assertThat(t.addedAt()).isNull();
        assertThat(ai.featureList("Graphify-Labs/graphify")).contains("graphify");
        assertThat(ai.model()).isEqualTo("claude-haiku-5-5");
        // Haiku 5.5는 서버 쪽 fallback이 없어서 fallbacks를 보내면 400 → haiku일 땐 안 붙인다
        assertThat(kr.ac.team1.inventory.ai.AiJudgeService.supportsServerFallback("claude-haiku-5-5")).isFalse();
        assertThat(kr.ac.team1.inventory.ai.AiJudgeService.supportsServerFallback("claude-opus-5-5")).isTrue();
    }

    @Test
    void 같은_일_둘만_있으면_묶음_빼기는_없다() {
        assertThat(judge.recommend(List.of("graphify", "codegraph"), NONE).remove()).isEmpty();
    }

    @Test
    void 파워셸이면_rtk_카드에_주의와_효과없음() {
        RecommendResult rec = judge.recommend(List.of("caveman"), new Answers("", "powershell", "", null, null, null));
        AddItem rtk = rec.add().stream().filter(a -> a.tool().equals("rtk")).findFirst().orElseThrow();
        assertThat(rtk.verdict()).isEqualTo("지금 환경에서는 효과가 없어요");
        assertThat(rtk.warnings()).isNotEmpty();
    }

    @Test
    void 다른_분야_쌍도_AI_추정_판정이_있다() {
        // 2026-11-21 다른 분야 540쌍을 Claude·Codex 교차 판정으로 채움 → 카탈로그 36개끼리는 판정 없는 쌍이 없음
        List<JudgeItem> pairs = judge.judge(List.of("caveman", "dbhub"));   // caveman×graphify는 11/22 사람 검토로 바뀜
        assertThat(pairs).singleElement().satisfies(p -> {
            assertThat(p.state()).isEqualTo("saved");
            assertThat(p.review()).isEqualTo("AI 추정");
        });
        assertThat(judge.judge(tools.list(null, null).stream().map(t -> t.id()).toList()))
                .noneMatch(p -> "no_info".equals(p.state()));
        // 직접 시험 기록이 있는 다른 분야 쌍은 시험 결과로
        assertThat(judge.judge(List.of("superpowers", "caveman"))).singleElement()
                .satisfies(p -> assertThat(p.review()).isEqualTo("직접 시험"));
    }

    @Test
    void 분야_필터와_한국어_검색() {
        assertThat(tools.list(1, null)).allMatch(t -> t.category() == 1).isNotEmpty();
        List<ToolDto> found = tools.list(null, "원시인");
        assertThat(found).extracting(ToolDto::id).containsExactly("caveman");
        assertThat(found.get(0).summaryKo()).isNotBlank();
        assertThat(found.get(0).whenKo()).isNotBlank();
    }

    @Test
    void 검수_상태가_그대로_화면까지_전달되고_새_도구_판정은_직접_시험_없이_저장된_상태_그대로() throws Exception {
        // 도구가 자동으로 넣고 빠져도 깨지지 않게, 기대값을 DB에 저장된 판정 상태에서 센다
        Map<String, Long> want = new HashMap<>();
        Map<String, String> stored = new HashMap<>();   // 쌍마다 DB에 저장된 상태(화면 이름으로)
        java.util.Set<String> ids = tools.list(null, null).stream().map(ToolDto::id).collect(java.util.stream.Collectors.toSet());
        for (var p : pairRepo.findAll()) {
            String label = Map.of("tested", "직접 시험", "human_review", "사람 검토", "ai_estimate", "AI 추정", "ai_single", "AI 한 번 추정")
                    .get(p.getReviewState());
            stored.put(p.getA().compareTo(p.getB()) < 0 ? p.getA() + "|" + p.getB() : p.getB() + "|" + p.getA(), label);
            if (ids.contains(p.getA()) && ids.contains(p.getB())) {
                want.merge(label, 1L, Long::sum);
            }
        }
        Map<String, String> seen = new HashMap<>();
        java.util.Set<String> fresh = tools.list(null, null).stream().filter(ToolDto::reviewPending).map(ToolDto::id)
                .collect(java.util.stream.Collectors.toSet());   // 새로 넣고 사람 검토 전인 도구
        for (ToolDto t : tools.list(null, null)) {
            for (ToolPairDto p : tools.detail(t.id()).pairs()) {
                String key = p.a().compareTo(p.b()) < 0 ? p.a() + "|" + p.b() : p.b() + "|" + p.a();
                if (fresh.contains(p.a()) || fresh.contains(p.b())) {
                    // 새 도구('사람 검토 전')라도 판정 줄은 사람이 따로 검수할 수 있다(12/12 #60: unslop-ui 판정 9쌍 검수, 디자인 비교 줄은 남음)
                    assertThat(p.review()).isNotEqualTo("직접 시험").isEqualTo(stored.get(key));
                }
                seen.put(key, p.review());
            }
        }
        Map<String, Long> got = new HashMap<>();
        seen.values().forEach(r -> got.merge(r, 1L, Long::sum));
        assertThat(got).isEqualTo(want);
        assertThat(got.get("사람 검토")).isGreaterThanOrEqualTo(200L);   // 11/22까지 사람이 검토한 판정이 사라지지 않았는지(처음 245)
    }

    private boolean cardDraft(String id) throws Exception {
        try (var in = new org.springframework.core.io.ClassPathResource("seed/cards_ko.json").getInputStream()) {
            return new tools.jackson.databind.ObjectMapper().readTree(in).path("cards").path(id).path("draft").asBoolean(false);
        }
    }

    private int seedEntries() throws Exception {
        try (var in = new org.springframework.core.io.ClassPathResource("seed/entries.json").getInputStream()) {
            return new tools.jackson.databind.ObjectMapper().readTree(in).path("entries").size();
        }
    }

    @Test
    void 저장된_판정에는_이유_출처_확인일() {
        JudgeItem p = judge.judge(List.of("superpowers", "ecc")).get(0);
        assertThat(p.reason()).isNotBlank();
        assertThat(p.sources()).isNotEmpty();
        assertThat(p.judgedAt()).isEqualTo("2026-10-19");
        assertThat(judge.recommend(List.of("superpowers", "ecc"), NONE).remove().get(0).reason()).isNotBlank();
    }

    @Test
    void 없는_도구나_너무_많은_도구는_거절() {
        assertThatThrownBy(() -> judge.judge(List.of("superpowers", "없는도구"))).isInstanceOf(BadRequestException.class);
        List<String> many = java.util.stream.IntStream.range(0, JudgeService.MAX_TOOLS + 1).mapToObj(i -> "t" + i).toList();
        assertThatThrownBy(() -> judge.judge(many)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void 같은_도구를_두_번_담아도_한_번만() {
        assertThat(judge.judge(List.of("superpowers", "superpowers", "ecc"))).hasSize(1);
    }

    @Test
    void 상황_질문_선택지는_화면에_올리는_규칙_16개() {
        // 용현 규칙 v1: plan-new·idea-vague(gstack)는 블라인드 비교 대기라 화면에 안 올림, doc 줄·주의 줄은 선택지가 아님
        assertThat(judge.situations()).hasSize(16);
        assertThat(judge.situations().get(0).id()).isEqualTo("prd");
    }

    @Test
    void 상황을_고르면_기본으로_되는_것_깔면_좋은_도구_비용_카드() {
        var card = judge.recommend(List.of("superpowers"), new Answers("", "", "", "e2e-test", null, null)).situation();
        assertThat(card.base()).contains("11/12");
        assertThat(card.tools()).extracting(t -> t.id()).containsExactly("playwright-mcp");
        assertThat(card.tools().get(0).inBox()).isFalse();
        assertThat(card.cost()).startsWith("과제 전체 토큰은 기본 기능과 비슷하거나 적었어요");   // 12/19 재검수: '추가 비용 없음'은 무엇과 비교했는지 없어서 바꿈
        assertThat(card.resultType()).isEqualTo("기본충분");   // 규칙 v1: 11/12 vs 12/12라 기본 기능으로 충분
        assertThat(card.evidence()).isEqualTo("직접 시험");
    }

    @Test
    void 도구_상세에_기본_기능과_비교한_시험_상황이_붙는다() {
        var sits = tools.detail("headroom").situations();
        assertThat(sits).extracting(x -> x.id()).containsExactly("big-tool-output");
        assertThat(sits.get(0).picks()).extracting(x -> x.priority()).containsExactly("accurate", "quality", "save", "simple");
        assertThat(sits.get(0).picks().get(3).chosen()).isEqualTo("기본 기능");
        assertThat(tools.detail("codegraph").situations()).extracting(x -> x.id()).containsExactly("code-find", "code-flow");
        assertThat(tools.detail("tdd-guard").situations()).isEmpty();
    }

    @Test
    void 목적을_고르면_더하기_꺼도_되는_것_그대로를_정한다() {
        var hack = judge.recommend(List.of("caveman"), new Answers("", "", "", null, "accurate", "hackathon")).goal();
        assertThat(hack.situations()).hasSize(4);   // plan-new·idea-vague는 화면에 안 올림
        assertThat(hack.add()).extracting(x -> x.tool()).containsExactly("headroom");   // 규칙 v1: e2e-test는 기본 기능으로 충분
        assertThat(hack.add().get(0).warnings()).anyMatch(w -> w.contains("caveman"));
        assertThat(hack.keep()).isEmpty();

        // 토큰이 중요하고, 시험에서 '기본 기능으로 충분'이던 상황의 도구가 도구함에 있으면 꺼도 되는 것
        var lp = judge.recommend(List.of("graphify"), new Answers("", "", "", null, "save", "long-project")).goal();
        assertThat(lp.turnOff()).extracting(x -> x.tool()).containsExactly("graphify");
        assertThat(lp.turnOff().get(0).situations()).containsExactly("큰 코드에서 함수나 기능이 어디 있는지 찾고 싶어요");

        // 규칙 v1: 토큰 아끼기에서 큰 결과 줄이기는 caveman이 아니라 headroom.
        // 12/20 형원: 긴 명령 출력도 토큰 고민이라 rtk를 보여 줌(전에는 기본 기능으로 충분). PowerShell이면 rtk가 안 돈다는 주의가 붙는다
        var save = judge.recommend(List.of("caveman"), new Answers("", "powershell", "", null, "save", "save-limit")).goal();
        assertThat(save.keep()).isEmpty();
        assertThat(save.add()).extracting(x -> x.tool()).containsExactly("rtk", "headroom");
        assertThat(save.add().get(0).warnings()).anyMatch(w -> w.contains("PowerShell"));

        // 중요한 것을 안 고르면 상황 카드만
        var none = judge.recommend(List.of("caveman"), new Answers("", "", "", null, null, "hackathon")).goal();
        assertThat(none.add()).isEmpty();
        assertThat(none.situations()).hasSize(4);
        assertThat(judge.goals()).hasSize(6);
    }

    @Test
    void 중요한_것을_고르면_시험_결과로_도구를_하나_고른다() {
        var acc = judge.recommend(List.of(), new Answers("", "", "", "big-tool-output", "accurate", null)).situation().pick();
        assertThat(acc.base()).isFalse();
        assertThat(acc.tools()).extracting(t -> t.id()).containsExactly("headroom");
        assertThat(acc.label()).isEqualTo("틀리지 않는 것");
        var save = judge.recommend(List.of(), new Answers("", "", "", "big-tool-output", "save", null)).situation().pick();
        assertThat(save.tools()).extracting(t -> t.id()).containsExactly("headroom");   // 규칙 v1(priority_v1)
        var big = judge.recommend(List.of(), new Answers("", "", "", "big-tool-output", "save", null)).situation();
        assertThat(big.cautions()).hasSize(1);   // caveman 주의: 큰 JSON에서 중요한 값을 놓침
        assertThat(big.cautions().get(0).tools()).extracting(t -> t.id()).containsExactly("caveman");
        var safe = judge.recommend(List.of(), new Answers("", "", "", "db-ask", "safe", null)).situation().pick();
        assertThat(safe.tools()).extracting(t -> t.id()).containsExactly("dbhub");
        var base = judge.recommend(List.of(), new Answers("", "", "", "code-find", "save", null)).situation().pick();
        assertThat(base.base()).isTrue();
        assertThat(base.tools()).isEmpty();
        // 시험에서 차이를 확인 못 한 조합·중요한 것을 안 고름 → null
        assertThat(judge.recommend(List.of(), new Answers("", "", "", "usage-view", "accurate", null)).situation().pick()).isNull();
        assertThat(judge.recommend(List.of(), new Answers("", "", "", "db-ask", null, null)).situation().pick()).isNull();
    }

    @Test
    void 추천_도구가_도구함_도구와_겹치거나_비슷하면_카드에_알린다() {
        // gsd-core(도구함) ↔ superpowers(추천) = 겹침, serena(도구함) ↔ codegraph(추천) = 상황따라
        var multi = judge.recommend(List.of("gsd-core"), new Answers("", "", "", "multi-day", null, null)).situation();
        assertThat(multi.tools().get(0).overlapWith()).containsExactly("gsd-core");
        var find = judge.recommend(List.of("serena"), new Answers("", "", "", "code-find", null, null)).situation();
        var codegraph = find.tools().stream().filter(t -> t.id().equals("codegraph")).findFirst().orElseThrow();
        assertThat(codegraph.similarTo()).containsExactly("serena");
        assertThat(codegraph.overlapWith()).isEmpty();
        var serena = find.tools().stream().filter(t -> t.id().equals("serena")).findFirst().orElseThrow();
        assertThat(serena.inBox()).isTrue();
        assertThat(serena.similarTo()).isEmpty();
    }

    @Test
    void 이미_담은_도구는_inBox로_표시하고_제작자_설명뿐인_줄은_화면에서_뺀다() {
        var debug = judge.recommend(List.of("playwright-mcp"), new Answers("", "", "", "site-debug", null, null)).situation();
        assertThat(debug.tools()).hasSize(2);
        assertThat(debug.tools().get(0).inBox()).isTrue();
        var sec = judge.recommend(List.of("superpowers"), new Answers("", "", "", "security", null, null)).situation();
        assertThat(sec.evidence()).isEqualTo("직접 시험");   // S6-03b(doc)는 빠지고 S6-03(직접 시험)만 남음
        assertThat(sec.resultType()).isEqualTo("기본충분");
    }

    @Test
    void 결과_품질이_중요하면_토큰이_더_들어도_결과가_나았던_도구를_고른다() {
        var multi = judge.recommend(List.of(), new Answers("", "", "", "multi-day", "quality", null)).situation().pick();
        assertThat(multi.label()).isEqualTo("결과 품질");
        assertThat(multi.tools()).extracting(t -> t.id()).containsExactly("superpowers");
        assertThat(judge.recommend(List.of(), new Answers("", "", "", "code-find", "quality", null)).situation().pick().base()).isTrue();
        var hack = judge.recommend(List.of(), new Answers("", "", "", null, "quality", "hackathon")).goal();
        assertThat(hack.add()).extracting(x -> x.tool()).containsExactly("playwright-mcp", "headroom");
        // '또는'으로 묶인 도구는 하나만: 없으면 첫 번째만 더하기, 하나가 이미 있으면 그대로
        var legacy = judge.recommend(List.of(), new Answers("", "", "", null, "quality", "legacy")).goal();
        assertThat(legacy.add()).extracting(x -> x.tool()).containsExactly("playwright-mcp");
        var has = judge.recommend(List.of("chrome-devtools-mcp"), new Answers("", "", "", null, "quality", "legacy")).goal();
        assertThat(has.add()).isEmpty();
        assertThat(has.keep()).extracting(x -> x.tool()).containsExactly("chrome-devtools-mcp");
    }

    @Autowired
    kr.ac.team1.inventory.seed.SeedLoader seed;

    @Autowired
    kr.ac.team1.inventory.repo.ToolPairRepository pairRepo;

    @Test
    @org.springframework.transaction.annotation.Transactional
    void 데이터_맞추기를_다시_돌리면_DB에서_바뀐_판정도_파일_값으로_돌아온다() throws Exception {
        // MySQL처럼 데이터가 남는 DB를 흉내: 판정 하나를 DB에서 바꿔 두고 데이터 맞추기를 다시 돌린다
        var p = pairRepo.findAll().stream().filter(x -> x.getPairKey().equals(kr.ac.team1.inventory.domain.PairKeys.of("superpowers", "ecc"))).findFirst().orElseThrow();
        p.updateFrom(new kr.ac.team1.inventory.domain.ToolPair("superpowers", "ecc", "none", "ai_estimate", "옛 값", "[]", "2000-01-01"));
        long before = pairRepo.count();
        int situations = judge.situations().size();
        seed.run(null);
        seed.run(null);
        assertThat(pairRepo.count()).isEqualTo(before);
        assertThat(judge.judgment("superpowers", "ecc").relation()).isEqualTo("overlap");   // 파일 값으로 돌아옴
        assertThat(judge.situations()).hasSize(situations);
        assertThat(judge.recommend(List.of(), new Answers("", "", "", "multi-day", "quality", null)).situation().pick().tools())
                .extracting(t -> t.id()).containsExactly("superpowers");
    }

    @Test
    void 디자인_도구는_추천_대신_직접_써_본_특징을_보여_준다() {
        assertThat(tools.detail("impeccable").traits().path("how").asString()).contains("알아서");
        assertThat(tools.detail("caveman").traits()).isNull();
        assertThat(judge.situations()).noneMatch(s -> s.category() == 4);
    }

    @Test
    void 상황을_안_고르거나_없는_상황이면_카드_없음() {
        assertThat(judge.recommend(List.of("superpowers"), NONE).situation()).isNull();
        assertThat(judge.recommend(List.of("superpowers"), new Answers("", "", "", "없는상황", null, null)).situation()).isNull();
    }
}
