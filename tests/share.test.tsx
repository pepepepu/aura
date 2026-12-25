import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTrackAura } from "../src/core/aura";
import { paletteFromPixels } from "../src/core/palette";
import { CARD, VIDEO_SECONDS, type CardFace, type VideoMode } from "../src/core/cardLayout";
import { STILL_PROGRESS, type CardRenderer } from "../src/core/cardRender";
import { createCardStage, TURN_SECONDS } from "../src/services/card";
import { createShareFlow, deliverFile, fileNameOf, videoFormat, type Delivery, type ShareState } from "../src/services/share";
import { ShareActions, ShareSheet } from "../src/ui/ShareSheet";

const PNG = () => new Blob(["png"], { type: "image/png" });
const MP4 = () => new Blob(["mp4"], { type: "video/mp4" });

const renderImage = vi.fn<(face: CardFace) => Promise<Blob>>();
const recordVideo = vi.fn<(options: { mode: VideoMode; signal: AbortSignal; onProgress: (progress: number) => void }) => Promise<Blob>>();
const deliver = vi.fn<(file: File, url: string) => Promise<Delivery>>();
const alive = new Set<string>();
let count = 0;

const makeFlow = (video: Parameters<typeof createShareFlow>[0]["video"] = { type: "video/mp4", extension: "mp4" }) =>
  createShareFlow({
    name: "aura-333-romã",
    video,
    renderImage,
    recordVideo,
    deliver,
    createUrl: () => {
      const url = `blob:${++count}`;
      alive.add(url);
      return url;
    },
    revokeUrl: (url) => alive.delete(url),
  });

beforeEach(() => {
  count = 0;
  alive.clear();
  renderImage.mockReset().mockImplementation(async () => PNG());
  recordVideo.mockReset().mockImplementation(async ({ onProgress }) => {
    onProgress(0.5);
    return MP4();
  });
  deliver.mockReset().mockResolvedValue("saved");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("exportação da imagem", () => {
  it("gera uma vez só com toques repetidos e avisa quando termina", async () => {
    const flow = makeFlow();
    const jobs = [flow.act(), flow.act(), flow.act()];
    expect(flow.getState().phase).toBe("rendering");
    await Promise.all(jobs);
    expect(renderImage).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toMatchObject({ name: "aura-333-romã-frente.png", type: "image/png" });
    expect(flow.getState()).toMatchObject({ phase: "rest", message: "Baixado", failed: false });
    await flow.act();
    expect(renderImage).toHaveBeenCalledTimes(1);
  });

  it("exporta a face que está à vista e descarta a anterior", async () => {
    const flow = makeFlow();
    await flow.act();
    flow.setFace("back");
    expect(alive.size).toBe(0);
    expect(flow.getState()).toMatchObject({ face: "back", message: null });
    await flow.act();
    expect(renderImage.mock.calls.map(([face]) => face)).toEqual(["front", "back"]);
    expect(deliver.mock.calls[1][0]).toMatchObject({ name: "aura-333-romã-verso.png" });
    expect(alive.size).toBe(1);
  });

  it("não vira o cartão no meio de uma exportação nem no modo vídeo", async () => {
    const flow = makeFlow();
    const job = flow.act();
    flow.setFace("back");
    expect(flow.getState().face).toBe("front");
    await job;
    flow.setMode("video");
    flow.setFace("back");
    expect(flow.getState().face).toBe("front");
  });

  it("mantém o arquivo vivo até trocar de modo ou fechar, sem prazo curto", async () => {
    vi.useFakeTimers();
    const flow = makeFlow();
    await flow.act();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(alive.size).toBe(1);
    flow.setMode("video");
    expect(alive.size).toBe(0);
    await flow.act();
    expect(alive.size).toBe(1);
    flow.dispose();
    expect(alive.size).toBe(0);
  });

  it("explica a falha e permite tentar de novo", async () => {
    renderImage.mockRejectedValueOnce(new Error("memória"));
    const flow = makeFlow();
    await flow.act();
    expect(flow.getState()).toMatchObject({ phase: "rest", failed: true });
    expect(flow.getState().message).toContain("Tente de novo");
    await flow.act();
    expect(flow.getState()).toMatchObject({ failed: false, message: "Baixado" });
  });

  it("ignora o resultado se a tela fechar no meio", async () => {
    let finish: (blob: Blob) => void = () => undefined;
    renderImage.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const flow = makeFlow();
    const job = flow.act();
    flow.dispose();
    finish(PNG());
    await job;
    expect(deliver).not.toHaveBeenCalled();
    expect(alive.size).toBe(0);
  });
});

describe("exportação do vídeo", () => {
  it("separa gerar de compartilhar para usar um toque novo", async () => {
    const flow = makeFlow();
    flow.setMode("video");
    const seen: number[] = [];
    flow.subscribe(() => seen.push(flow.getState().progress));
    await Promise.all([flow.act(), flow.act()]);
    expect(recordVideo).toHaveBeenCalledTimes(1);
    expect(seen).toContain(0.5);
    expect(deliver).not.toHaveBeenCalled();
    expect(flow.getState()).toMatchObject({ phase: "rest", videoUrl: "blob:1", message: "Vídeo pronto" });
    deliver.mockResolvedValueOnce("shared");
    await flow.act();
    expect(recordVideo).toHaveBeenCalledTimes(1);
    expect(deliver.mock.calls[0][0]).toMatchObject({ name: "aura-333-romã-frente.mp4", type: "video/mp4" });
    expect(flow.getState().message).toBe("Pronto");
  });

  it("cancela a gravação e volta ao início", async () => {
    let aborted = false;
    recordVideo.mockImplementation(({ signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => ((aborted = true), reject(new DOMException("x", "AbortError"))))));
    const flow = makeFlow();
    flow.setMode("video");
    const job = flow.act();
    flow.setMode("image");
    expect(flow.getState()).toMatchObject({ mode: "video", face: "front", phase: "recording" });
    flow.cancel();
    await job;
    expect(aborted).toBe(true);
    expect(flow.getState()).toMatchObject({ mode: "video", phase: "rest", failed: false, message: null, videoUrl: null });
    expect(alive.size).toBe(0);
  });

  it("grava a versão escolhida e descarta o vídeo pronto ao trocar", async () => {
    const flow = makeFlow();
    flow.setVideoMode("flip");
    expect(flow.getState().videoMode).toBe("front");
    flow.setMode("video");
    await flow.act();
    expect(alive.size).toBe(1);
    flow.setVideoMode("front");
    expect(alive.size).toBe(1);
    flow.setVideoMode("flip");
    expect(alive.size).toBe(0);
    expect(flow.getState()).toMatchObject({ videoMode: "flip", phase: "rest", videoUrl: null, message: null, progress: 0 });
    await flow.act();
    expect(recordVideo.mock.calls.map(([{ mode }]) => mode)).toEqual(["front", "flip"]);
    expect(deliver).not.toHaveBeenCalled();
    await flow.act();
    expect(deliver.mock.calls[0][0]).toMatchObject({ name: "aura-333-romã-com-verso.mp4" });
    flow.dispose();
    expect(alive.size).toBe(0);
  });

  it("cancela a gravação em andamento ao trocar de versão, sem deixar rastro", async () => {
    let aborted = 0;
    recordVideo.mockImplementationOnce(({ signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => (aborted++, reject(new DOMException("x", "AbortError"))))));
    const flow = makeFlow();
    flow.setMode("video");
    const job = flow.act();
    flow.setVideoMode("flip");
    await job;
    expect(aborted).toBe(1);
    expect(flow.getState()).toMatchObject({ videoMode: "flip", phase: "rest", videoUrl: null, failed: false, message: null });
    await flow.act();
    expect(flow.getState()).toMatchObject({ videoUrl: "blob:1", message: "Vídeo pronto" });
  });

  it("não deixa o segundo clique de um clique duplo cancelar a gravação", async () => {
    vi.useFakeTimers();
    let finish: (blob: Blob) => void = () => undefined;
    recordVideo.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const flow = makeFlow();
    flow.setMode("video");
    const job = flow.act();
    flow.interrupt();
    expect(flow.getState().phase).toBe("recording");
    vi.advanceTimersByTime(600);
    flow.interrupt();
    expect(flow.getState().phase).toBe("rest");
    finish(new Blob(["x"]));
    await job;
    expect(alive.size).toBe(0);
  });

  it("não troca de versão enquanto o arquivo está sendo entregue", async () => {
    let finish: (result: "shared") => void = () => undefined;
    const flow = makeFlow();
    flow.setMode("video");
    await flow.act();
    deliver.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const job = flow.act();
    flow.setVideoMode("flip");
    expect(flow.getState()).toMatchObject({ videoMode: "front", phase: "delivering" });
    expect(alive.size).toBe(1);
    finish("shared");
    await job;
  });

  it("não grava nem entrega imagem no lugar quando falta suporte", async () => {
    expect(videoFormat()).toBeNull();
    const flow = makeFlow(null);
    flow.setMode("video");
    await flow.act();
    expect(recordVideo).not.toHaveBeenCalled();
    expect(renderImage).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
    const markup = renderToStaticMarkup(<ShareActions state={flow.getState()} flow={flow} ready shares={false} />);
    expect(markup).toContain("Este navegador não grava vídeo");
    expect(markup).not.toContain("Gerar vídeo");
  });

  it("prefere MP4 e aceita WebM", () => {
    vi.stubGlobal("HTMLCanvasElement", class {
      captureStream() {}
    });
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
    expect(videoFormat()?.extension).toBe("mp4");
    vi.stubGlobal("MediaRecorder", { isTypeSupported: (type: string) => type.startsWith("video/webm") });
    expect(videoFormat()).toEqual({ type: "video/webm;codecs=vp9", extension: "webm" });
  });
});

describe("entrega do arquivo", () => {
  const file = new File(["x"], "aura.png", { type: "image/png" });
  const setup = (coarse: boolean, share: () => Promise<void>) => {
    const link = { click: vi.fn(), remove: vi.fn(), href: "", download: "" };
    vi.stubGlobal("navigator", { canShare: () => true, share: vi.fn(share) });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: coarse }) });
    vi.stubGlobal("document", { createElement: () => link, body: { append: vi.fn() } });
    return link;
  };
  const failing = (name: string) => () => Promise.reject(new DOMException("x", name));

  it("usa o compartilhamento do aparelho no toque e baixa no computador", async () => {
    let link = setup(true, async () => undefined);
    await expect(deliverFile(file, "blob:1")).resolves.toBe("shared");
    expect(link.click).not.toHaveBeenCalled();
    link = setup(false, async () => undefined);
    await expect(deliverFile(file, "blob:1")).resolves.toBe("saved");
    expect(link).toMatchObject({ href: "blob:1", download: "aura.png" });
  });

  it("respeita a desistência, pede outro toque quando o gesto expira e baixa se o resto falhar", async () => {
    setup(true, failing("AbortError"));
    await expect(deliverFile(file, "blob:1")).resolves.toBe("cancelled");
    setup(true, failing("NotAllowedError"));
    await expect(deliverFile(file, "blob:1")).resolves.toBe("blocked");
    const link = setup(true, failing("DataError"));
    await expect(deliverFile(file, "blob:1")).resolves.toBe("saved");
    expect(link.click).toHaveBeenCalledTimes(1);
  });

  it("dá nomes simples aos arquivos", () => {
    expect(fileNameOf("333", "Cântaro de Água Funda")).toBe("aura-333-cantaro-de-agua-funda");
    expect(fileNameOf("111", "Vaga-lume à Queima-Roupa")).toBe("aura-111-vaga-lume-a-queima-roupa");
  });
});

describe("janela de compartilhamento", () => {
  const aura = buildTrackAura({ song: { id: "1", title: "Oceano", artist: "Djavan" }, duration: 200, sound: null, palette: paletteFromPixels([]) });
  const state: ShareState = { mode: "video", face: "front", videoMode: "flip", phase: "recording", progress: 0.42, videoUrl: null, message: null, failed: false };

  it("se anuncia como diálogo, com saída e formatos nomeados", () => {
    const markup = renderToStaticMarkup(<ShareSheet aura={aura} songs={[]} onClose={() => undefined} />);
    expect(markup).toMatch(/role="dialog" aria-modal="true" aria-label="Compartilhar aura"/);
    expect(markup.indexOf("← Fechar")).toBeLessThan(markup.indexOf("Imagem"));
    expect(markup).toContain('role="group" aria-label="Formato"');
    expect(markup).toMatch(/disabled=""><span>Salvar frente/);
  });

  it("oferece as duas faces e diz qual será salva", () => {
    const rest: ShareState = { ...state, mode: "image", phase: "rest", progress: 0 };
    const front = renderToStaticMarkup(<ShareActions state={rest} flow={makeFlow()} ready shares />);
    expect(front).toContain('role="group" aria-label="Lado do cartão"');
    expect(front).toMatch(/aria-pressed="true"><span>Frente/);
    expect(front).toContain("Salvar frente");
    const back = renderToStaticMarkup(<ShareActions state={{ ...rest, face: "back" }} flow={makeFlow()} ready shares={false} />);
    expect(back).toMatch(/aria-pressed="true"><span>Verso/);
    expect(back).toContain("Salvar verso");
    const sheet = renderToStaticMarkup(<ShareSheet aura={aura} songs={[]} onClose={() => undefined} />);
    expect(sheet).toMatch(/<button[^>]*class="share-turn"[^>]*aria-label="Virar para o verso"/);
    expect(sheet).toContain(`aria-label="Frente do cartão ${aura.symbols.number}, ${aura.symbols.archetype}"`);
  });

  it("oferece as duas versões do vídeo em botões reais e mostra a duração de cada uma", () => {
    const rest: ShareState = { ...state, phase: "rest", progress: 0, videoMode: "front" };
    const front = renderToStaticMarkup(<ShareActions state={rest} flow={makeFlow()} ready shares />);
    expect(front).toContain('role="group" aria-label="Versão do vídeo"');
    expect(front).toMatch(/<button type="button" class="share-mode" aria-pressed="true"><span>Só frente/);
    expect(front).toMatch(/<button type="button" class="share-mode" aria-pressed="false"><span>Com verso/);
    expect(front).toContain("MP4 · 6 s · sem som");
    const flip = renderToStaticMarkup(<ShareActions state={{ ...rest, videoMode: "flip" }} flow={makeFlow()} ready shares />);
    expect(flip).toMatch(/aria-pressed="true"><span>Com verso/);
    expect(flip).toContain("MP4 · 9,4 s · sem som");
    const image = renderToStaticMarkup(<ShareActions state={{ ...rest, mode: "image" }} flow={makeFlow()} ready shares />);
    expect(image).not.toContain("Só frente");
  });

  it("mostra o progresso, permite cancelar e trava a troca de formato", () => {
    const markup = renderToStaticMarkup(<ShareActions state={state} flow={makeFlow()} ready shares />);
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-valuenow="42"');
    expect(markup).toContain("Cancelar");
    expect(markup.match(/disabled=""/g)).toHaveLength(2);
    expect(markup).not.toContain("Lado do cartão");
    expect(markup).not.toMatch(/disabled=""><span>(Só frente|Com verso)/);
    const done = renderToStaticMarkup(<ShareActions state={{ ...state, phase: "rest", videoUrl: "blob:1" }} flow={makeFlow()} ready shares />);
    expect(done).toContain("Salvar / Compartilhar");
    expect(done).toContain("MP4 · 9,4 s · sem som");
  });
});

describe("prévia e arquivo do cartão", () => {
  function stageOf() {
    let clock = 0;
    let queue: ((now: number) => void)[] = [];
    vi.stubGlobal("performance", { now: () => clock });
    vi.stubGlobal("requestAnimationFrame", (job: (now: number) => void) => queue.push(job));
    vi.stubGlobal("cancelAnimationFrame", () => {
      queue = [];
    });
    const renderer = { drawFace: vi.fn(), drawScene: vi.fn(), drawTurn: vi.fn(), dispose: vi.fn() } satisfies CardRenderer;
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const run = (seconds: number) => {
      const end = clock + seconds * 1000;
      while (clock < end && queue.length) {
        clock += 1000 / 60;
        const jobs = queue;
        queue = [];
        for (const job of jobs) job(clock);
      }
    };
    return { stage: createCardStage(canvas, renderer), renderer, canvas, run, waiting: () => queue.length };
  }

  it("vira a carta sobre a aura do app e pousa na outra face, sem voltar o relógio", () => {
    const { stage, renderer, run } = stageOf();
    stage.show("front", false);
    run(0.5);
    const before = renderer.drawFace.mock.calls.at(-1)!;
    expect(before[1]).toBe("front");
    renderer.drawFace.mockClear();
    stage.turn("back");
    run(TURN_SECONDS + 0.3);
    const turns = renderer.drawTurn.mock.calls;
    expect(turns.length).toBeGreaterThan(30);
    expect(turns.every(([, to]) => to === "back")).toBe(true);
    turns.slice(1).forEach(([, , amount], i) => expect(amount).toBeGreaterThan(turns[i][2]));
    expect(turns.at(-1)![2]).toBeLessThan(1);
    const landed = renderer.drawFace.mock.calls;
    expect(landed.length).toBeGreaterThan(0);
    expect(landed.every(([, face]) => face === "back")).toBe(true);
    expect([before, ...landed].every(([, , , options]) => options.framed === false)).toBe(true);
    expect(turns.every(([, , , , options]) => options.framed === false)).toBe(true);
    const clock = [before[2], ...turns.map(([, , , progress]) => progress), ...landed.map(([, , progress]) => progress)];
    clock.slice(1).forEach((progress, i) => expect(progress).toBeGreaterThanOrEqual(clock[i]));
    stage.dispose();
  });

  it("fica parada, sem giro, quando a pessoa prefere menos movimento", () => {
    const { stage, renderer, run, waiting } = stageOf();
    stage.show("front", true);
    stage.show("back", true);
    stage.rehearse("front", true);
    stage.rehearse("flip", true);
    run(1);
    expect(waiting()).toBe(0);
    expect(renderer.drawFace.mock.calls.map(([, ...rest]) => rest)).toEqual([["front", null, { framed: false }], ["back", null, { framed: false }]]);
    expect(renderer.drawScene.mock.calls.map(([, progress, options]) => [progress, options])).toEqual([[STILL_PROGRESS, { mode: "front", framed: false }], [STILL_PROGRESS, { mode: "flip", framed: false }]]);
    expect(renderer.drawTurn).not.toHaveBeenCalled();
  });

  it("interrompe a virada ao trocar de modo e zera o quadro ao sair", () => {
    const { stage, renderer, canvas, run, waiting } = stageOf();
    stage.turn("back");
    run(0.3);
    const turned = renderer.drawTurn.mock.calls.length;
    stage.rehearse("flip", false);
    run(VIDEO_SECONDS.flip / 4);
    expect(renderer.drawTurn).toHaveBeenCalledTimes(turned);
    expect(renderer.drawFace).not.toHaveBeenCalled();
    expect(renderer.drawScene.mock.calls.every(([, , options]) => options.framed === false)).toBe(true);
    expect(canvas.width / canvas.height).toBeCloseTo(CARD.width / CARD.height, 6);
    stage.dispose();
    expect(waiting()).toBe(0);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it.each(["front", "back"] as const)("gera o PNG com o fundo externo e zera o quadro: %s", async (face) => {
    const { stage, renderer } = stageOf();
    const file = { width: 0, height: 0, toBlob: (done: (blob: Blob) => void) => done(PNG()) };
    vi.stubGlobal("document", { createElement: () => file });
    let size: number[] = [];
    renderer.drawFace.mockImplementation((canvas: HTMLCanvasElement) => {
      size = [canvas.width, canvas.height];
    });
    expect(await stage.toPng(face)).toBeInstanceOf(Blob);
    expect(renderer.drawFace.mock.calls).toEqual([[file, face, null, { framed: true }]]);
    expect(size).toEqual([CARD.width, CARD.height]);
    expect([file.width, file.height]).toEqual([0, 0]);
  });

  it.each(["front", "flip"] as const)("grava o vídeo inteiro com o fundo externo: %s", async (mode) => {
    const { stage, renderer, canvas, run } = stageOf();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("document", { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    class Recorder {
      static isTypeSupported = () => true;
      state = "inactive";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: MP4() });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", Recorder);
    vi.stubGlobal("HTMLCanvasElement", class {
      captureStream() {}
    });
    Object.assign(canvas, { captureStream: () => ({ getTracks: () => [] }) });
    stage.rehearse(mode, true);
    renderer.drawScene.mockClear();
    const job = stage.record({ mode, signal: new AbortController().signal, onProgress: vi.fn() });
    run(VIDEO_SECONDS[mode] + 0.1);
    vi.runAllTimers();
    expect(await job).toBeInstanceOf(Blob);
    expect([canvas.width, canvas.height]).toEqual([CARD.width, CARD.height]);
    expect(renderer.drawScene.mock.calls.length).toBeGreaterThan(100);
    expect(renderer.drawScene.mock.calls.every(([, , options]) => options.mode === mode && options.framed === true)).toBe(true);
    stage.rehearse(mode, true);
    expect(renderer.drawScene.mock.calls.at(-1)![2]).toEqual({ mode, framed: false });
  });
});
