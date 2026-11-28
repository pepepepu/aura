import { describe, expect, it } from "vitest";
import { colorDistance, hexToRgb, mixHex, readableTextColor, rgbToHex } from "../color";

describe("color", () => {
  it("converte hex para rgb e de volta", () => {
    expect(hexToRgb("#ff8000")).toEqual({ r: 255, g: 128, b: 0 });
    expect(hexToRgb("#fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(rgbToHex({ r: 255, g: 128, b: 0 })).toBe("#ff8000");
  });

  it("mistura duas cores no meio do caminho", () => {
    expect(mixHex("#000000", "#ffffff")).toBe("#808080");
    expect(mixHex("#ff0000", "#0000ff", 0)).toBe("#ff0000");
  });

  it("mede distância perceptual", () => {
    expect(colorDistance("#123456", "#123456")).toBe(0);
    expect(colorDistance("#000000", "#ffffff")).toBeCloseTo(100, 0);
    expect(colorDistance("#ff0000", "#fe0101")).toBeLessThan(2);
  });

  it("escolhe texto legível", () => {
    expect(readableTextColor("#ffffff")).toBe("#141414");
    expect(readableTextColor("#101030")).toBe("#f5f2ea");
  });
});
