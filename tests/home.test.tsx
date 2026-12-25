import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseRitualIds, type AuraField } from "../src/core/aura";
import { paintAura, prepareAura } from "../src/core/auraRender";
import { contrastRatio, rgbToHex } from "../src/core/color";
import { HOME_FIELD, homeFieldFor } from "../src/core/home";
import { HOME_COLORS } from "../src/core/homeColors";
import { paletteFromPixels, type Palette } from "../src/core/palette";
import type { Song } from "../src/core/song";
import { Search } from "../src/pages/Search";
import { refines } from "../src/ui/homeMotion";
import { abandons, createHomeStore, isSearching, trayPath, type HomeStore } from "../src/services/home";

const css = readFileSync(new URL("../src/styles/aura.css", import.meta.url), "utf8");

const makeSong = (id: string, title = `Faixa ${id}`): Song => ({
  id,
  title,
  artist: "Aura",
  album: "Disco",
  cover: `https://is1-ssl.mzstatic.com/${id}/600x600bb.jpg`,
  genre: "",
  previewUrl: null,
  durationMs: 200_000,
});

const solid = (r: number, g: number, b: number): Palette => paletteFromPixels(Array.from({ length: 100 }, () => [r, g, b, 255]).flat());
const RED = solid(220, 30, 40);
const SONGS = [makeSong("11"), makeSong("12"), makeSong("13"), makeSong("14")];

const search = vi.fn<(query: string, signal: AbortSignal) => Promise<Song[]>>();
const readPalette = vi.fn<(song: Song) => Promise<Palette>>();
let store: HomeStore;

beforeEach(() => {
  vi.useFakeTimers();
  search.mockReset().mockResolvedValue(SONGS);
  readPalette.mockReset().mockResolvedValue(RED);
  store = createHomeStore({ search, readPalette });
});

afterEach(() => {
  vi.useRealTimers();
});

const settle = () => vi.advanceTimersByTimeAsync(400);
const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <Search store={store} onPick={() => undefined} />
    </MemoryRouter>,
  );
describe("busca", () => {
  it("espera a digitação e guarda os resultados", async () => {
    store.setQuery("tri");
    store.setQuery("tribalistas");
    expect(store.getState().status).toBe("loading");
    await settle();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0][0]).toBe("tribalistas");
    expect(store.getState()).toMatchObject({ status: "ready", results: SONGS });
  });

  it("preserva modo, termo, resultados e ritual quando a tela é desmontada", async () => {
    store.setMode("ritual");
    store.setQuery("tribalistas");
    await settle();
    store.add(SONGS[0]);
    store.add(SONGS[1]);
    const leave = store.subscribe(() => undefined);
    leave();
    const markup = render();
    expect(markup).toContain('value="tribalistas"');
    expect(markup).toContain("Faixa 14");
    expect(markup).toContain("2 de 3 músicas escolhidas");
    expect(markup).toMatch(/aria-selected="true"[^>]*><span>Ritual de 3/);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("conclui a busca mesmo sem a tela montada", async () => {
    store.setQuery("radiohead");
    await settle();
    expect(store.getState().status).toBe("ready");
  });

  it("não repete a busca quando só mudam espaços", async () => {
    store.setQuery("aura");
    await settle();
    store.setQuery("aura ");
    await settle();
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("ignora a resposta de uma busca cancelada", async () => {
    let finish: (songs: Song[]) => void = () => undefined;
    search.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    store.setQuery("primeira");
    await settle();
    store.setQuery("segunda");
    await settle();
    finish([makeSong("99", "Antiga")]);
    await settle();
    expect(store.getState().results).toEqual(SONGS);
    expect(search.mock.calls[0][1].aborted).toBe(true);
  });

  it("limpa os resultados no erro e permite tentar de novo", async () => {
    store.setQuery("aura");
    await settle();
    search.mockRejectedValueOnce(new Error("rede"));
    store.setQuery("aura viva");
    await settle();
    expect(store.getState()).toMatchObject({ status: "error", results: [] });
    expect(render()).toContain("Tentar de novo");
    store.retry();
    await settle();
    expect(store.getState().status).toBe("ready");
  });

  it("continua ancorada ao apagar até uma letra ou nenhuma", async () => {
    expect(render()).toContain('data-view="welcome"');
    store.setQuery("a");
    expect(render()).toContain('data-view="results"');
    store.setQuery("aura");
    await settle();
    store.setQuery("a");
    expect(store.getState()).toMatchObject({ active: true, status: "idle", results: SONGS });
    expect(render()).toContain('data-view="results"');
    store.setQuery("");
    const blank = render();
    expect(blank).toContain('data-view="results"');
    expect(blank).toContain("Marina Sena");
    expect(blank).toContain('aria-label="Sair da busca"');
    expect(blank).not.toContain('class="home-seal"');
  });

  it("só volta ao início por uma ação explícita", async () => {
    store.setQuery("aura");
    await settle();
    expect(render()).toContain('aria-label="aura, voltar ao início"');
    store.leave();
    expect(store.getState()).toMatchObject({ active: false, query: "", results: [], status: "idle", field: HOME_FIELD });
    expect(render()).toContain('data-view="welcome"');
    const empty = { active: true, query: " " };
    expect(abandons(empty, { held: false, focused: true })).toBe(true);
    expect(abandons(empty, { held: true, focused: true })).toBe(false);
    expect(abandons(empty, { held: false, focused: false })).toBe(false);
    expect(abandons({ active: true, query: "a" }, { held: false, focused: true })).toBe(false);
    expect(abandons({ active: false, query: "" }, { held: false, focused: true })).toBe(false);
  });

  it("não deixa uma busca pendente reabrir a tela depois de sair", async () => {
    store.setQuery("aura");
    store.leave();
    await settle();
    expect(search).not.toHaveBeenCalled();
    expect(store.getState()).toMatchObject({ active: false, results: [] });
  });

  it("refina só a lista: a moldura fica igual e os resultados anteriores seguem visíveis", async () => {
    store.setQuery("aura");
    await settle();
    const frame = (markup: string) => markup.replace(/<link[^>]*>/g, "").replace(/<div id="home-panel".*?<\/section><\/div>/s, "").replace(/value="[^"]*"/, "").replace(/ data-busy="true"/, "");
    const before = render();
    store.setQuery("aura v");
    const during = render();
    expect(during).toContain('aria-busy="true"');
    expect(during.match(/class="song"/g)).toHaveLength(SONGS.length);
    search.mockResolvedValueOnce([makeSong("50")]);
    await settle();
    expect(render().match(/class="song"/g)).toHaveLength(1);
    expect(frame(during)).toBe(frame(before));
    expect(frame(render())).toBe(frame(before));
    expect(css).toMatch(/\.home-results\[aria-busy="true"\] \.song-cover \{\s*opacity: 0\.55/);
  });

  it("reconhece quando só a lista mudou", () => {
    expect(refines("results:track", "results:track", ["list:1,2", "list:3", "note:loading", "mark:1:0"])).toBe(true);
    expect(refines("results:track", "results:track", ["suggestions"])).toBe(true);
    expect(refines("welcome:track", "results:track", ["list:1"])).toBe(false);
    expect(refines("results:track", "results:ritual", ["list:1"])).toBe(false);
    expect(refines("results:ritual", "results:ritual", ["cover:0:11"])).toBe(false);
  });

  it("sugere cinco artistas, nesta ordem, e busca cada um com os acentos", async () => {
    const artists = ["Beyoncé", "Rosalía", "Marina Sena", "Rita Lee", "Red Velvet"];
    const offered = [...render().matchAll(/class="suggestion"><span>([^<]+)<\/span>/g)].map(([, name]) => name);
    expect(offered).toEqual(artists);
    for (const name of artists) {
      store.setQuery(name);
      await settle();
      expect(search.mock.calls.at(-1)![0]).toBe(name);
      expect(store.getState()).toMatchObject({ active: true, query: name, results: SONGS });
    }
  });

  it("volta às sugestões quando o termo é apagado", async () => {
    store.setQuery("aura");
    await settle();
    store.visit.scroll = 300;
    store.setQuery("");
    expect(store.getState()).toMatchObject({ status: "idle", results: [] });
    expect(store.visit.scroll).toBe(0);
    expect(isSearching(store.getState())).toBe(false);
    expect(render()).toContain("Marina Sena");
  });

  it("explica quando nada é encontrado", async () => {
    search.mockResolvedValueOnce([]);
    store.setQuery("zzzz");
    await settle();
    expect(render()).toContain("Nada encontrado para “zzzz”");
  });
});

describe("ritual", () => {
  it("preenche as posições em ordem e reaproveita a que foi liberada", () => {
    for (const song of SONGS.slice(0, 3)) expect(store.add(song)).toBe("added");
    store.remove(1);
    expect(store.getState().slots.map((song) => song?.id ?? null)).toEqual(["11", null, "13"]);
    store.add(SONGS[3]);
    expect(store.getState().slots.map((song) => song?.id)).toEqual(["11", "14", "13"]);
  });

  it("recusa a mesma música com um aviso gentil", () => {
    store.add(SONGS[0]);
    expect(store.add({ ...SONGS[0] })).toBe("duplicate");
    expect(store.getState().slots.filter(Boolean)).toHaveLength(1);
    expect(store.getState().notice).toContain("já está no ritual");
    store.dismissNotice();
    expect(store.getState().notice).toBeNull();
    store.add(SONGS[0]);
    store.add(SONGS[1]);
    expect(store.getState().notice).toBeNull();
  });

  it("avisa quando já está completo", () => {
    SONGS.slice(0, 3).forEach(store.add);
    expect(store.add(SONGS[3])).toBe("full");
    expect(store.getState().slots.map((song) => song?.id)).toEqual(["11", "12", "13"]);
    expect(store.getState().notice).toContain("Toque em uma capa");
  });

  it("guarda a sinastria e o ritual separados, com a mesma busca", async () => {
    store.setMode("ritual");
    store.setQuery("aura");
    await settle();
    SONGS.slice(0, 2).forEach(store.add);
    store.visit.scroll = 120;
    store.setMode("synastry");
    expect(store.getState().slots).toEqual([null, null]);
    expect(store.add(SONGS[2])).toBe("added");
    expect(store.add({ ...SONGS[2] })).toBe("duplicate");
    expect(store.getState().notice).toBe("Essa música já está no encontro.");
    expect(store.add(SONGS[0])).toBe("added");
    expect(store.add(SONGS[1])).toBe("full");
    expect(trayPath(store.getState().slots)).toBe("/sinastria/13-11");
    store.remove(0);
    expect(trayPath(store.getState().slots)).toBeNull();
    store.setMode("track");
    store.setMode("ritual");
    expect(store.getState().slots.map((song) => song?.id ?? null)).toEqual(["11", "12", null]);
    store.setMode("synastry");
    expect(store.getState().slots.map((song) => song?.id ?? null)).toEqual([null, "11"]);
    expect(store.getState()).toMatchObject({ query: "aura", results: SONGS });
    expect(store.visit.scroll).toBe(120);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("aproxima as cores do encontro a cada escolha", async () => {
    readPalette.mockImplementation(async (song) => (song.id === "11" ? solid(20, 60, 200) : RED));
    store.setMode("synastry");
    const empty = store.getState().field;
    store.add(SONGS[0]);
    await settle();
    const one = store.getState().field;
    store.add(SONGS[1]);
    await settle();
    const two = store.getState().field;
    expect(new Set([empty, one, two].map(({ layers }) => layers.map(({ color }) => color).join())).size).toBe(3);
    expect(two.layers.map(({ key }) => key)).toEqual(empty.layers.map(({ key }) => key));
    const poles = ["core", "halo"].map((role) => two.layers.find((layer) => layer.role === role)!.track);
    expect(new Set(poles)).toEqual(new Set([0, 1]));
  });

  it("gera o endereço só com três músicas, na ordem escolhida", () => {
    expect(trayPath([null, null, null])).toBeNull();
    expect(trayPath([SONGS[0], null, SONGS[1]])).toBeNull();
    const path = trayPath([SONGS[2], SONGS[0], SONGS[1]]);
    expect(path).toBe("/ritual/13-11-12");
    expect(parseRitualIds(path!.replace("/ritual/", ""))).toEqual(["13", "11", "12"]);
  });

  it("dá vida ao fundo conforme as capas chegam", async () => {
    store.setMode("ritual");
    const altar = store.getState().field;
    expect(altar).not.toBe(HOME_FIELD);
    store.add(SONGS[0]);
    expect(store.getState().field).toBe(altar);
    await settle();
    const first = store.getState().field;
    expect(first).not.toBe(altar);
    expect(first.ink).not.toBe(altar.ink);
    store.add(SONGS[1]);
    await settle();
    expect(store.getState().field.motion.driftSpeed).toBeGreaterThan(first.motion.driftSpeed);
    store.setMode("track");
    expect(store.getState().field).toBe(HOME_FIELD);
    store.setMode("ritual");
    store.remove(0);
    store.remove(1);
    expect(store.getState().field).toBe(altar);
  });

  it("recolhe a luz ao abrir a busca e a devolve só ao sair", () => {
    store.setQuery("a");
    const searching = store.getState().field;
    expect(searching.motion.glow).toBeLessThan(HOME_FIELD.motion.glow);
    expect(searching.layers.map((layer) => layer.key)).toEqual(HOME_FIELD.layers.map((layer) => layer.key));
    store.setQuery("aura viva");
    expect(store.getState().field).toBe(searching);
    store.setQuery("");
    expect(store.getState().field).toBe(searching);
    store.leave();
    expect(store.getState().field).toBe(HOME_FIELD);
  });

  it("ignora a paleta de uma música já retirada", async () => {
    store.setMode("ritual");
    const altar = store.getState().field;
    store.add(SONGS[0]);
    store.remove(0);
    await settle();
    expect(store.getState().field).toBe(altar);
  });
});

describe("cores e contraste", () => {
  it("têm uma única fonte", () => {
    expect(HOME_FIELD.surface).toBe(HOME_COLORS.surface);
    expect(css).not.toMatch(/--(bg|ink|ink-soft|hairline|focus-ring|shade|glow):/);
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    expect(html).toContain("__HOME_SURFACE__");
    expect(html).not.toMatch(/#[0-9a-f]{6}/i);
    const manifest = JSON.parse(readFileSync(new URL("../public/site.webmanifest", import.meta.url), "utf8")) as { theme_color: string };
    expect(manifest.theme_color).toBe(HOME_COLORS.surface);
  });

  it("mantêm o texto legível direto sobre a aura, com qualquer combinação de capas", () => {
    const covers = [RED, solid(255, 230, 0), solid(255, 255, 255), solid(0, 0, 0), solid(0, 229, 255)].map((palette, i) => ({ id: String(i + 1), palette }));
    const scene = (from: number, to: number) => homeFieldFor({ ritual: true, searching: true, covers: covers.slice(from, to).map((cover, slot) => ({ ...cover, slot })) });
    const fields: AuraField[] = [HOME_FIELD, scene(0, 0), scene(0, 1), scene(1, 2), scene(1, 3), scene(1, 4), scene(2, 5)];
    const pixels = new Uint8ClampedArray(20 * 40 * 4);
    for (const field of fields) {
      expect(new Set([...field.layers.map((layer) => layer.color), field.surface]).size).toBeLessThanOrEqual(4);
      for (const time of [0, 9, 77]) {
        paintAura(prepareAura(field), { width: 20, height: 40, time }, pixels);
        for (let i = 0; i < pixels.length; i += 4) {
          const point = rgbToHex({ r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] });
          expect(contrastRatio(field.ink, point)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(field.inkSoft, point)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(field.hairline, point)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("não usam caixas, vidro, cantos arredondados nem brilhos", () => {
    const home = css.slice(css.indexOf(".sky {")).replace(/mask-image: [^;]+;/g, "").replace("box-shadow: 0 6px 24px -12px rgb(0 0 0 / 0.5);", "");
    expect(home).not.toMatch(/backdrop-filter|box-shadow|drop-shadow|radial-gradient/);
    expect(home.match(/border-radius: [^;]+/g)).toEqual(["border-radius: 0"]);
    expect(home).not.toMatch(/#[0-9a-f]{6}/i);
    for (const name of ["mode-option", "suggestion", "song", "slot-remove", "reveal-button", "home-clear", "text-button", "track-step", "share-mode"]) expect(home).toMatch(new RegExp(`\\n\\.${name} \\{[^}]*background: none`));
  });
});

describe("capas", () => {
  it("recebem duotone pelas cores da aura, sem perder a imagem original", async () => {
    store.setQuery("aura");
    await settle();
    expect(render()).toMatch(/<span class="cover song-cover"><img src="https:[^"]+200x200bb.jpg"/);
    expect(css).toMatch(/\.cover \{[^}]*background: var\(--glow\)/);
    expect(css).toMatch(/\.cover::after \{[^}]*background: var\(--shade\);\s*mix-blend-mode: screen/);
    expect(css).toMatch(/\.cover img \{[^}]*mix-blend-mode: multiply;\s*filter: grayscale\(1\)/);
  });
});

describe("acessibilidade", () => {
  it("nomeia os controles e não oferece mais o leitor", async () => {
    store.setMode("ritual");
    store.setQuery("aura");
    await settle();
    store.add(makeSong("21", "Passarim"));
    const markup = render();
    expect(markup).toContain('role="tablist" aria-label="Modo de leitura"');
    expect(markup).toContain('aria-label="Remover Passarim do passo 01"');
    expect(markup).toContain('aria-label="Limpar busca"');
    expect(markup).toContain('role="search"');
    expect(markup).toContain('aria-label="Busque a música do centro"');
    expect(markup).toContain('href="/privacidade"');
    expect(markup).not.toContain("/ler");
  });

  it("oferece os três modos em abas, com uma só parada de teclado", () => {
    store.setMode("synastry");
    const markup = render();
    expect(markup.match(/role="tab"/g)).toHaveLength(3);
    expect(markup.match(/role="tab"[^>]*tabindex="0"/gi)).toHaveLength(1);
    expect(markup).toMatch(/aria-selected="true"[^>]*><span>Sinastria</);
    expect(markup).toContain('id="home-panel" role="tabpanel"');
    expect(markup).toContain("duas músicas, um encontro");
    expect(markup).toContain('aria-label="Busque a primeira música"');
  });

  it("usa a mesma bandeja enxuta no encontro e marca as escolhidas na lista", async () => {
    store.setMode("synastry");
    store.setQuery("aura");
    await settle();
    store.add(SONGS[1]);
    expect(render()).toContain(">1 / 2<");
    store.add(SONGS[0]);
    const markup = render();
    expect(markup).toContain("Revelar encontro →");
    expect(markup).not.toContain("Revelar aura");
    expect(markup).toContain('aria-label="Remover Faixa 12 do passo 01"');
    expect(markup).toMatch(/class="song-slot"[^>]*>02</);
    expect(markup).not.toContain("Início");
  });

  it("libera o botão principal só com o ritual completo", () => {
    store.setMode("ritual");
    store.add(SONGS[0]);
    expect(render()).toContain(">1 / 3<");
    expect(render()).not.toContain("Revelar aura");
    store.add(SONGS[1]);
    store.add(SONGS[2]);
    expect(render()).not.toMatch(/reveal-button[^>]*disabled/);
    expect(render()).toMatch(/<button[^>]*class="reveal-button"[^>]*><span class="reveal-label">Revelar aura →/);
    expect(render()).not.toContain("3 / 3");
  });

  it("mostra a bandeja em uma linha, sem repetir rótulos, e remove pelo toque na capa", () => {
    store.setMode("ritual");
    store.add(SONGS[0]);
    const markup = render();
    const tray = markup.slice(markup.indexOf('class="ritual-tray"'));
    expect(tray).not.toMatch(/tirar|à espera|slot-title|slot-note/i);
    expect(tray).toContain(`aria-label="Remover ${SONGS[0].title} do passo 01"`);
    expect(tray.match(/class="slot-step"/g)).toHaveLength(2);
    expect(tray).not.toContain(`>${SONGS[0].title}<`);
    store.remove(0);
    expect(render()).toContain(">0 / 3<");
    expect(css).toMatch(/\n\.slots \{[^}]*display: flex/);
  });

  it("anuncia só o que muda de verdade", async () => {
    store.setMode("ritual");
    store.setQuery("aura");
    await settle();
    const markup = render();
    expect(markup.match(/role="status"/g)).toHaveLength(2);
    expect(markup).not.toContain('role="alert"');
    expect(markup).toContain("4 músicas encontradas");
  });

  it("garante foco visível, áreas de toque e texto sem zoom", () => {
    expect(css).toMatch(/:focus-visible \{\s*outline: 2px solid var\(--ink\)/);
    expect(css).toMatch(/\.page :focus-visible \{\s*outline: 2px solid var\(--focus-ring\)/);
    expect(css).toMatch(/\.home-form input \{[^}]*font-size: max\(16px, 1em\)/);
    for (const name of ["mode-option", "suggestion", "reveal-button", "song", "text-button", "home-foot a"]) {
      const height = Number(new RegExp(`\\n\\.${name} \\{[^}]*min-height: (\\d+)px`).exec(css)?.[1]);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    expect(css).toMatch(/\.home-clear \{[^}]*width: 44px;\s*height: 44px/);
    expect(css).toMatch(/\.slot-remove \{[^}]*min-width: 44px;\s*min-height: 44px/);
    expect(css).toMatch(/\.home-bottom \{[^}]*safe-area-inset-bottom/);
  });

  it("respeita movimento reduzido", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.page \*,\s*\.page \*::before,\s*\.page \*::after \{\s*animation: none !important;\s*transition: none !important;/);
  });

  it("faz a entrada curta só na primeira visita", () => {
    expect(render()).toContain('data-arrival="enter"');
    store.visit.entered = true;
    expect(render()).toContain('data-arrival="settled"');
    const duration = Number(/home-rise ([\d.]+)s/.exec(css)?.[1]);
    expect(duration).toBeLessThanOrEqual(0.6);
  });
});
