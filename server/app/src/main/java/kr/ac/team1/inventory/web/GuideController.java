package kr.ac.team1.inventory.web;

import java.util.Map;
import kr.ac.team1.inventory.ai.AiGuideService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 추천받기 '기타: 직접 적기': 글을 서버 AI가 읽고 질문 네 개의 답을 고른다(도구는 기존 추천 엔진이 고름) */
@RestController
@RequestMapping("/api/guide/free-text")
public class GuideController {

    public record FreeTextRequest(String text) {
    }

    private final AiGuideService ai;

    public GuideController(AiGuideService ai) {
        this.ai = ai;
    }

    /** 화면이 직접 적기 칸을 보여 줄지 정한다(키가 없으면 enabled=false → 칸을 숨김) */
    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("enabled", ai.enabled(), "maxChars", AiGuideService.MAX_CHARS);
    }

    /** 글 → 질문 네 개의 답. 빈 글·너무 긴 글은 400, AI가 꺼져 있거나 답하지 못하면 503 */
    @PostMapping
    public AiGuideService.Result read(@RequestBody FreeTextRequest req) {
        return ai.read(req == null ? null : req.text());
    }
}
