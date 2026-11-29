/**
 * Código circular do Aura: o anel externo do DNA guarda qual música
 * (ou álbum) ele representa, para a câmera reconhecer um pôster ou story.
 *
 * Formato (100 segmentos ao redor do círculo):
 * - 8 segmentos de marca: 1111 0000 (indica onde começa e a direção);
 * - 46 bits em Manchester (cada bit vira "10" ou "01"), então nunca há
 *   mais de dois segmentos iguais seguidos fora da marca;
 * - bits: 1 de tipo (0 música, 1 álbum) + 37 do id + 8 de verificação (CRC-8).
 */

export const SLOTS = 100;
const MARK = [1, 1, 1, 1, 0, 0, 0, 0];
const ID_BITS = 37;

export type CodeKind = "song" | "album";

export interface CodePayload {
  kind: CodeKind;
  id: string;
}

function crc8(bits: number[]): number {
  let crc = 0;
  for (const bit of bits) {
    const top = ((crc >> 7) & 1) ^ bit;
    crc = (crc << 1) & 0xff;
    if (top) crc ^= 0x07;
  }
  return crc;
}

function payloadBits(kind: CodeKind, id: string): number[] {
  let value = BigInt(id);
  const idBits: number[] = [];
  for (let i = 0; i < ID_BITS; i++) {
    idBits.unshift(Number(value & 1n));
    value >>= 1n;
  }
  const bits = [kind === "album" ? 1 : 0, ...idBits];
  const crc = crc8(bits);
  for (let i = 7; i >= 0; i--) bits.push((crc >> i) & 1);
  return bits;
}

/** Segmentos ligados (true) e desligados do anel, a partir do ângulo zero. */
export function encodeRing(kind: CodeKind, id: string): boolean[] {
  if (!/^\d{1,11}$/.test(id) || BigInt(id) >= 1n << BigInt(ID_BITS)) return new Array(SLOTS).fill(false);
  const slots = [...MARK];
  for (const bit of payloadBits(kind, id)) slots.push(bit, bit ? 0 : 1);
  return slots.map(Boolean);
}

function tryDecode(slots: number[]): CodePayload | null {
  for (let i = 0; i < MARK.length; i++) if (slots[i] !== MARK[i]) return null;
  const bits: number[] = [];
  for (let i = MARK.length; i < SLOTS; i += 2) {
    const a = slots[i];
    const b = slots[i + 1];
    if (a === b) return null;
    bits.push(a);
  }
  const data = bits.slice(0, 1 + ID_BITS);
  const crc = bits.slice(1 + ID_BITS).reduce((acc, b) => (acc << 1) | b, 0);
  if (crc8(data) !== crc) return null;
  let value = 0n;
  for (const b of data.slice(1)) value = (value << 1n) | BigInt(b);
  if (value === 0n) return null;
  return { kind: data[0] ? "album" : "song", id: value.toString() };
}

/**
 * Lê os segmentos medidos pela câmera (intensidade por segmento, qualquer
 * escala). Tenta as duas polaridades (tinta clara ou escura), as duas
 * direções (câmera espelhada) e todas as rotações.
 */
export function decodeRing(values: number[]): CodePayload | null {
  if (values.length !== SLOTS) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor(SLOTS * 0.1)];
  const high = sorted[Math.floor(SLOTS * 0.9)];
  if (high - low < 1e-6) return null;
  const threshold = (low + high) / 2;
  const base = values.map((v) => (v > threshold ? 1 : 0));
  for (const polarity of [base, base.map((b) => 1 - b)]) {
    for (const ordered of [polarity, [...polarity].reverse()]) {
      for (let shift = 0; shift < SLOTS; shift++) {
        // Checa a marca antes de montar a rotação: é o que deixa a busca barata.
        let mark = true;
        for (let i = 0; i < MARK.length && mark; i++) mark = ordered[(shift + i) % SLOTS] === MARK[i];
        if (!mark) continue;
        const rotated = ordered.slice(shift).concat(ordered.slice(0, shift));
        const result = tryDecode(rotated);
        if (result) return result;
      }
    }
  }
  return null;
}
