import { describe, expect, it } from "vitest";
import { computeCompatibility, genreOverlap, getTier, paletteDistance } from "../compatibility";
import type { PersonAuraInput, Song } from "../types";

const song = (id: string, artist: string, genre: string): Song => ({
  id,
  title: `Música ${id}`,
  artist,
  album: "",
  cover: "",
  genre,
  previewUrl: null,
});

const person = (name: string, songs: Song[], palettes: string[][]): PersonAuraInput => ({
  name,
  songs,
  palettes,
});

const warm = [["#e0602a", "#f2a65a"], ["#d94f30", "#ffcc66"], ["#c0392b", "#f39c12"]];
const cold = [["#1b3b6f", "#5fa8d3"], ["#0b2545", "#8da9c4"], ["#13315c", "#62b6cb"]];

describe("paletteDistance", () => {
  it("é zero para paletas iguais e simétrica", () => {
    expect(paletteDistance(["#ff0000"], ["#ff0000"])).toBe(0);
    const ab = paletteDistance(warm.flat(), cold.flat());
    const ba = paletteDistance(cold.flat(), warm.flat());
    expect(ab).toBeCloseTo(ba);
  });
});

describe("genreOverlap", () => {
  it("conta repetições e ignora acentos e maiúsculas", () => {
    const result = genreOverlap(["MPB", "Rock", "Rock"], ["mpb", "rock", "Jazz"]);
    expect(result.affinity).toBeCloseTo(2 / 3);
    expect(result.shared).toEqual(["MPB", "Rock"]);
  });

  it("é zero sem nada em comum", () => {
    expect(genreOverlap(["Pop"], ["Metal"]).affinity).toBe(0);
  });
});

describe("computeCompatibility", () => {
  const ana = person(
    "Ana",
    [song("1", "Djavan", "MPB"), song("2", "Gal Costa", "MPB"), song("3", "Queen", "Rock")],
    warm
  );

  it("dá nota máxima para a mesma pessoa", () => {
    const result = computeCompatibility(ana, { ...ana, name: "Ana de novo" });
    expect(result.score).toBe(99);
    expect(result.sharedSongs).toHaveLength(3);
    expect(result.tier.title).toBe("Almas gêmeas sonoras");
  });

  it("dá nota menor para gostos opostos, mas nunca abaixo de 40", () => {
    const bia = person(
      "Bia",
      [song("7", "Slayer", "Metal"), song("8", "Burzum", "Black Metal"), song("9", "Mayhem", "Metal")],
      cold
    );
    const result = computeCompatibility(ana, bia);
    expect(result.score).toBeGreaterThanOrEqual(40);
    expect(result.score).toBeLessThan(65);
    expect(result.sharedGenres).toEqual([]);
  });

  it("valoriza artistas em comum", () => {
    const withShared = person("Bia", [song("10", "Djavan", "Pop")], [cold[0]]);
    const without = person("Bia", [song("10", "Outra", "Pop")], [cold[0]]);
    expect(computeCompatibility(ana, withShared).score).toBeGreaterThan(
      computeCompatibility(ana, without).score
    );
    expect(computeCompatibility(ana, withShared).sharedArtists).toEqual(["Djavan"]);
  });

  it("encontra o par de músicas com cores mais próximas", () => {
    const bia = person("Bia", [song("20", "X", "Pop"), song("21", "Y", "Pop")], [cold[0], ["#d94f30", "#ffcc66"]]);
    const result = computeCompatibility(ana, bia);
    expect(result.bestPair?.a.id).toBe("2");
    expect(result.bestPair?.b.id).toBe("21");
  });

  it("mistura uma cor por música", () => {
    const result = computeCompatibility(ana, person("Bia", ana.songs, cold));
    expect(result.blended).toHaveLength(3);
    result.blended.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/));
  });
});

describe("getTier", () => {
  it("cobre toda a faixa de notas", () => {
    expect(getTier(99).title).toBe("Almas gêmeas sonoras");
    expect(getTier(80).title).toBe("Mesma frequência");
    expect(getTier(40).title).toBe("Universos paralelos");
  });
});
