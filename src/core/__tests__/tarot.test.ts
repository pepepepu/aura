import { describe, expect, it } from "vitest";
import { CARD_SONGS, drawDailyCard, localDateKey } from "../tarot";
import { majorArcana } from "../tarotCards";

describe("tarot", () => {
  it("tem uma música para cada um dos 22 arcanos", () => {
    expect(majorArcana).toHaveLength(22);
    expect(CARD_SONGS).toHaveLength(22);
  });

  it("é a mesma carta para a mesma pessoa no mesmo dia", () => {
    const first = drawDailyCard("Pedro", "2026-11-28");
    expect(drawDailyCard(" pedro ", "2026-11-28").card).toBe(first.card);
  });

  it("varia ao longo dos dias", () => {
    const cards = new Set(
      Array.from({ length: 30 }, (_, i) => drawDailyCard("Pedro", `2026-12-${String(i + 1).padStart(2, "0")}`).card)
    );
    expect(cards.size).toBeGreaterThan(8);
  });

  it("formata a data local", () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
