export type PreviewState = "idle" | "loading" | "playing" | "paused" | "blocked";

export interface PreviewEnvironment {
  createAudio(): HTMLAudioElement;
  createContext(): AudioContext | null;
  claimPlayback?(): void;
}

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

interface Channel {
  audio: HTMLAudioElement;
  gain: GainNode | null;
  source: MediaElementAudioSourceNode | null;
}

const LEVEL = 0.85;
const FADE_IN_SECONDS = 2.4;
const FADE_OUT_SECONDS = 2.2;
const PAUSE_SECONDS = 0.3;
const RESUME_SECONDS = 0.7;
const RESUME_LIMIT_MS = 600;
const VOLUME_STEP_MS = 40;
const SILENCE = "data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YRAAAAAAAAAAAAAAAAAAAAAAAAAA";

const browserEnvironment: PreviewEnvironment = {
  createAudio: () => new Audio(),
  createContext: () => {
    const scope = window as typeof window & { webkitAudioContext?: typeof AudioContext };
    const Context = scope.AudioContext ?? scope.webkitAudioContext;
    return Context ? new Context() : null;
  },
  claimPlayback: () => {
    const session = (navigator as AudioSessionNavigator).audioSession;
    if (!session) return;
    try {
      session.type = "playback";
    } catch {
      return;
    }
  },
};

export class PreviewPlayer {
  private context: AudioContext | null = null;
  private channel: Channel | null = null;
  private plain: Channel | null = null;
  private active: Channel | null = null;
  private address: string | null = null;
  private turn = 0;
  private primed = false;
  private graphFailed = false;
  private closing = false;
  private status: PreviewState = "idle";
  private volumeTimer: ReturnType<typeof setInterval> | null = null;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;
  private releases: (() => void)[] = [];
  private readonly listeners = new Set<(state: PreviewState) => void>();
  private readonly environment: PreviewEnvironment;

  constructor(environment: PreviewEnvironment = browserEnvironment) {
    this.environment = environment;
  }

  get state(): PreviewState {
    return this.status;
  }

  get url(): string | null {
    return this.address;
  }

  getTime = (): number | null => {
    const audio = this.active?.audio;
    if (this.status !== "playing" || !audio || audio.paused) return null;
    return audio.currentTime;
  };

  subscribe(listener: (state: PreviewState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  unlock(): void {
    this.environment.claimPlayback?.();
    const { audio } = this.openChannel();
    if (this.context && this.context.state !== "running") this.context.resume().catch(() => undefined);
    if (this.primed || this.status !== "idle") return;
    this.primed = true;
    const turn = this.turn;
    audio.src = SILENCE;
    audio.play().then(
      () => {
        if (turn === this.turn) audio.pause();
      },
      () => {
        this.primed = false;
      },
    );
  }

  play(url: string | null): void {
    this.silence();
    const turn = ++this.turn;
    this.address = url;
    if (!url) {
      this.setState("idle");
      return;
    }
    this.environment.claimPlayback?.();
    const channel = this.openChannel();
    if (this.context && this.context.state !== "running") this.context.resume().catch(() => undefined);
    this.setState("loading");
    this.start(channel, url, turn);
  }

  toggle(url: string): void {
    if (url !== this.address) this.play(url);
    else if (this.status === "playing") this.pause();
    else if (this.status === "paused") void this.resume();
    else if (this.status === "loading") this.stop(0);
    else this.play(url);
  }

  pause(): void {
    const channel = this.active;
    if (!channel || this.status !== "playing") return;
    const turn = ++this.turn;
    this.clearTimers();
    this.closing = true;
    this.fade(channel, 0, PAUSE_SECONDS);
    this.setState("paused");
    this.pauseTimer = setTimeout(() => {
      this.pauseTimer = null;
      this.closing = false;
      if (turn === this.turn) channel.audio.pause();
    }, PAUSE_SECONDS * 1000);
  }

  async resume(): Promise<void> {
    const channel = this.active;
    if (!channel || this.status !== "paused") return;
    const turn = ++this.turn;
    this.clearTimers();
    this.closing = false;
    try {
      const started = channel.audio.play();
      started.catch(() => undefined);
      const ready = channel.gain ? await this.contextReady() : true;
      if (turn !== this.turn) return;
      if (!ready) throw new DOMException("Som bloqueado", "NotAllowedError");
      await started;
      if (turn !== this.turn) return;
      this.setState("playing");
      this.fade(channel, LEVEL, RESUME_SECONDS);
    } catch {
      if (turn !== this.turn) return;
      this.silence();
      this.setState("blocked");
    }
  }

  stop(fade = 0.8): void {
    const channel = this.active;
    const turn = ++this.turn;
    this.clearTimers();
    if (!channel || !fade || channel.audio.paused) {
      this.silence();
      this.setState("idle");
      return;
    }
    this.active = null;
    this.closing = true;
    this.fade(channel, 0, fade);
    this.setState("idle");
    this.pauseTimer = setTimeout(() => {
      this.pauseTimer = null;
      this.closing = false;
      if (turn === this.turn) channel.audio.pause();
    }, fade * 1000);
  }

  dispose(): void {
    this.turn++;
    this.silence();
    this.setState("idle");
    for (const release of this.releases) release();
    this.releases = [];
    for (const channel of [this.channel, this.plain]) {
      if (!channel) continue;
      channel.source?.disconnect();
      channel.gain?.disconnect();
      channel.audio.removeAttribute("src");
      channel.audio.load();
    }
    this.channel = this.plain = null;
    if (this.context && this.context.state !== "closed") this.context.close().catch(() => undefined);
    this.context = null;
    this.primed = this.graphFailed = false;
    this.listeners.clear();
  }

  private setState(next: PreviewState): void {
    if (next === this.status) return;
    this.status = next;
    for (const listener of this.listeners) listener(next);
  }

  private openChannel(): Channel {
    if (this.graphFailed) return this.openPlainChannel();
    if (this.channel) return this.channel;
    const audio = this.prepareAudio();
    let gain: GainNode | null = null;
    let source: MediaElementAudioSourceNode | null = null;
    try {
      this.context ??= this.environment.createContext();
      if (this.context) {
        audio.crossOrigin = "anonymous";
        source = this.context.createMediaElementSource(audio);
        gain = this.context.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(this.context.destination);
        this.watchContext(this.context);
      }
    } catch {
      this.graphFailed = true;
      return this.openPlainChannel();
    }
    this.channel = { audio, gain, source };
    return this.channel;
  }

  private openPlainChannel(): Channel {
    this.plain ??= { audio: this.prepareAudio(), gain: null, source: null };
    return this.plain;
  }

  private prepareAudio(): HTMLAudioElement {
    const audio = this.environment.createAudio();
    audio.preload = "auto";
    const onTime = () => {
      if (audio !== this.active?.audio || this.closing || !Number.isFinite(audio.duration)) return;
      if (audio.duration - audio.currentTime > FADE_OUT_SECONDS + 0.3) return;
      this.closing = true;
      this.fade(this.active, 0, FADE_OUT_SECONDS);
    };
    const onEnd = () => {
      if (audio !== this.active?.audio) return;
      this.silence();
      this.setState("idle");
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnd);
    this.releases.push(() => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnd);
    });
    return audio;
  }

  private watchContext(context: AudioContext): void {
    if (typeof document === "undefined") return;
    const onVisible = () => {
      if (!document.hidden && this.status === "playing" && context.state !== "running") context.resume().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisible);
    this.releases.push(() => document.removeEventListener("visibilitychange", onVisible));
  }

  private async contextReady(): Promise<boolean> {
    const context = this.context;
    if (!context || context.state === "running") return true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, RESUME_LIMIT_MS);
    });
    await Promise.race([context.resume().catch(() => undefined), limit]);
    clearTimeout(timer);
    return (context.state as AudioContextState) === "running";
  }

  private async start(channel: Channel, url: string, turn: number): Promise<void> {
    const { audio } = channel;
    this.active = channel;
    this.closing = false;
    this.setLevel(channel, 0);
    audio.muted = false;
    audio.src = url;
    try {
      const started = audio.play();
      started.catch(() => undefined);
      const ready = channel.gain ? await this.contextReady() : true;
      if (turn !== this.turn) return;
      if (!ready) {
        this.silence();
        this.setState("blocked");
        return;
      }
      await started;
      if (turn !== this.turn) return;
      this.primed = true;
      this.setState("playing");
      this.fade(channel, LEVEL, FADE_IN_SECONDS);
    } catch (error) {
      if (turn !== this.turn) return;
      const refused = (error as Error).name === "NotAllowedError";
      if (!refused && channel.gain) {
        this.silence();
        await this.start(this.openPlainChannel(), url, turn);
        return;
      }
      this.silence();
      this.setState(refused ? "blocked" : "idle");
    }
  }

  private setLevel({ audio, gain }: Channel, value: number): void {
    if (gain && this.context) {
      gain.gain.cancelScheduledValues(this.context.currentTime);
      gain.gain.setValueAtTime(value, this.context.currentTime);
    } else {
      audio.volume = value;
    }
  }

  private fade(channel: Channel, target: number, seconds: number): void {
    this.clearVolumeTimer();
    const { audio, gain } = channel;
    if (gain && this.context) {
      const now = this.context.currentTime;
      const from = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(from, now);
      gain.gain.linearRampToValueAtTime(target, now + seconds);
      return;
    }
    const from = audio.volume;
    const steps = Math.max(1, Math.round((seconds * 1000) / VOLUME_STEP_MS));
    let step = 0;
    this.volumeTimer = setInterval(() => {
      step++;
      audio.volume = Math.max(0, Math.min(1, from + ((target - from) * step) / steps));
      if (step >= steps) this.clearVolumeTimer();
    }, VOLUME_STEP_MS);
  }

  private silence(): void {
    this.clearTimers();
    this.closing = false;
    this.active = null;
    for (const channel of [this.channel, this.plain]) if (channel && !channel.audio.paused) channel.audio.pause();
  }

  private clearTimers(): void {
    this.clearVolumeTimer();
    if (this.pauseTimer !== null) clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
  }

  private clearVolumeTimer(): void {
    if (this.volumeTimer !== null) clearInterval(this.volumeTimer);
    this.volumeTimer = null;
  }
}

export const preview = new PreviewPlayer();
