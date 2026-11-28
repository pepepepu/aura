import { describe, expect, it } from "vitest";
import { buildCompatibilityQuery, parseCompatibilityParams, sanitizeName } from "../share";

describe("share", () => {
  it("monta e lê o convite", () => {
    const query = buildCompatibilityQuery({ name: "Ana", ids: ["1", "22", "333"] });
    expect(parseCompatibilityParams(query)).toEqual({
      a: { name: "Ana", ids: ["1", "22", "333"] },
      b: null,
    });
  });

  it("monta e lê o resultado das duas pessoas", () => {
    const query = buildCompatibilityQuery(
      { name: "Ana Maria", ids: ["1"] },
      { name: "Bia", ids: ["2", "3"] }
    );
    const parsed = parseCompatibilityParams(query);
    expect(parsed.a?.name).toBe("Ana Maria");
    expect(parsed.b).toEqual({ name: "Bia", ids: ["2", "3"] });
  });

  it("descarta ids inválidos e limita a 5 músicas", () => {
    const parsed = parseCompatibilityParams("a=1.x.2.3.4.5.6.7&na=Ana");
    expect(parsed.a?.ids).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("ignora a segunda pessoa sem a primeira", () => {
    expect(parseCompatibilityParams("b=1&nb=Bia")).toEqual({ a: null, b: null });
  });

  it("limpa nomes", () => {
    expect(sanitizeName("  Ana   Maria  ")).toBe("Ana Maria");
    expect(sanitizeName("x".repeat(40))).toHaveLength(24);
  });
});
