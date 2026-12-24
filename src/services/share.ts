import type { CardFace, VideoMode } from "../core/cardLayout";

export function auraPath(ids: readonly string[]): string {
  return `/${["musica", "sinastria", "ritual"][ids.length - 1]}/${ids.join("-")}`;
}

export function auraLink(ids: readonly string[], origin = window.location.origin): string {
  return `${origin}${auraPath(ids)}`;
}

function copyBySelection(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.setAttribute("aria-hidden", "true");
  Object.assign(field.style, { position: "fixed", top: "0", opacity: "0", fontSize: "16px" });
  const focused = document.activeElement as HTMLElement | null;
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    focused?.focus({ preventScroll: true });
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyBySelection(text);
  }
}

export type ShareMode = "image" | "video";
export type SharePhase = "rest" | "rendering" | "recording" | "delivering";
export type Delivery = "shared" | "saved" | "cancelled" | "blocked";

export interface ShareState {
  mode: ShareMode;
  face: CardFace;
  videoMode: VideoMode;
  phase: SharePhase;
  progress: number;
  videoUrl: string | null;
  message: string | null;
  failed: boolean;
}

export interface VideoFormat {
  type: string;
  extension: "mp4" | "webm";
}

interface ShareDependencies {
  name: string;
  video: VideoFormat | null;
  renderImage: (face: CardFace) => Promise<Blob>;
  recordVideo: (options: { mode: VideoMode; signal: AbortSignal; onProgress: (progress: number) => void }) => Promise<Blob>;
  deliver?: (file: File, url: string) => Promise<Delivery>;
  createUrl?: (file: File) => string;
  revokeUrl?: (url: string) => void;
}

const FACE_NAMES: Record<CardFace, string> = { front: "frente", back: "verso" };

const ECHO_MS = 450;

const VIDEO_NAMES: Record<VideoMode, string> = { front: "frente", flip: "com-verso" };

const VIDEO_TYPES: VideoFormat[] = [
  ...["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.4D0028", "video/mp4;codecs=avc1", "video/mp4"].map((type) => ({ type, extension: "mp4" as const })),
  ...["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].map((type) => ({ type, extension: "webm" as const })),
];

const MESSAGES: Record<Delivery, string | null> = {
  shared: "Pronto",
  saved: "Baixado",
  cancelled: null,
  blocked: "Tudo pronto. Toque de novo para compartilhar.",
};

export function videoFormat(): VideoFormat | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  return VIDEO_TYPES.find(({ type }) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export function sharesFiles(): boolean {
  if (typeof navigator.canShare !== "function" || !window.matchMedia("(pointer: coarse)").matches) return false;
  return navigator.canShare({ files: [new File([""], "aura.png", { type: "image/png" })] });
}

function download(file: File, url: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
}

export async function deliverFile(file: File, url: string): Promise<Delivery> {
  if (sharesFiles() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      const { name } = error as Error;
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "blocked";
    }
  }
  download(file, url);
  return "saved";
}

export function fileNameOf(number: string, archetype: string): string {
  const words = archetype
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `aura-${number}-${words}`;
}

export function createShareFlow({ name, video, renderImage, recordVideo, deliver = deliverFile, createUrl = (file) => URL.createObjectURL(file), revokeUrl = (url) => URL.revokeObjectURL(url) }: ShareDependencies) {
  let state: ShareState = { mode: "image", face: "front", videoMode: "front", phase: "rest", progress: 0, videoUrl: null, message: null, failed: false };
  let made: { file: File; url: string } | null = null;
  let recording: AbortController | null = null;
  let turn = 0;
  let began = 0;
  const listeners = new Set<() => void>();

  const update = (patch: Partial<ShareState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };

  const discard = () => {
    if (made) revokeUrl(made.url);
    made = null;
  };

  const keep = (blob: Blob, extension: string, label: string) => {
    discard();
    const file = new File([blob], `${label}.${extension}`, { type: blob.type });
    made = { file, url: createUrl(file) };
    return made;
  };

  const reset = () => {
    turn++;
    recording?.abort();
    recording = null;
    discard();
  };

  const send = async (item: { file: File; url: string }, current: number) => {
    update({ phase: "delivering", message: null, failed: false });
    const result = await deliver(item.file, item.url);
    if (current === turn) update({ phase: "rest", message: MESSAGES[result] });
  };

  const record = async (current: number) => {
    if (!video) return;
    const controller = new AbortController();
    recording = controller;
    update({ phase: "recording", progress: 0, message: null, failed: false });
    const { videoMode } = state;
    const job = recordVideo({
      mode: videoMode,
      signal: controller.signal,
      onProgress: (progress) => {
        if (current === turn) update({ progress });
      },
    });
    began = Date.now();
    const blob = await job;
    if (current !== turn) return;
    recording = null;
    update({ phase: "rest", progress: 1, videoUrl: keep(blob, video.extension, `${name}-${VIDEO_NAMES[videoMode]}`).url, message: "Vídeo pronto" });
  };

  const cancel = () => {
    if (state.phase !== "recording") return;
    reset();
    update({ phase: "rest", progress: 0, message: null, failed: false });
  };

  return {
    video,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setMode(mode: ShareMode) {
      if (mode === state.mode || state.phase !== "rest") return;
      reset();
      update({ mode, progress: 0, videoUrl: null, message: null, failed: false });
    },
    setFace(face: CardFace) {
      if (face === state.face || state.mode !== "image" || state.phase !== "rest") return;
      reset();
      update({ face, message: null, failed: false });
    },
    setVideoMode(videoMode: VideoMode) {
      if (videoMode === state.videoMode || state.mode !== "video" || (state.phase !== "rest" && state.phase !== "recording")) return;
      reset();
      update({ videoMode, phase: "rest", progress: 0, videoUrl: null, message: null, failed: false });
    },
    async act(): Promise<void> {
      if (state.phase !== "rest" || (state.mode === "video" && !video)) return;
      const current = turn;
      const filming = state.mode === "video" && !made;
      try {
        if (filming) await record(current);
        else if (made) await send(made, current);
        else {
          update({ phase: "rendering", message: null, failed: false });
          const blob = await renderImage(state.face);
          if (current === turn) await send(keep(blob, "png", `${name}-${FACE_NAMES[state.face]}`), current);
        }
      } catch {
        if (current !== turn) return;
        recording = null;
        update({ phase: "rest", progress: 0, failed: true, message: filming ? "O vídeo não foi gerado. Mantenha esta tela aberta e tente de novo." : "A imagem não foi gerada. Tente de novo." });
      }
    },
    cancel,
    interrupt() {
      if (Date.now() - began >= ECHO_MS) cancel();
    },
    dispose() {
      reset();
      state = { ...state, phase: "rest", progress: 0, videoUrl: null, message: null };
    },
  };
}

export type ShareFlow = ReturnType<typeof createShareFlow>;
