import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PreviewPlayer, type PreviewState } from "../src/services/preview";

class FakeAudio extends EventTarget {
  src = "";
  crossOrigin: string | null = null;
  preload = "";
  muted = false;
  paused = true;
  volume = 1;
  currentTime = 0;
  duration = 30;
  played: string[] = [];
  outcome: (src: string) => Promise<void> = () => Promise.resolve();

  play(): Promise<void> {
    this.paused = false;
    this.played.push(this.src);
    return this.outcome(this.src);
  }

  pause(): void {
    this.paused = true;
  }

  load(): void {
    this.paused = true;
  }

  removeAttribute(): void {
    this.src = "";
  }

  emit(type: string): void {
    this.dispatchEvent(new Event(type));
  }
}

class FakeParam {
  value = 1;
  ramps: { value: number; at: number }[] = [];

  cancelScheduledValues(): void {
    return;
  }

  setValueAtTime(value: number): void {
    this.value = value;
  }

  linearRampToValueAtTime(value: number, at: number): void {
    this.ramps.push({ value, at });
    this.value = value;
  }
}

class FakeContext {
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = {};
  gain = { gain: new FakeParam(), connect: vi.fn(), disconnect: vi.fn() };
  source = { connect: vi.fn(), disconnect: vi.fn() };
  canResume = true;
  createMediaElementSource = vi.fn(() => this.source);
  createGain = vi.fn(() => this.gain);
  resume = vi.fn(async () => {
    if (this.canResume) this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
}

function setup(options: { context?: FakeContext | null } = {}) {
  const context = options.context === undefined ? new FakeContext() : options.context;
  const audios: FakeAudio[] = [];
  const player = new PreviewPlayer({
    createAudio: () => {
      const audio = new FakeAudio();
      audios.push(audio);
      return audio as unknown as HTMLAudioElement;
    },
    createContext: () => context as unknown as AudioContext | null,
  });
  const states: PreviewState[] = [];
  player.subscribe((state) => states.push(state));
  return { player, audios, context: context as FakeContext, states };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("desbloqueio", () => {
  it("retoma o contexto e aquece o mesmo elemento usado depois", async () => {
    const { player, audios, context } = setup();
    player.unlock();
    expect(context.resume).toHaveBeenCalled();
    expect(audios).toHaveLength(1);
    expect(audios[0].played[0]).toMatch(/^data:audio/);
    await settle();
    expect(audios[0].paused).toBe(true);
    player.play("a.m4a");
    await settle();
    expect(audios).toHaveLength(1);
    expect(audios[0].played[1]).toBe("a.m4a");
    expect(player.state).toBe("playing");
  });

  it("não interrompe a faixa que começou durante o aquecimento", async () => {
    const { player, audios } = setup();
    player.unlock();
    player.play("a.m4a");
    await settle();
    expect(audios[0].paused).toBe(false);
    expect(player.state).toBe("playing");
    player.unlock();
    expect(audios[0].src).toBe("a.m4a");
  });

  it("avisa quando o navegador bloqueia o som", async () => {
    const context = new FakeContext();
    context.canResume = false;
    const { player, audios, states } = setup({ context });
    player.play("a.m4a");
    await vi.advanceTimersByTimeAsync(700);
    expect(states).toEqual(["loading", "blocked"]);
    expect(audios[0].paused).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("trata a recusa de reprodução como bloqueio", async () => {
    const { player, audios } = setup();
    player.unlock();
    await settle();
    audios[0].outcome = () => Promise.reject(new DOMException("não", "NotAllowedError"));
    player.play("a.m4a");
    await settle();
    expect(player.state).toBe("blocked");
    expect(player.getTime()).toBeNull();
  });
});

describe("volume", () => {
  it("usa o ganho do contexto, sem depender do volume do elemento", async () => {
    const { player, audios, context } = setup();
    player.play("a.m4a");
    await settle();
    expect(audios[0].crossOrigin).toBe("anonymous");
    expect(context.gain.gain.ramps).toEqual([{ value: 0.85, at: 2.4 }]);
    context.currentTime = 10;
    player.stop(0.8);
    expect(context.gain.gain.ramps[1]).toEqual({ value: 0, at: 10.8 });
    expect(audios[0].volume).toBe(1);
    expect(audios[0].paused).toBe(false);
    await vi.advanceTimersByTimeAsync(800);
    expect(audios[0].paused).toBe(true);
  });

  it("faz a transição pelo volume quando não há contexto", async () => {
    const { player, audios } = setup({ context: null });
    player.play("a.m4a");
    await settle();
    expect(audios[0].volume).toBe(0);
    await vi.advanceTimersByTimeAsync(1200);
    expect(audios[0].volume).toBeGreaterThan(0.3);
    expect(audios[0].volume).toBeLessThan(0.6);
    await vi.advanceTimersByTimeAsync(1300);
    expect(audios[0].volume).toBeCloseTo(0.85, 5);
    player.stop(0.4);
    await vi.advanceTimersByTimeAsync(500);
    expect(audios[0].volume).toBeCloseTo(0, 5);
    expect(audios[0].paused).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("recorre ao elemento simples quando a origem bloqueia a conexão", async () => {
    const { player, audios } = setup();
    player.unlock();
    await settle();
    audios[0].outcome = () => Promise.reject(new DOMException("cors", "NotSupportedError"));
    player.play("a.m4a");
    await settle();
    expect(audios).toHaveLength(2);
    expect(audios[1].crossOrigin).toBeNull();
    expect(audios[1].played).toEqual(["a.m4a"]);
    expect(player.state).toBe("playing");
  });

  it("recorre ao elemento simples quando o grafo não pode ser criado", async () => {
    const context = new FakeContext();
    context.createMediaElementSource.mockImplementation(() => {
      throw new Error("indisponível");
    });
    const { player, audios } = setup({ context });
    player.play("a.m4a");
    await settle();
    expect(player.state).toBe("playing");
    expect(audios[audios.length - 1].crossOrigin).toBeNull();
  });

  it("baixa o som antes do fim da prévia uma única vez", async () => {
    const { player, audios, context } = setup();
    player.play("a.m4a");
    await settle();
    audios[0].currentTime = 28;
    audios[0].emit("timeupdate");
    audios[0].emit("timeupdate");
    expect(context.gain.gain.ramps.filter((ramp) => ramp.value === 0)).toHaveLength(1);
    audios[0].emit("ended");
    expect(player.state).toBe("idle");
  });
});

describe("troca e limpeza", () => {
  it("fica só com a última faixa ao trocar depressa", async () => {
    const { player, audios, states } = setup();
    const pending: (() => void)[] = [];
    player.unlock();
    await settle();
    audios[0].outcome = () => new Promise((resolve) => pending.push(resolve));
    player.play("a.m4a");
    player.play("b.m4a");
    player.play("c.m4a");
    pending.forEach((resolve) => resolve());
    await settle();
    expect(audios[0].src).toBe("c.m4a");
    expect(states.filter((state) => state === "playing")).toHaveLength(1);
    expect(audios[0].paused).toBe(false);
  });

  it("não deixa a pausa de uma saída antiga calar a faixa nova", async () => {
    const { player, audios } = setup();
    player.play("a.m4a");
    await settle();
    player.stop(0.9);
    player.play("b.m4a");
    await vi.advanceTimersByTimeAsync(2000);
    expect(audios[0].paused).toBe(false);
    expect(player.state).toBe("playing");
  });

  it("informa o tempo só enquanto toca", async () => {
    const { player, audios } = setup();
    expect(player.getTime()).toBeNull();
    player.play("a.m4a");
    await settle();
    audios[0].currentTime = 4.2;
    expect(player.getTime()).toBe(4.2);
    player.stop(0);
    expect(player.getTime()).toBeNull();
    player.play(null);
    expect(player.state).toBe("idle");
  });

  it("pausa e retoma do mesmo ponto", async () => {
    const { player, audios, states } = setup();
    player.toggle("a.m4a");
    await settle();
    expect(player.url).toBe("a.m4a");
    audios[0].currentTime = 12;
    player.toggle("a.m4a");
    expect(player.state).toBe("paused");
    expect(player.getTime()).toBeNull();
    await vi.advanceTimersByTimeAsync(400);
    expect(audios[0].paused).toBe(true);
    player.toggle("a.m4a");
    await settle();
    expect(player.getTime()).toBe(12);
    expect(audios[0].played).toEqual(["a.m4a", "a.m4a"]);
    expect(states).toEqual(["loading", "playing", "paused", "playing"]);
  });

  it("retoma mesmo quando o toque vem antes do fim da pausa", async () => {
    const { player, audios } = setup();
    player.play("a.m4a");
    await settle();
    player.pause();
    await vi.advanceTimersByTimeAsync(100);
    await player.resume();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(player.state).toBe("playing");
    expect(audios[0].paused).toBe(false);
  });

  it("alterna entre as faixas de um ritual", async () => {
    const { player, audios } = setup();
    player.toggle("a.m4a");
    await settle();
    player.toggle("b.m4a");
    await settle();
    expect(player.url).toBe("b.m4a");
    expect(player.state).toBe("playing");
    expect(audios[0].src).toBe("b.m4a");
  });

  it("fica pronta para um novo toque quando a retomada é bloqueada", async () => {
    const { player, audios } = setup();
    player.play("a.m4a");
    await settle();
    player.pause();
    await vi.advanceTimersByTimeAsync(400);
    audios[0].outcome = () => Promise.reject(new DOMException("não", "NotAllowedError"));
    await player.resume();
    expect(player.state).toBe("blocked");
    audios[0].outcome = () => Promise.resolve();
    player.toggle("a.m4a");
    await settle();
    expect(player.state).toBe("playing");
  });

  it("pede a sessão de reprodução quando o navegador oferece", async () => {
    const session = { type: "auto" };
    vi.stubGlobal("navigator", { audioSession: session });
    vi.stubGlobal("window", {});
    vi.stubGlobal("Audio", FakeAudio);
    const player = new PreviewPlayer();
    player.play("a.m4a");
    await settle();
    expect(session.type).toBe("playback");
    vi.stubGlobal("navigator", {});
    expect(() => new PreviewPlayer().play("a.m4a")).not.toThrow();
    vi.unstubAllGlobals();
  });

  it("notifica apenas mudanças de estado", async () => {
    const { player, audios, states } = setup();
    player.play("a.m4a");
    await settle();
    for (let i = 0; i < 20; i++) audios[0].emit("timeupdate");
    expect(states).toEqual(["loading", "playing"]);
  });

  it("libera temporizadores, ouvintes, nós e contexto", async () => {
    const { player, audios, context } = setup();
    const removed = vi.spyOn(FakeAudio.prototype, "removeEventListener");
    player.play("a.m4a");
    await settle();
    player.stop(2);
    player.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(context.close).toHaveBeenCalled();
    expect(context.source.disconnect).toHaveBeenCalled();
    expect(context.gain.disconnect).toHaveBeenCalled();
    expect(removed).toHaveBeenCalledTimes(2);
    expect(audios[0].src).toBe("");
    removed.mockRestore();
  });
});
