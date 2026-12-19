package kr.ac.team1.inventory.service;

import java.util.Map;

/** 화면에 보이는 한국어 이름(로컬 모드 api.js의 KO·RS와 같음) */
final class Labels {

    static final Map<String, String> RELATION = Map.of(
            "overlap", "겹쳐요", "situational", "일부 겹쳐요", "complement", "같이 쓰면 좋아요", "none", "안 겹쳐요");
    static final Map<String, String> REVIEW = Map.of(
            "tested", "직접 시험", "human_review", "사람 검토", "ai_estimate", "AI 추정", "ai_single", "AI 한 번 추정");
    static final Map<String, String> PRIORITY = Map.of(
            "accurate", "틀리지 않는 것", "quality", "결과 품질", "save", "토큰·한도 아끼기", "simple", "설치·관리가 간단한 것", "safe", "실수로 망가뜨리지 않는 것", "fast", "빨리 끝내기");
    /** 중요한 것 보여 주는 순서 */
    static final java.util.List<String> PRIORITY_ORDER = java.util.List.of("accurate", "quality", "save", "fast", "simple", "safe");
    static final String NO_INFO = "확인된 정보 없음";

    private Labels() {
    }
}
