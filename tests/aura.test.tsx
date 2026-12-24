import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SoundProfile } from "../src/core/analysis";
import { plateOf } from "../src/core/plate";
import { paletteFromPixels, type Palette } from "../src/core/palette";
import type { Song } from "../src/core/song";
import Legal from "../src/pages/Legal";
import { Reading } from "../src/pages/Reading";
import { createAuraSession, readTarget, type AuraSession } from "../src/services/aura";
import { PreviewPlayer } from "../src/services/preview";
import { redirectOf } from "../src/services/routes";
import { auraLink, auraPath, copyText } from "../src/services/share";
import { Engraving } from "../src/ui/Engraving";
import { TrackList } from "../src/ui/TrackList";
import { weaveAt } from "../src/core/weave";
import { weave } from "../src/ui/weave";

const LABELS = /Aura · Leitura|Sinastria · Encontro|Ritual · Tríade|Campo (noturno|lunar|solar|em brasa)|Meia-luz|Lâmina|omen-(head|margin|rule)/i;
const makeSong = (id: string, patch: Partial<Song> = {}): Song => ({
  id,
  title: `Faixa ${id}`,
  artist: "Aura",
  album: "Disco",
  cover: `https://is1-ssl.mzstatic.com/${id}/600x600bb.jpg`,
  genre: "",
  previewUrl: `https://audio-ssl.itunes.apple.com/${id}.m4a`,
  durationMs: 200_000,
  ...patch,
});

const solid = (r: number, g: number, b: number): Palette => paletteFromPixels(Array.from({ length: 100 }, () => [r, g, b, 255]).flat());
const PALETTES: Record<string, Palette> = { "11": solid(20, 60, 140), "12": solid(250, 210, 90), "13": solid(200, 40, 60) };
const SONGS = [makeSong("11"), makeSong("12"), makeSong("13")];

const SOUND: SoundProfile = {
  frames: Array.from({ length: 40 }, (_, i) => ({ rms: (i % 10) / 10, brightness: 0.6, texture: 0.5, flux: 0.2, chroma: new Array<number>(12).fill(1 / 12), bass: 0.5, mid: 0.5, treble: 0.3 })),
  frameRate: 20,
  key: { tonic: 7, mode: "maior", confidence: 0.8 },
  chroma: new Array<number>(12).fill(1 / 12),
  loudness: 0.6,
  dynamics: 0.3,
  brightness: 0.6,
  texture: 0.5,
  pulse: 110,
  pulseConfidence: 0.8,
  density: 0.5,
  bands: { bass: 0.5, mid: 0.5, treble: 0.3 },
};

const findSongs = vi.fn<(ids: readonly string[], signal: AbortSignal) => Promise<(Song | null)[]>>();
const readPalette = vi.fn<(song: Song) => Promise<Palette>>();
const hear = vi.fn<(song: Song, signal: AbortSignal) => Promise<SoundProfile | null>>();
let session: AuraSession;

beforeEach(() => {
  findSongs.mockReset().mockImplementation(async (ids) => ids.map((id) => SONGS.find((song) => song.id === id) ?? null));
  readPalette.mockReset().mockImplementation(async (song) => PALETTES[song.id]);
  hear.mockReset().mockImplementation(async (song) => (song.previewUrl ? SOUND : null));
  session = createAuraSession({ findSongs, readPalette, hear, measure: async (song) => song.durationMs / 1000 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const open = (path: string, known?: Song[]) => session.open(readTarget(path)!, known);
const silent = () => new PreviewPlayer({ createAudio: () => ({}) as HTMLAudioElement, createContext: () => null });
const render = (path: string, staged = false) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Reading session={session} player={silent()} staged={staged} />
    </MemoryRouter>,
  );

const textOf = (markup: string) => markup.replace(/<[^>]+>/g, "");

describe("tela da aura", () => {
  it("revela uma música só com número, arquétipo e uma leitura breve", async () => {
    open("/musica/11");
    await flush();
    const { aura, status } = session.getState();
    expect(status).toBe("ready");
    const markup = render("/musica/11");
    const { number, archetype, reading } = aura!.symbols;
    for (const text of [number, archetype, "Faixa 11", "Aura"]) expect(markup).toContain(text);
    expect(textOf(markup)).toContain(reading);
    expect(markup.match(/class="omen-text/g)).toHaveLength(1);
    expect(markup).not.toMatch(LABELS);
    expect(markup).not.toMatch(/<dl|<dt|só pelas cores da capa|undefined|NaN/);
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup.match(/<span>Ouvir<\/span>/g)).toHaveLength(1);
    expect(markup).toContain("<span>Compartilhar</span>");
    expect(markup).toContain("Copiar link");
  });

  it("revela o ritual com as três músicas na ordem escolhida", async () => {
    open("/ritual/13-11-12");
    await flush();
    const markup = render("/ritual/13-11-12");
    const order = ["01, Faixa 13", "02, Faixa 11", "03, Faixa 12"].map((text) => markup.indexOf(`aria-label="${text}"`));
    expect(order.every((at, i) => at > (order[i - 1] ?? 0))).toBe(true);
    expect(markup.match(/aria-label="Ouvir Faixa/g)).toHaveLength(1);
    expect(markup.match(/class="track-title"/g)).toHaveLength(1);
    expect(session.getState().aura!.kind).toBe("ritual");
    expect(markup).not.toMatch(LABELS);
    expect(markup).toContain('data-figure="triad"');
  });

  it("avisa com sutileza só quando faltou som", async () => {
    const mute = makeSong("12", { previewUrl: null });
    findSongs.mockResolvedValue([SONGS[0], mute, SONGS[2]]);
    hear.mockImplementation(async (song) => (song.id === "11" ? SOUND : null));
    open("/ritual/11-12-13");
    await flush();
    expect(session.getState().aura!.source).toBe("partial");
    const markup = render("/ritual/11-12-13");
    expect(markup).not.toContain("só pela capa");
    const second = renderToStaticMarkup(<TrackList songs={[mute]} tracks={[session.getState().aura!.tracks[1]]} listening={{ state: "idle", url: null }} onListen={() => undefined} />);
    expect(second).toContain("só pela capa");
    expect(second).not.toContain("Ouvir");
    findSongs.mockResolvedValue([mute]);
    open("/musica/12");
    await flush();
    expect(render("/musica/12")).toContain("só pela capa");
    expect(render("/musica/12")).toContain("Sem prévia");
  });

  it("mostra a música enquanto escuta e anuncia uma vez só", async () => {
    hear.mockImplementation(() => new Promise(() => undefined));
    open("/musica/11", SONGS);
    await flush();
    const markup = render("/musica/11");
    expect(markup).toContain("condensando a luz</h1>");
    expect(markup).toContain('data-bodies="1"');
    expect(markup).toContain(">Faixa 11<");
    expect(markup).toContain('aria-busy="true"');
    expect(markup).not.toContain('role="alert"');
  });

  it("mostra só a faixa ativa e marca o passo que está tocando", () => {
    const list = (url: string | null) => renderToStaticMarkup(<TrackList songs={SONGS} tracks={null} listening={{ state: "playing", url }} onListen={() => undefined} />);
    expect(list(SONGS[1].previewUrl)).toContain('aria-label="Pausar Faixa 12"');
    SONGS.forEach((song, i) => {
      const markup = list(song.previewUrl);
      expect(markup).toContain(`aria-pressed="true" aria-label="0${i + 1}, ${song.title}"`);
      expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1);
      expect(markup.match(/class="track-title"/g)).toHaveLength(1);
      expect(markup).toContain(`</span>${song.title}</p>`);
    });
    expect(list(null)).not.toContain("Pausar");
    expect(list(null)).toContain('aria-pressed="true" aria-label="01, Faixa 11"');
  });
});

describe("interlúdio", () => {
  it("entra com o número certo de corpos e um rótulo só, e segura a leitura até a fusão", async () => {
    const labels = { "/musica/11": "condensando a luz", "/sinastria/11-12": "entrelaçando", "/ritual/11-12-13": "reunindo a tríade" };
    for (const [i, [path, label]] of Object.entries(labels).entries()) {
      open(path);
      await flush();
      expect(session.getState().status).toBe("ready");
      const markup = render(path, true);
      expect(markup).toContain(`data-bodies="${i + 1}"`);
      expect(markup).toContain(`${label}</h1>`);
      expect(markup).not.toContain("omen-number");
      expect(markup).not.toContain("Compartilhar");
      expect(markup.match(/role="status"/g)).toHaveLength(2);
      expect(render(path)).not.toContain("interlude");
    }
  });

  it("entrega à cena uma cor própria para cada música", async () => {
    open("/sinastria/11-13");
    await flush();
    const { hues, field } = session.getState();
    expect(hues).toHaveLength(2);
    expect(new Set(hues).size).toBe(2);
    expect(field).not.toBeNull();
  });

  it("some quando a busca falha", async () => {
    findSongs.mockRejectedValueOnce(new Error("rede"));
    open("/musica/11");
    await flush();
    const markup = render("/musica/11", true);
    expect(markup).toContain("Tentar novamente");
    expect(markup).not.toContain("interlude");
  });
});

describe("trama de filme na tipografia", () => {
  function run(still: boolean) {
    const queue = new Map<number, (now: number) => void>();
    let id = 0;
    const nodes = ["gravura", "numero", "arquetipo", "leitura"].map((name) => ({ dataset: { weave: name }, style: { translate: "", rotate: "" } }));
    const stop = weave({ querySelectorAll: () => nodes } as unknown as ParentNode, {
      still,
      request: (tick) => {
        queue.set(++id, tick);
        return id;
      },
      cancel: (frame) => queue.delete(frame),
    });
    const play = (seconds: number) => {
      const seen: string[] = [];
      for (let i = 0; i < seconds * 60; i++) {
        const jobs = [...queue.values()];
        queue.clear();
        for (const job of jobs) job(1000 + (i * 1000) / 60);
        seen.push(nodes.map(({ style }) => `${style.translate} ${style.rotate}`).join("|"));
      }
      return seen;
    };
    return { nodes, queue, stop, play };
  }

  it("marca número, arquétipo e leitura na tela, sem tocar nos avisos falados", async () => {
    open("/musica/11");
    await flush();
    const markup = render("/musica/11");
    for (const name of ["gravura", "numero", "arquetipo", "leitura"]) expect(markup.split(`data-weave="${name}"`)).toHaveLength(2);
    expect(markup).not.toMatch(/role="status"[^>]*data-weave/);
  });

  it("anda em degraus de 8 a 10 por segundo e só troca translate e rotate", () => {
    const { nodes, play } = run(false);
    const seen = play(4);
    const steps = seen.filter((pose, i) => i && pose !== seen[i - 1]).length / 4;
    expect(steps).toBeGreaterThanOrEqual(8);
    expect(steps).toBeLessThanOrEqual(10);
    for (const { style } of nodes) expect(Object.keys(style)).toEqual(["translate", "rotate"]);
    expect(new Set(nodes.map(({ style }) => style.translate)).size).toBe(4);
  });

  it("fica entre 0,4 e 1,1 px e no máximo 0,15 grau, sem saltos bruscos", () => {
    for (const name of ["numero", "arquetipo", "leitura"]) {
      for (let i = 0; i < 300; i++) {
        const { x, y, turn } = weaveAt(name, i);
        const next = weaveAt(name, i + 1);
        expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(0.4 - 1e-9);
        expect(Math.hypot(x, y)).toBeLessThanOrEqual(1.1 + 1e-9);
        expect(Math.abs(turn)).toBeLessThanOrEqual(0.15);
        expect(Math.hypot(next.x - x, next.y - y)).toBeLessThan(1.9);
      }
    }
  });

  it("não se move com movimento reduzido e devolve tudo ao parar", () => {
    const still = run(true);
    expect(still.stop).toBeUndefined();
    expect(still.queue.size).toBe(0);
    const { nodes, queue, stop, play } = run(false);
    play(0.5);
    stop!();
    expect(queue.size).toBe(0);
    for (const { style } of nodes) expect(style).toEqual({ translate: "", rotate: "" });
  });
});

describe("tela da sinastria", () => {
  it("revela o encontro com gravura e duas faixas, sem rótulos", async () => {
    open("/sinastria/13-11");
    await flush();
    expect(session.getState().aura!.kind).toBe("synastry");
    const markup = render("/sinastria/13-11");
    expect(markup).not.toMatch(LABELS);
    expect(markup).toContain('data-figure="vesica"');
    expect(markup).toContain('aria-label="Músicas do encontro"');
    expect(markup.match(/class="track-step"/g)).toHaveLength(2);
    expect(markup.match(/class="track-title"/g)).toHaveLength(1);
    expect(markup).toContain("<span>Compartilhar</span>");
    const second = renderToStaticMarkup(<TrackList songs={[SONGS[2], SONGS[0]]} tracks={null} listening={{ state: "playing", url: SONGS[0].previewUrl }} onListen={() => undefined} />);
    expect(second).toContain('aria-pressed="true" aria-label="02, Faixa 11"');
    expect(second).toContain('aria-label="Pausar Faixa 11"');
  });

  it("separa falha de rede, música ausente e endereço inválido", async () => {
    findSongs.mockRejectedValueOnce(new Error("rede"));
    open("/sinastria/11-12");
    await flush();
    expect(render("/sinastria/11-12")).toContain("Tentar novamente");
    session.retry();
    await flush();
    expect(session.getState().status).toBe("ready");
    open("/sinastria/11-99");
    await flush();
    expect(render("/sinastria/11-99")).toContain("Esse encontro não existe");
    findSongs.mockClear();
    for (const path of ["/sinastria/11", "/sinastria/11-11", "/sinastria/11-12-13", "/sinastria/a-b"]) {
      open(path);
      expect(session.getState().status).toBe("invalid");
      expect(render(path)).toContain("duas músicas diferentes");
    }
    expect(findSongs).not.toHaveBeenCalled();
  });
});

describe("prancha editorial", () => {
  const draw = async (path: string) => {
    open(path);
    await flush();
    return plateOf(session.getState().aura!);
  };

  it("escolhe a gravura pela luz da aura, de forma determinística", async () => {
    const night = await draw("/musica/11");
    const sun = await draw("/musica/12");
    const ember = await draw("/musica/13");
    const triad = await draw("/ritual/11-12-13");
    expect([night.figure, sun.figure, ember.figure, triad.figure]).toEqual(["orbit", "sun", "eclipse", "triad"]);
    expect(await draw("/musica/11")).toEqual(night);
    for (const plate of [night, sun, ember, triad]) {
      expect(plate.numeral).toMatch(/^[IVX]+$/);
      expect(Math.abs(plate.tilt)).toBeLessThanOrEqual(18);
    }
  });

  it("grava em traço fino, sem preenchimento e fora da leitura de tela", async () => {
    const plate = await draw("/musica/11");
    const drawings = (["orbit", "eclipse", "sun", "horizon", "vesica", "triad"] as const).map((figure) => renderToStaticMarkup(<Engraving plate={{ ...plate, figure }} playing={false} />));
    expect(new Set(drawings).size).toBe(6);
    for (const markup of drawings) {
      expect(markup).toMatch(/fill="none" stroke="currentColor" stroke-width="0.9"/);
      expect(markup).toContain('aria-hidden="true"');
      expect(markup).not.toMatch(/data-playing|NaN|undefined|<rect|filter/);
    }
    expect(renderToStaticMarkup(<Engraving plate={plate} playing />)).toContain("data-playing");
  });
});

describe("altura da tela", () => {
  const css = readFileSync(new URL("../src/styles/aura.css", import.meta.url), "utf8");
  const rule = (selector: string) => css.slice(css.indexOf(`\n${selector} {`)).split("}")[0];

  it("trava o documento e o palco na altura visível, com reserva para navegadores antigos", () => {
    for (const selector of ["html,\nbody,\n#root", ".sky"]) {
      expect(rule(selector)).toMatch(/height: 100vh;\s*height: 100dvh;/);
      expect(rule(selector)).toContain("overflow: hidden");
    }
    for (const selector of [".page", ".home", ".reading,\n.legal"]) expect(rule(selector)).toMatch(/position: absolute;\s*inset: 0/);
  });

  it("rola só por dentro da lista e do texto legal", () => {
    expect(rule(".home-results")).toMatch(/min-height: 0;\s*overflow-y: auto;\s*overscroll-behavior: contain/);
    expect(rule(".legal > .legal-scroll")).toMatch(/min-height: 0;[^}]*overflow-y: auto;\s*overscroll-behavior: contain/);
    expect(rule(".stage")).toMatch(/min-height: 0;[^}]*overflow: visible clip/);
    const scrolling = [...css.matchAll(/([^{}]+)\{[^{}]*overflow-y: auto/g)].map((match) => match[1].trim());
    expect(scrolling).toEqual([".home-results", ".stage", ".legal > .legal-scroll"]);
    expect(css).toMatch(/@media \(max-height: 500px\) \{\s*\.stage \{[^}]*overflow-x: hidden;\s*overflow-y: auto/);
  });

  it("respira só com som e usa micro-rótulos abertos", () => {
    expect(rule(".engraving-lines")).toMatch(/animation: engraving-breathe 20s steps\(200\) infinite alternate paused/);
    expect(rule(".engraving-lines[data-playing]")).toContain("animation-play-state: running");
    expect(rule(".micro")).toMatch(/font-size: 13px;[^}]*letter-spacing: 0\.24em;\s*text-transform: uppercase;\s*color: var\(--ink-soft\)/);
    expect(css).not.toMatch(/will-change|backdrop-filter/);
  });

  it("deixa o texto de privacidade acessível pelo teclado", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <Legal />
      </MemoryRouter>,
    );
    expect(markup).toMatch(/role="region" aria-label="Privacidade e termos" tabindex="0"/i);
    expect(markup).toContain("Termos");
  });
});

describe("carregamento progressivo", () => {
  it("entrega o campo de cor antes de o som terminar", async () => {
    let finish: (sound: SoundProfile) => void = () => undefined;
    hear.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    open("/musica/12", SONGS);
    await flush();
    const early = session.getState();
    expect(early).toMatchObject({ status: "listening", aura: null });
    expect(early.field!.polarity).toBe("radiant");
    expect(findSongs).not.toHaveBeenCalled();
    finish(SOUND);
    await flush();
    const late = session.getState();
    expect(late.status).toBe("ready");
    expect(late.field!.ink).toBe(early.field!.ink);
    expect(late.field!.layers.map(({ key, x, y }) => [key, x, y])).toEqual(early.field!.layers.map(({ key, x, y }) => [key, x, y]));
  });

  it("fica com o último endereço quando a navegação é rápida", async () => {
    const pending = new Map<string, (sound: SoundProfile) => void>();
    const signals: AbortSignal[] = [];
    hear.mockImplementation((song, signal) => {
      signals.push(signal);
      return new Promise((resolve) => pending.set(song.id, resolve));
    });
    open("/musica/11", SONGS);
    await flush();
    open("/musica/12", SONGS);
    await flush();
    expect(signals[0].aborted).toBe(true);
    pending.get("12")!(SOUND);
    pending.get("11")!(SOUND);
    await flush();
    expect(session.getState()).toMatchObject({ key: "musica/12", status: "ready" });
    expect(session.getState().songs[0].id).toBe("12");
  });

  it("reabre uma aura pronta na hora, mas tenta de novo a que ficou sem som", async () => {
    open("/musica/11", SONGS);
    await flush();
    session.close();
    open("/musica/11");
    expect(session.getState().status).toBe("ready");
    expect(hear).toHaveBeenCalledTimes(1);
    hear.mockResolvedValueOnce(null);
    open("/musica/12", SONGS);
    await flush();
    expect(session.getState().aura!.source).toBe("seed");
    session.close();
    open("/musica/12", SONGS);
    await flush();
    expect(session.getState().aura!.source).toBe("audio");
  });
});

describe("erros em links diretos", () => {
  it("separa falha de conexão de música inexistente e permite tentar de novo", async () => {
    findSongs.mockRejectedValueOnce(new Error("rede"));
    open("/musica/11");
    await flush();
    expect(session.getState().status).toBe("offline");
    const failed = render("/musica/11");
    expect(failed).toContain("A conexão falhou");
    expect(failed).toContain("Tentar novamente");
    expect(failed).toContain('role="alert"');
    session.retry();
    await flush();
    expect(session.getState().status).toBe("ready");
  });

  it("explica quando a música ou o ritual não existem", async () => {
    open("/musica/99");
    await flush();
    expect(session.getState().status).toBe("missing");
    expect(render("/musica/99")).toContain("Essa música não existe");
    expect(render("/musica/99")).toContain("Voltar à busca");
    session.retry();
    expect(session.getState().status).toBe("missing");
    open("/ritual/11-12-99");
    await flush();
    expect(render("/ritual/11-12-99")).toContain("Esse ritual não existe");
  });

  it("recusa endereços inválidos sem consultar o catálogo", () => {
    for (const path of ["/musica/abc", "/musica/0", "/ritual/11-12", "/ritual/11-11-12", "/ritual/a-b-c"]) {
      open(path);
      expect(session.getState().status).toBe("invalid");
      expect(render(path)).toContain("não existe");
    }
    expect(findSongs).not.toHaveBeenCalled();
  });
});

describe("rotas", () => {
  it("lê os endereços da aura", () => {
    expect(readTarget("/musica/11")).toEqual({ key: "musica/11", ids: ["11"] });
    expect(readTarget("/ritual/11-12-13/")).toEqual({ key: "ritual/11-12-13", ids: ["11", "12", "13"] });
    for (const path of ["/", "/privacidade", "/musica/11/extra"]) expect(readTarget(path)).toBeNull();
  });

  it("redireciona os endereços antigos", () => {
    expect(redirectOf("/dna/1440857781")).toBe("/musica/1440857781");
    for (const path of ["/scan", "/ler", "/album/99", "/dna/abc", "/qualquer/coisa"]) expect(redirectOf(path)).toBe("/");
    for (const path of ["/privacy-policy", "/terms-and-conditions"]) expect(redirectOf(path)).toBe("/privacidade");
    for (const path of ["/", "/musica/11", "/sinastria/11-12", "/ritual/11-12-13", "/privacidade"]) expect(redirectOf(path)).toBeNull();
  });
});

describe("cópia do link", () => {
  it("monta o endereço da música e do ritual", () => {
    expect(auraPath(["11"])).toBe("/musica/11");
    expect(auraPath(["11", "12"])).toBe("/sinastria/11-12");
    expect(auraLink(["11", "12", "13"], "https://aaauraaa.vercel.app")).toBe("https://aaauraaa.vercel.app/ritual/11-12-13");
  });

  it("usa a área de transferência e recorre à seleção quando ela é negada", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyText("https://a")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://a");

    writeText.mockRejectedValue(new Error("negado"));
    const field = { style: {}, setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn(), value: "" };
    const execCommand = vi.fn(() => true);
    vi.stubGlobal("document", { createElement: () => field, body: { append: vi.fn() }, activeElement: null, execCommand });
    await expect(copyText("https://b")).resolves.toBe(true);
    expect(field.value).toBe("https://b");
    expect(field.remove).toHaveBeenCalled();
    execCommand.mockReturnValue(false);
    await expect(copyText("https://c")).resolves.toBe(false);
  });
});
