import { hashString, seeded } from "./hash";
import { angelNumberOf, AXES_COMPARED, chanceOf, harmonicDistance, type Essence, type Relation, type RelationKind, type SymbolicReading } from "./symbols";

type Aspect = "light" | "motion" | "weight" | "grain" | "harmony";
type Ground = Aspect | "color";

interface Bond {
  aspect: Aspect;
  gap: number;
  rising: boolean;
}

const NEAR: Record<Aspect, string[]> = {
  light: ["As duas se acendem na mesma hora.", "Uma só lâmpada clareia as duas.", "As duas enxergam com a mesma luz.", "A mesma janela banha as duas."],
  motion: ["As duas respiram no mesmo passo.", "O passo de uma cabe no da outra.", "As duas balançam na mesma rede.", "Uma só ampulheta conta o tempo das duas."],
  weight: ["As duas pisam a terra com o mesmo peso.", "As raízes das duas têm o mesmo tamanho.", "O mesmo chão segura as duas.", "As duas afundam os pés na mesma areia."],
  grain: ["As duas têm a mesma pele.", "As duas foram tecidas com o mesmo fio.", "O toque de uma lembra o da outra.", "As duas vestem o mesmo linho."],
  harmony: ["Uma termina a frase que a outra começa.", "As duas sonham no mesmo tom.", "As duas nasceram sob a mesma nota.", "As duas cantam do mesmo lado do rio."],
};

const APART: Record<Aspect, { rising: string[]; falling: string[] }> = {
  light: {
    rising: ["A primeira traz a sombra; a segunda, o fósforo.", "A primeira é véspera; a segunda, manhã.", "Da penumbra de uma nasce o dia da outra."],
    falling: ["A primeira é meio-dia; a segunda fecha as cortinas.", "A primeira acende o sol; a segunda guarda a noite.", "A luz de uma procura a sombra da outra."],
  },
  motion: {
    rising: ["A primeira espera na porta; a segunda chega correndo.", "A primeira é margem; a segunda, correnteza.", "O repouso de uma dá impulso à outra."],
    falling: ["A primeira corre; a segunda estende a rede.", "A primeira é vento; a segunda, janela aberta.", "A pressa de uma adormece no colo da outra."],
  },
  weight: {
    rising: ["A primeira é vela; a segunda, âncora.", "A primeira olha o céu; a segunda puxa para a terra.", "Entre pluma e pedra, as duas acham equilíbrio."],
    falling: ["A primeira é âncora; a segunda, vela.", "A primeira tem raiz; a segunda, asa.", "Entre pedra e pluma, as duas acham equilíbrio."],
  },
  grain: {
    rising: ["A primeira é seda; a segunda arranha.", "A primeira é água parada; a segunda, areia.", "A aspereza de uma afina a outra."],
    falling: ["A primeira arranha; a segunda é seda.", "A primeira é areia; a segunda, água parada.", "Lixa e veludo dividem a mesma mão."],
  },
  harmony: {
    rising: ["As duas falam línguas vizinhas e se entendem.", "Uma pergunta em um tom; a outra responde em outro.", "Falta uma nota entre as duas, e ela puxa."],
    falling: ["As duas falam línguas vizinhas e se entendem.", "Uma pergunta em um tom; a outra responde em outro.", "Falta uma nota entre as duas, e ela puxa."],
  },
};

const HUES = {
  near: ["As duas capas dividem a mesma tinta.", "As cores das duas se reconhecem de longe.", "Os tons das duas se deitam lado a lado.", "As duas cores beberam da mesma água."],
  warmth: ["Uma capa arde; a outra refresca.", "Brasa e água dividem a mesma moldura.", "Uma cor chama; a outra recua."],
  lightness: ["Uma capa é noite; a outra, manhã.", "A cor escura de uma dá contorno à outra.", "Uma cor acende onde a outra se apaga."],
};

const VOWS: Record<RelationKind, string[]> = {
  convergence: ["Juntas, formam uma chama sem vento.", "Onde uma para, a outra continua.", "O laço é fino e aguenta o mar.", "É reconhecimento, não acaso.", "Duas portas dão para o mesmo quintal.", "Há um silêncio que só as duas conhecem.", "Encostadas, as duas viram casa.", "Uma sombra só acompanha as duas."],
  passage: ["Entre as duas há uma ponte, e ela balança.", "Cada uma guarda metade do mapa.", "As duas se encontram no meio do caminho.", "Uma abre a porta; a outra acende a casa.", "Há uma carta indo e voltando entre as duas.", "O espaço entre as duas também é lugar.", "Uma deixa pegadas; a outra as lê.", "As duas dividem a mesma margem do sonho."],
  contrast: ["É dessa distância que vem a faísca.", "O ímã funciona porque os polos discordam.", "Nenhuma cede, e a dança começa aí.", "O atrito entre as duas aquece a sala.", "O desencontro também sabe abraçar.", "Entre as duas cabe uma tempestade bonita.", "A diferença é o nó que as amarra.", "Separadas, são ilhas; juntas, arquipélago."],
};

const NOUNS: Record<RelationKind, string[]> = {
  convergence: ["Espelho", "Eco", "Laço", "Aliança", "Pacto", "Abraço", "Confluência", "Uníssono", "Nascente", "Duas Velas", "Trança", "Enlace"],
  passage: ["Ponte", "Travessia", "Fresta", "Soleira", "Estreito", "Vereda", "Véspera", "Bússola", "Janela", "Esquina", "Carta", "Escada"],
  contrast: ["Ímã", "Duelo", "Nó", "Fenda", "Tango", "Colisão", "Maremoto", "Esgrima", "Dois Nortes", "Contraluz", "Vertigem", "Dilema"],
};

const EPITHETS: Record<Ground, string[]> = {
  light: ["entre Luzes", "de Lamparina", "ao Crepúsculo", "de Aurora", "na Penumbra", "de Prata", "ao Luar", "de Fogo-Fátuo"],
  motion: ["a Dois Passos", "de Correnteza", "em Compasso", "de Vento Alto", "na Dança", "sem Relógio", "em Espiral", "de Maré Cheia"],
  weight: ["de Pedra e Ar", "de Terra Firme", "de Raiz", "de Mar Fundo", "de Chumbo", "de Basalto", "sem Gravidade", "de Tronco"],
  grain: ["de Seda", "de Areia Fina", "de Linha Rubra", "de Estopa", "à Flor da Pele", "de Veludo Cru", "de Renda", "de Casca"],
  harmony: ["a Duas Vozes", "de Sino", "em Segunda Voz", "de Cordas", "sem Palavras", "em Contracanto", "em Surdina", "de Assobio"],
  color: ["de Tinta Viva", "de Aquarela", "de Vitral", "de Pigmento", "em Sépia", "de Guache", "de Azulejo", "de Esmalte"],
};

const JITTER = 0.07;
const SONGS = 2;

function bondsOf(first: Essence, second: Essence): Bond[] {
  const bonds: Bond[] = AXES_COMPARED.map((aspect) => ({ aspect, gap: Math.abs(second.axes[aspect] - first.axes[aspect]) / 2, rising: second.axes[aspect] > first.axes[aspect] }));
  if (first.key && second.key) bonds.push({ aspect: "harmony", gap: harmonicDistance(first.key, second.key) * 0.75, rising: true });
  return bonds;
}

export function readSynastry([first, second]: readonly [Essence, Essence], fused: Essence, { kind }: Relation): SymbolicReading {
  const random = seeded(hashString(`sinastria:${fused.seed}`));
  const pick = <T,>(options: readonly T[]): T => options[Math.floor(random() * options.length)];
  const number = angelNumberOf(fused, SONGS);
  const title = (ground: Ground) => `${pick(NOUNS[kind])} ${pick(EPITHETS[ground])}`;

  if (!first.heard || !second.heard) {
    const warmth = Math.abs(first.cover.warmth - second.cover.warmth) / 2;
    const lightness = Math.abs(first.cover.lightness - second.cover.lightness);
    const hues = kind === "convergence" ? HUES.near : warmth > lightness ? HUES.warmth : HUES.lightness;
    return { number, archetype: title("color"), reading: `${pick(hues)} ${pick(VOWS[kind])}` };
  }

  const ranked = bondsOf(first, second)
    .map((bond) => ({ ...bond, order: bond.gap + chanceOf(fused.seed, bond.aspect) * JITTER }))
    .sort((a, b) => a.order - b.order);
  const nearest = ranked[0];
  const farthest = ranked[ranked.length - 1];
  const near = () => pick(NEAR[nearest.aspect]);
  const apart = () => pick(APART[farthest.aspect][farthest.rising ? "rising" : "falling"]);
  const reading = kind === "convergence" ? `${near()} ${pick(VOWS.convergence)}` : kind === "contrast" ? `${apart()} ${pick(VOWS.contrast)}` : `${near()} ${apart()}`;
  return { number, archetype: title((kind === "convergence" ? nearest : farthest).aspect), reading };
}
