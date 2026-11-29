/**
 * Estrutura da música a partir da letra sincronizada (formato LRC).
 *
 * A prévia de 30 segundos mostra como a música soa; a letra com tempos
 * mostra a forma inteira: onde começa, onde volta o refrão, onde só há som.
 */

export interface LyricLine {
  time: number; // segundos
  text: string;
}

export type SectionKind = "intro" | "verso" | "refrão" | "ponte" | "instrumental" | "final";

export interface Section {
  kind: SectionKind;
  start: number;
  end: number;
  /** Quantas vezes este trecho aparece na música (refrões > 1). */
  repeats: number;
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;

/** Lê o texto LRC e devolve as linhas em ordem, inclusive as vazias (pausas). */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const tags = [...raw.matchAll(TIME_TAG)];
    if (!tags.length) continue;
    const text = raw.replace(TIME_TAG, "").trim();
    for (const tag of tags) {
      const time = Number(tag[1]) * 60 + Number(tag[2].replace(":", "."));
      if (Number.isFinite(time)) lines.push({ time, text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function median(values: number[]): number {
  if (!values.length) return 4;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

interface Sung {
  time: number;
  repeated: boolean;
}

interface Run {
  start: number;
  end: number;
  repeated: boolean;
  lines: number;
}

/**
 * Divide a música em trechos.
 * 1. Pausas longas (ou linhas vazias) separam blocos de voz; os vazios
 *    viram intro, trechos instrumentais e final.
 * 2. Dentro de cada bloco, sequências de linhas que se repetem na música
 *    viram refrão; o resto vira verso (e, perto do fim, ponte).
 */
export function sectionsFromLyrics(lines: LyricLine[], duration: number): Section[] {
  const sungLines = lines.filter((l) => l.text.length > 0 && l.time < duration);
  if (sungLines.length < 4 || duration <= 0) return fallbackSections(duration);

  const counts = new Map<string, number>();
  for (const l of sungLines) {
    const key = normalize(l.text);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const sung: Sung[] = sungLines.map((l) => ({ time: l.time, repeated: (counts.get(normalize(l.text)) ?? 0) >= 2 }));

  const gaps = sung.slice(1).map((l, i) => l.time - sung[i].time);
  const typical = median(gaps);
  const breakGap = Math.max(7, typical * 2.4);
  const silences = lines.filter((l) => l.text.length === 0).map((l) => l.time);

  // 1. Blocos de voz.
  const blocks: { start: number; end: number; lines: Sung[] }[] = [];
  for (let i = 0; i < sung.length; i++) {
    const line = sung[i];
    const prev = sung[i - 1];
    const silence = prev ? silences.find((t) => t > prev.time && t < line.time) : undefined;
    if (!prev || line.time - prev.time > breakGap || silence !== undefined) {
      if (prev) {
        const last = blocks[blocks.length - 1];
        last.end = Math.min(line.time, silence ?? Infinity, prev.time + Math.max(typical * 1.6, 3));
      }
      blocks.push({ start: line.time, end: line.time, lines: [] });
    }
    blocks[blocks.length - 1].lines.push(line);
  }
  const lastBlock = blocks[blocks.length - 1];
  const lastLine = lastBlock.lines[lastBlock.lines.length - 1];
  lastBlock.end = Math.min(duration, lastLine.time + Math.max(typical * 1.6, 3));

  // 2. Trechos dentro de cada bloco, pela repetição das linhas.
  const runs: Run[] = [];
  const timeline: (Run | { gap: true; start: number; end: number })[] = [];
  let cursor = 0;
  for (const block of blocks) {
    if (block.start - cursor > 4) timeline.push({ gap: true, start: cursor, end: block.start });
    else if (timeline.length) timeline[timeline.length - 1].end = block.start;

    const local: Run[] = [];
    for (const line of block.lines) {
      const current = local[local.length - 1];
      if (current && current.repeated === line.repeated) current.lines++;
      else local.push({ start: line.time, end: line.time, repeated: line.repeated, lines: 1 });
    }
    // Uma linha solta não forma trecho: junta com a vizinha.
    for (let i = 0; i < local.length; i++) {
      if (local[i].lines === 1 && local.length > 1) {
        const target = i > 0 ? local[i - 1] : local[i + 1];
        target.lines += 1;
        if (i === 0) target.start = local[i].start;
        local.splice(i, 1);
        i--;
      }
    }
    local.forEach((run, i) => {
      run.start = i === 0 ? Math.max(cursor, block.start) : run.start;
      run.end = i < local.length - 1 ? local[i + 1].start : block.end;
      runs.push(run);
      timeline.push(run);
    });
    cursor = block.end;
  }
  if (duration - cursor > 4) timeline.push({ gap: true, start: cursor, end: duration });
  else timeline[timeline.length - 1].end = duration;

  const choruses = runs.filter((r) => r.repeated);
  const lastChorus = choruses[choruses.length - 1];
  const sections: Section[] = timeline.map((item, i) => {
    if ("gap" in item) {
      const kind: SectionKind = item.start === 0 ? "intro" : item.end >= duration ? "final" : "instrumental";
      return { kind, start: item.start, end: item.end, repeats: 1 };
    }
    if (item.repeated) return { kind: "refrão", start: item.start, end: item.end, repeats: choruses.length };
    const isBridge =
      choruses.length >= 2 && lastChorus && item.start < lastChorus.start && item.start > duration * 0.55 && timeline.slice(0, i).some((t) => !("gap" in t) && t.repeated);
    return { kind: isBridge ? "ponte" : "verso", start: item.start, end: item.end, repeats: 1 };
  });

  // Trechos vizinhos do mesmo tipo viram um só.
  const merged: Section[] = [];
  for (const section of sections) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === section.kind && section.kind !== "refrão") prev.end = section.end;
    else merged.push({ ...section });
  }
  return merged.filter((s) => s.end - s.start > 0.5);
}

/** Sem letra (instrumental ou não encontrada): só começo, corpo e fim. */
export function fallbackSections(duration: number): Section[] {
  const d = Math.max(duration, 30);
  return [
    { kind: "intro", start: 0, end: d * 0.08, repeats: 1 },
    { kind: "instrumental", start: d * 0.08, end: d * 0.9, repeats: 1 },
    { kind: "final", start: d * 0.9, end: d, repeats: 1 },
  ];
}

export function sectionAt(sections: Section[], time: number): Section {
  return sections.find((s) => time >= s.start && time < s.end) ?? sections[sections.length - 1];
}
