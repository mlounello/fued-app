import { describe, expect, it } from "vitest";

import { sniffImage } from "@/lib/feud/image-sniff";
import { mapPayload, type RawPayload } from "@/lib/feud/mappers";

describe("sniffImage", () => {
  it("identifies real formats and rejects others", () => {
    expect(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0]))?.type).toBe("image/png");
    expect(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))?.type).toBe("image/jpeg");
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });
});

describe("mapPayload", () => {
  it("maps snake_case, builds image urls, and keeps hidden answers null", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
    const raw: RawPayload = {
      game: { id: "g", title: "T", show_team_names: true, show_scores: true, team_1_name: "A", team_2_name: "B",
        heading_font: "Oswald", subhead_font: "Gudea", body_font: "Merriweather",
        brand_primary_color: "#111111", brand_secondary_color: "#222222", brand_accent_color: "#333333",
        brand_background_color: "#444444", logo_path: "games/g/logo.png", pregame_path: null, postgame_path: null },
      state: { current_board_id: "b", current_screen: "board", strikes_count: 1, sound_enabled: true, sound_output: "both", answer_font_size: 45,
        show_game_title: true, show_strikes_bar: false, show_scores_bar: false, score_1: 5, score_2: 0, version: 3 },
      boards: [{ id: "b", question_text: "Q", sort_order: 1, answers: [
        { id: "a", display_position: 1, sort_order: 1, is_revealed: false, answer_text: null, point_value: null }] }],
    };
    const p = mapPayload(raw);
    expect(p.assets.logo?.url).toBe("https://x.supabase.co/storage/v1/object/public/app-siena-feud-assets/games/g/logo.png");
    expect(p.assets.pregameImage).toBeNull();
    expect(p.state.showStrikesBar).toBe(false);
    expect(p.state.showScoresBar).toBe(false);
    expect(p.state.soundOutput).toBe("both");
    expect(p.state.answerFontSize).toBe(45);
    expect(p.boards[0].answers[0].answerText).toBeNull();
  });
});

import { contrastRatio } from "@/lib/feud/contrast";

describe("contrastRatio", () => {
  it("matches known WCAG values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#ffffff", "#f7c948")!).toBeLessThan(2); // the old unreadable default
    expect(contrastRatio("#111827", "#f7c948")!).toBeGreaterThan(7);
    expect(contrastRatio("nope", "#fff")).toBeNull();
  });
});
