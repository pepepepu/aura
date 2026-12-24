export interface LyricLine {
  time: number;
  text: string;
}

export type SectionKind = "intro" | "verso" | "refrão" | "ponte" | "instrumental" | "final";

export interface Section {
  kind: SectionKind;
  start: number;
  end: number;
  repeats: number;
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;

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
  text: string;
  words: number;
  stanza: number;
  chorus: number;
}

interface Span {
  from: number;
  to: number;
}

interface Run {
  start: number;
  end: number;
  chorus: number;
  lines: number;
}

const MIN_CHORUS_LINES = 2;
const MAX_CHORUS_LINES = 8;
const MIN_CHORUS_WORDS = 6;
const CHORUS_SIMILARITY = 0.6;
const OPENING_SHARE = 0.08;
const OPENING_WEIGHT = 0.3;
const MAX_JOINED_GAP = 4;

function commonLines(a: string[], b: string[]): number {
  let previous = new Array<number>(b.length + 1).fill(0);
  for (const line of a) {
    const current = [0];
    for (let j = 0; j < b.length; j++) current.push(line === b[j] ? previous[j] + 1 : Math.max(previous[j + 1], current[j]));
    previous = current;
  }
  return previous[b.length];
}

function findOccurrences(sung: Sung[], pattern: string[]): Span[] {
  const known = new Set(pattern);
  const needed = Math.max(MIN_CHORUS_LINES, Math.ceil(pattern.length * CHORUS_SIMILARITY));
  const spans: Span[] = [];
  let i = 0;
  while (i < sung.length) {
    if (!known.has(sung[i].text)) {
      i++;
      continue;
    }
    let end = i;
    while (end + 1 < sung.length && end + 1 - i < pattern.length && sung[end + 1].stanza === sung[i].stanza) end++;
    const lines = sung.slice(i, end + 1).map((line) => line.text);
    if (commonLines(lines, pattern) < needed) {
      i++;
      continue;
    }
    while (!known.has(sung[end].text)) end--;
    while (end + 1 < sung.length && sung[end + 1].stanza === sung[i].stanza && known.has(sung[end + 1].text)) end++;
    const last = spans[spans.length - 1];
    if (last && last.to === i - 1 && sung[last.to].stanza === sung[i].stanza) last.to = end;
    else spans.push({ from: i, to: end });
    i = end + 1;
  }
  return spans;
}

function repeatedFrom(sung: Sung[], first: number, second: number): number {
  let start = first;
  let other = second;
  while (start > 0 && sung[start - 1].text === sung[other - 1].text) {
    start--;
    other--;
  }
  return start;
}

function findChoruses(sung: Sung[]): Span[] {
  const firstSeen = new Map<string, number>();
  let best: Span[] = [];
  let bestScore = 0;
  for (let from = 0; from < sung.length; from++) {
    const pattern: string[] = [];
    let words = 0;
    for (let to = from; to < sung.length && pattern.length < MAX_CHORUS_LINES && sung[to].stanza === sung[from].stanza; to++) {
      if (sung[to].text === sung[0].text && sung[from].text !== sung[0].text) break;
      pattern.push(sung[to].text);
      words += sung[to].words;
      if (pattern.length < MIN_CHORUS_LINES || words < MIN_CHORUS_WORDS) continue;
      const key = pattern.join("\n");
      const first = firstSeen.get(key);
      if (first === undefined) {
        firstSeen.set(key, from);
        continue;
      }
      const spans = findOccurrences(sung, pattern);
      if (spans.length < 2) continue;
      const origin = Math.min(spans[0].from, repeatedFrom(sung, first, from));
      const weight = origin < sung.length * OPENING_SHARE ? OPENING_WEIGHT : 1;
      const score = (spans.length - 1) * words * weight;
      if (score > bestScore) {
        best = spans;
        bestScore = score;
      }
    }
  }
  return best;
}

export function sectionsFromLyrics(lines: LyricLine[], duration: number): Section[] {
  const sungLines = lines.filter((l) => l.text.length > 0 && l.time < duration);
  if (sungLines.length < 4 || duration <= 0) return fallbackSections(duration);

  const sung: Sung[] = sungLines.map((l) => {
    const text = normalize(l.text);
    return { time: l.time, text, words: text.split(" ").length, stanza: 0, chorus: 0 };
  });

  const gaps = sung.slice(1).map((l, i) => l.time - sung[i].time);
  const typical = median(gaps);
  const breakGap = Math.max(7, typical * 2.4);
  const silences = lines.filter((l) => l.text.length === 0).map((l) => l.time);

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

  blocks.forEach((block, i) => {
    for (const line of block.lines) line.stanza = i;
  });
  findChoruses(sung).forEach((span, i) => {
    for (let k = span.from; k <= span.to; k++) sung[k].chorus = i + 1;
  });

  const runs: Run[] = [];
  const timeline: (Run | { gap: true; start: number; end: number })[] = [];
  let cursor = 0;
  for (const block of blocks) {
    if (block.start - cursor > MAX_JOINED_GAP) timeline.push({ gap: true, start: cursor, end: block.start });
    else if (timeline.length) timeline[timeline.length - 1].end = block.start;

    const local: Run[] = [];
    for (const line of block.lines) {
      const current = local[local.length - 1];
      if (current && current.chorus === line.chorus) current.lines++;
      else local.push({ start: line.time, end: line.time, chorus: line.chorus, lines: 1 });
    }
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
  if (duration - cursor > MAX_JOINED_GAP) timeline.push({ gap: true, start: cursor, end: duration });
  else timeline[timeline.length - 1].end = duration;

  const choruses = runs.filter((r) => r.chorus > 0);
  const lastChorus = choruses[choruses.length - 1];
  const sections: Section[] = timeline.map((item, i) => {
    if ("gap" in item) {
      const kind: SectionKind = item.start === 0 ? "intro" : item.end >= duration ? "final" : "instrumental";
      return { kind, start: item.start, end: item.end, repeats: 1 };
    }
    if (item.chorus) return { kind: "refrão", start: item.start, end: item.end, repeats: 1 };
    const isBridge =
      choruses.length >= 2 && lastChorus && item.start < lastChorus.start && item.start > duration * 0.55 && timeline.slice(0, i).some((t) => !("gap" in t) && t.chorus > 0);
    return { kind: isBridge ? "ponte" : "verso", start: item.start, end: item.end, repeats: 1 };
  });

  const merged: Section[] = [];
  for (const section of sections) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === section.kind) prev.end = section.end;
    else merged.push({ ...section });
  }
  const kept = merged.filter((s) => s.end - s.start > 0.5);
  const total = kept.filter((s) => s.kind === "refrão").length;
  return kept.map((s) => (s.kind === "refrão" ? { ...s, repeats: total } : s));
}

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
