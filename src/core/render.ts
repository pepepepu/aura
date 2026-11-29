/**
 * Desenho do DNA em qualquer canvas 2D: na tela, no story e no pôster.
 */

import { CODE_RADIUS, CODE_WIDTH, CORE_RADIUS, type Dna, type Ring } from "./dna";
import { encodeRing, SLOTS } from "./code";
import { contrastRatio, mixHex } from "./color";

/** Contraste do anel do código com o fundo: discreto, mas ainda legível pela câmera. */
const CODE_CONTRAST = 1.35;

/** Tom do anel do código: o fundo puxado em direção à tinta só até o contraste mínimo. */
export function codeColor(dna: Pick<Dna, "background" | "ink">): string {
  for (let w = 0.05; w < 1; w += 0.025) {
    const color = mixHex(dna.background, dna.ink, w);
    if (contrastRatio(color, dna.background) >= CODE_CONTRAST) return color;
  }
  return dna.ink;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Frame {
  cx: number;
  cy: number;
  radius: number;
}

const TAU = Math.PI * 2;
const STEPS = 220;

function profileAt(profile: number[], angle: number): number {
  const pos = ((((angle / TAU) * 12) % 12) + 12) % 12;
  const i = Math.floor(pos);
  const t = pos - i;
  const a = profile[i];
  const b = profile[(i + 1) % 12];
  const smooth = (1 - Math.cos(t * Math.PI)) / 2;
  return a + (b - a) * smooth;
}

/** Desenha um anel. `sweep` (0..1) é quanto da volta já apareceu. */
export function drawRing(ctx: Ctx, dna: Dna, ring: Ring, frame: Frame, sweep = 1): void {
  if (sweep <= 0) return;
  const { cx, cy, radius } = frame;
  const spacing = (1 - CORE_RADIUS) / dna.rings.length;
  const [h0, h1, p0, p1] = ring.harmonics;
  const steps = Math.max(8, Math.ceil(STEPS * sweep));
  const outer: number[] = [];
  const inner: number[] = [];

  for (let s = 0; s <= steps; s++) {
    const local = (s / steps) * TAU * sweep;
    const angle = dna.rotation + local;
    const prof = profileAt(ring.profile, local);
    const half = (ring.width / 2) * (0.22 + 0.78 * prof);
    const wobble = ring.wobble * spacing * 0.35 * (Math.sin(h0 * local + p0) * 0.6 + Math.sin(h1 * local + p1) * 0.4);
    const r = ring.radius + wobble;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    outer.push(cx + cos * (r + half) * radius, cy + sin * (r + half) * radius);
    inner.push(cx + cos * (r - half) * radius, cy + sin * (r - half) * radius);
  }

  ctx.beginPath();
  ctx.moveTo(outer[0], outer[1]);
  for (let i = 2; i < outer.length; i += 2) ctx.lineTo(outer[i], outer[i + 1]);
  for (let i = inner.length - 2; i >= 0; i -= 2) ctx.lineTo(inner[i], inner[i + 1]);
  ctx.closePath();
  ctx.fillStyle = ring.color;
  if (ring.glow) {
    ctx.shadowColor = ring.color;
    ctx.shadowBlur = radius * 0.025;
  }
  ctx.fill();
  ctx.shadowBlur = 0;

  if (ring.boundary && sweep >= 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, (ring.radius - spacing * 0.5) * radius, 0, TAU);
    ctx.strokeStyle = dna.ink;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(1, radius * 0.0022);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

export function drawCore(ctx: Ctx, dna: Dna, frame: Frame, scale = 1): void {
  const { cx, cy, radius } = frame;
  ctx.beginPath();
  ctx.arc(cx, cy, CORE_RADIUS * 0.72 * radius * scale, 0, TAU);
  ctx.fillStyle = dna.core;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, CORE_RADIUS * 0.9 * radius * scale, 0, TAU);
  ctx.strokeStyle = dna.ink;
  ctx.lineWidth = Math.max(1, radius * 0.003);
  ctx.stroke();
}

/** Desenha o DNA até `progress` (0..1): anéis completos e o anel em formação. */
export function drawDna(ctx: Ctx, dna: Dna, frame: Frame, progress = 1, from = 0): void {
  const total = dna.rings.length;
  const exact = Math.max(0, Math.min(1, progress)) * total;
  const complete = Math.floor(exact);
  for (let i = from; i < Math.min(complete, total); i++) drawRing(ctx, dna, dna.rings[i], frame, 1);
  if (complete < total && exact > complete) drawRing(ctx, dna, dna.rings[complete], frame, exact - complete);
}

/** Anel externo com o código da música. `sweep` (0..1) desenha a volta aos poucos. */
export function drawCode(ctx: Ctx, dna: Dna, frame: Frame, sweep = 1): void {
  if (sweep <= 0) return;
  const slots = encodeRing(dna.kind, dna.song.id);
  const step = TAU / SLOTS;
  const limit = TAU * Math.min(1, sweep);
  ctx.save();
  ctx.strokeStyle = codeColor(dna);
  ctx.lineWidth = CODE_WIDTH * frame.radius;
  ctx.lineCap = "butt";
  let i = 0;
  while (i < SLOTS) {
    if (!slots[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < SLOTS && slots[j]) j++;
    const from = i * step;
    const to = Math.min(j * step, limit);
    if (from < limit) {
      ctx.beginPath();
      ctx.arc(frame.cx, frame.cy, CODE_RADIUS * frame.radius, dna.rotation + from, dna.rotation + to);
      ctx.stroke();
    }
    i = j;
  }
  ctx.restore();
}
