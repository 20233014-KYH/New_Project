package kr.ac.team1.inventory.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import kr.ac.team1.inventory.dto.Dtos.CategoryDto;
import kr.ac.team1.inventory.dto.Dtos.SituationDto;
import kr.ac.team1.inventory.service.BadRequestException;
import kr.ac.team1.inventory.service.JudgeService;
import kr.ac.team1.inventory.service.ToolService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** 추천받기 직접 적기: 키를 비워 둬서 실제 API는 절대 부르지 않는다(요금이 생기지 않게). AI 답은 꾸민 값으로 거르기만 확인 */
@SpringBootTest(properties = "ANTHROPIC_API_KEY=")
class AiGuideServiceTest {

    @Autowired
    AiGuideService ai;

    @Autowired
    ToolService toolService;

    @Autowired
    JudgeService judgeService;

    @Test
    void 키가_없으면_꺼져_있고_부르지_않는다() {
        assertThat(ai.enabled()).isFalse();
        assertThatThrownBy(() -> ai.read("이틀짜리 해커톤에서 쇼핑몰 화면을 만들어요"))
                .isInstanceOf(AiDisabledException.class).hasMessageContaining("버튼으로");
    }

    @Test
    void 빈_글과_너무_긴_글은_AI를_부르기_전에_막는다() {
        assertThatThrownBy(() -> ai.read("   ")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> ai.read("가".repeat(AiGuideService.MAX_CHARS + 1)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining(AiGuideService.MAX_CHARS + "자");
    }

    @Test
    void 보기에_없는_값은_버리고_고른_할_일의_분야를_더한다() {
        List<CategoryDto> cats = toolService.categories();
        List<SituationDto> sits = judgeService.situations();
        SituationDto s = sits.get(0);
        var raw = new AiGuideService.Reading("short", List.of(99, 1), "very-tight",
                List.of(s.id(), "지어낸-상황", s.id()), "해커톤에서 쓰려는 거로 이해했어요.", false);
        var r = AiGuideService.clean(raw, cats, sits);
        assertThat(r.period()).isEqualTo("short");
        assertThat(r.token()).isEmpty();
        assertThat(r.situations()).containsExactly(s.id());
        assertThat(r.fields()).doesNotContain(99).contains(1, s.category()).isSorted();
        assertThat(r.offTopic()).isFalse();
    }

    @Test
    void 세_번째_답에_빨리_끝내기와_실수로_망가뜨리지_않기가_있다() {
        // 12/18: 시험 결과는 있는데 고를 수 없던 기준 두 개를 3번 질문에 더함(화면 GuidePage.jsx TOKENS와 같은 값)
        for (String t : List.of("fast", "safe")) {
            var raw = new AiGuideService.Reading("", List.of(), t, List.of(), "이해했어요.", false);
            assertThat(AiGuideService.clean(raw, toolService.categories(), judgeService.situations()).token()).isEqualTo(t);
        }
    }

    @Test
    void 형식을_어긴_빈_값이_와도_멈추지_않는다() {
        var raw = new AiGuideService.Reading(null, null, null, null, null, false);
        var r = AiGuideService.clean(raw, toolService.categories(), judgeService.situations());
        assertThat(r.period()).isEmpty();
        assertThat(r.token()).isEmpty();
        assertThat(r.fields()).isEmpty();
        assertThat(r.situations()).isEmpty();
        assertThat(r.understood()).isEmpty();
    }

    @Test
    void 상관없는_글이면_답을_비운다() {
        var raw = new AiGuideService.Reading("long", List.of(1), "tight", List.of("x"), "요리 이야기예요.", true);
        var r = AiGuideService.clean(raw, toolService.categories(), judgeService.situations());
        assertThat(r.offTopic()).isTrue();
        assertThat(r.fields()).isEmpty();
        assertThat(r.situations()).isEmpty();
        assertThat(r.period()).isEmpty();
    }

    @Test
    void 지시문에_화면의_분야와_할_일이_모두_들어간다() {
        String sys = AiGuideService.system(toolService.categories(), judgeService.situations());
        judgeService.situations().forEach(s -> assertThat(sys).contains(s.id() + ": " + s.label()));
        toolService.categories().forEach(c -> assertThat(sys).contains(c.id() + ": " + c.name()));
    }

    @Test
    void 하루_상한을_넘으면_더_부르지_않는다() {
        var limited = new AiGuideService(toolService, judgeService, "", AiJudgeService.DEFAULT_MODEL, 2);
        assertThat(limited.takeQuota()).isTrue();
        assertThat(limited.takeQuota()).isTrue();
        assertThat(limited.takeQuota()).isFalse();
    }
}
