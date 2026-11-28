import { hashString } from "./hash";
import { majorArcana, type TarotCardData } from "./tarotCards";

export interface SongSuggestion {
  title: string;
  artist: string;
}

export interface DailyCard extends TarotCardData {
  /** Posição da carta nos 22 Arcanos Maiores (0 = O Louco). */
  index: number;
  /** Data da tiragem, no formato AAAA-MM-DD. */
  date: string;
  song: SongSuggestion;
}

/**
 * A música que acompanha cada arcano, na mesma ordem de `majorArcana`.
 * Escolhida pelo clima de cada carta. Edite à vontade.
 */
export const CARD_SONGS: SongSuggestion[] = [
  { title: "Tente Outra Vez", artist: "Raul Seixas" }, // O Louco
  { title: "Metamorfose Ambulante", artist: "Raul Seixas" }, // O Mago
  { title: "Teardrop", artist: "Massive Attack" }, // A Sacerdotisa
  { title: "Flor de Lis", artist: "Djavan" }, // A Imperatriz
  { title: "We Will Rock You", artist: "Queen" }, // O Imperador
  { title: "Andar com Fé", artist: "Gilberto Gil" }, // O Hierofante
  { title: "Velha Infância", artist: "Tribalistas" }, // Os Enamorados
  { title: "Don't Stop Me Now", artist: "Queen" }, // O Carro
  { title: "Maria, Maria", artist: "Milton Nascimento" }, // A Força
  { title: "Holocene", artist: "Bon Iver" }, // O Eremita
  { title: "Como Uma Onda", artist: "Lulu Santos" }, // A Roda da Fortuna
  { title: "Alright", artist: "Kendrick Lamar" }, // A Justiça
  { title: "Let It Be", artist: "The Beatles" }, // O Enforcado
  { title: "Changes", artist: "David Bowie" }, // A Morte
  { title: "Paciência", artist: "Lenine" }, // A Temperança
  { title: "Toxic", artist: "Britney Spears" }, // O Diabo
  { title: "Construção", artist: "Chico Buarque" }, // A Torre
  { title: "A Sky Full of Stars", artist: "Coldplay" }, // A Estrela
  { title: "Lua e Flor", artist: "Oswaldo Montenegro" }, // A Lua
  { title: "Here Comes the Sun", artist: "The Beatles" }, // O Sol
  { title: "O Que É, O Que É?", artist: "Gonzaguinha" }, // O Julgamento
  { title: "What a Wonderful World", artist: "Louis Armstrong" }, // O Mundo
];

/** Data local no formato AAAA-MM-DD (não UTC, para o dia virar à meia-noite de quem usa). */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Sorteia a carta do dia. A mesma pessoa recebe a mesma carta o dia inteiro,
 * e pessoas diferentes recebem cartas diferentes.
 */
export function drawDailyCard(name: string, date: string = localDateKey()): DailyCard {
  const seed = `${date}|${name.trim().toLowerCase()}`;
  const index = hashString(seed) % majorArcana.length;
  return { ...majorArcana[index], index, date, song: CARD_SONGS[index] };
}
