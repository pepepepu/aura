import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, ColorDot, Cover, PageLayout, PillButton, SongPicker, Text, TextInput } from "../../components";
import { readableTextColor } from "../../core/color";
import { computeCompatibility, type CompatibilityResult } from "../../core/compatibility";
import {
  buildCompatibilityQuery,
  parseCompatibilityParams,
  sanitizeName,
  SONGS_PER_PERSON,
  type SharedPerson,
} from "../../core/share";
import type { Song } from "../../core/types";
import { useRotatingTheme } from "../../hooks/useRotatingTheme";
import { coverThumb, getSongPalette, getSongsByIds } from "../../services/music";
import { getSavedName, saveName, shareOrCopy, whatsappLink } from "../../services/share";

const TITLE = "Compatibilidade";

const serif = "Instrument Serif";
const garamond = "EB Garamond";

const urlFor = (query: string) => `${window.location.origin}/compatibilidade?${query}`;

/* ------------------------------------------------------------------ */
/* Escolha das músicas (usada por quem cria e por quem responde)       */
/* ------------------------------------------------------------------ */

interface ChooseStepProps {
  color: string;
  heading: string;
  subheading: string;
  cta: string;
  initialName?: string;
  onDone: (person: SharedPerson) => void;
}

const ChooseStep: React.FC<ChooseStepProps> = ({ color, heading, subheading, cta, initialName = "", onDone }) => {
  const [name, setName] = useState(initialName);
  const [songs, setSongs] = useState<Song[]>([]);
  const cleanName = sanitizeName(name);
  const ready = cleanName.length > 0 && songs.length === SONGS_PER_PERSON;

  const submit = () => {
    if (!ready) return;
    saveName(cleanName);
    onDone({ name: cleanName, ids: songs.map((s) => s.id) });
  };

  return (
    <>
      <Box $width="100%" $alignItems="flex-start" $gap="8px">
        <Text $fontFamily={serif} $fontSize="2.6rem" $lineHeight="1" $color={color}>
          {heading}
        </Text>
        <Text $fontFamily={garamond} $fontSize="1.15rem" $fontStyle="italic" $color={color}>
          {subheading}
        </Text>
      </Box>
      <TextInput
        $color={color}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Seu nome"
        aria-label="Seu nome"
        maxLength={24}
      />
      <SongPicker selected={songs} onChange={setSongs} max={SONGS_PER_PERSON} color={color} />
      <PillButton $color={color} $filled disabled={!ready} onClick={submit}>
        {ready ? cta : `Escolha ${SONGS_PER_PERSON - songs.length} música(s)`}
      </PillButton>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Convite pronto para enviar                                          */
/* ------------------------------------------------------------------ */

const InviteStep: React.FC<{ person: SharedPerson; color: string }> = ({ person, color }) => {
  const [feedback, setFeedback] = useState("");
  const url = urlFor(buildCompatibilityQuery(person));
  const text = `${person.name} escolheu 5 músicas e quer saber se as suas auras combinam. Escolha as suas:`;

  const share = async () => {
    const outcome = await shareOrCopy({ title: "Aura · Compatibilidade", text, url });
    setFeedback(outcome === "copied" ? "Link copiado!" : outcome === "failed" ? "Não deu para compartilhar. Copie o link abaixo." : "");
  };

  return (
    <Box $width="100%" $gap="18px">
      <Text $fontFamily={serif} $fontSize="2.6rem" $lineHeight="1" $textAlign="center" $color={color}>
        Sua aura está pronta para o encontro
      </Text>
      <Text $fontFamily={garamond} $fontSize="1.15rem" $fontStyle="italic" $textAlign="center" $color={color}>
        Envie o convite para quem você quiser. Quando a pessoa escolher as músicas dela, vocês descobrem o quanto
        combinam.
      </Text>
      <Box $flexDirection="row" $gap="10px" $flexWrap="wrap">
        <PillButton $color={color} $filled onClick={share}>
          Compartilhar convite
        </PillButton>
        <PillButton as="a" href={whatsappLink(text, url)} target="_blank" rel="noreferrer" $color={color}>
          Enviar no WhatsApp
        </PillButton>
      </Box>
      {feedback && (
        <Text $fontFamily={garamond} $color={color}>
          {feedback}
        </Text>
      )}
      <TextInput $color={color} readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link do convite" />
    </Box>
  );
};

/* ------------------------------------------------------------------ */
/* Resultado                                                           */
/* ------------------------------------------------------------------ */

type ResultState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; result: CompatibilityResult; songsA: Song[]; songsB: Song[] };

function useCompatibility(a: SharedPerson | null, b: SharedPerson | null): ResultState | null {
  const [state, setState] = useState<ResultState | null>(null);
  const key = a && b ? `${a.ids.join(".")}|${b.ids.join(".")}|${a.name}|${b.name}` : "";

  useEffect(() => {
    if (!a || !b) {
      setState(null);
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });

    (async () => {
      try {
        const songs = await getSongsByIds([...a.ids, ...b.ids]);
        const byId = new Map(songs.map((s) => [s.id, s]));
        const songsA = a.ids.map((id) => byId.get(id)).filter((s): s is Song => Boolean(s));
        const songsB = b.ids.map((id) => byId.get(id)).filter((s): s is Song => Boolean(s));
        if (!songsA.length || !songsB.length) throw new Error("Músicas não encontradas");

        const [palettesA, palettesB] = await Promise.all([
          Promise.all(songsA.map(getSongPalette)),
          Promise.all(songsB.map(getSongPalette)),
        ]);
        const result = computeCompatibility(
          { name: a.name, songs: songsA, palettes: palettesA },
          { name: b.name, songs: songsB, palettes: palettesB }
        );
        if (!cancelled) setState({ status: "done", result, songsA, songsB });
      } catch (error) {
        console.error("Compatibilidade:", error);
        if (!cancelled) setState({ status: "error" });
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}

const AuraRow: React.FC<{ name: string; colors: string[]; color: string }> = ({ name, colors, color }) => (
  <Box $flexDirection="row" $justifyContent="space-between" $width="100%" $gap="12px">
    <Text $fontFamily={serif} $fontSize="1.3rem" $color={color}>
      {name}
    </Text>
    <Box $flexDirection="row" $gap="6px">
      {colors.map((c, i) => (
        <ColorDot key={`${c}-${i}`} $color={c} $size={24} title={c} />
      ))}
    </Box>
  </Box>
);

const Insight: React.FC<{ label: string; color: string; children: React.ReactNode }> = ({ label, color, children }) => (
  <Box $width="100%" $alignItems="flex-start" $gap="4px">
    <Text $fontFamily={garamond} $fontSize="0.95rem" $fontStyle="italic" $color={color}>
      {label}
    </Text>
    {children}
  </Box>
);

const ResultView: React.FC<{
  a: SharedPerson;
  b: SharedPerson;
  result: CompatibilityResult;
  color: string;
}> = ({ a, b, result, color }) => {
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState("");
  const shareText = `${a.name} e ${b.name} têm ${result.score}% de compatibilidade musical no Aura: "${result.tier.title}". Descubra a sua:`;

  const share = async () => {
    const outcome = await shareOrCopy({ title: "Aura · Compatibilidade", text: shareText, url: window.location.href });
    setFeedback(outcome === "copied" ? "Link copiado!" : "");
  };

  const pair = result.bestPair;

  return (
    <Box $width="100%" $gap="26px">
      <Box $gap="4px">
        <Text $fontFamily={garamond} $fontSize="1.2rem" $fontStyle="italic" $color={color}>
          {a.name} & {b.name}
        </Text>
        <Text $fontFamily={serif} $fontSize="6.5rem" $lineHeight="1" $color={color} aria-label={`${result.score} por cento`}>
          {result.score}%
        </Text>
        <Text $fontFamily={serif} $fontSize="2rem" $textAlign="center" $color={color}>
          {result.tier.title}
        </Text>
        <Text $fontFamily={garamond} $fontSize="1.15rem" $textAlign="center" $color={color} $lineHeight="1.35">
          {result.tier.text}
        </Text>
      </Box>

      <Box $width="100%" $gap="10px">
        <AuraRow name={a.name} colors={result.auraA} color={color} />
        <AuraRow name={b.name} colors={result.auraB} color={color} />
        <AuraRow name="Vocês" colors={result.blended} color={color} />
      </Box>

      {pair && (
        <Insight label="O ponto de encontro: as duas músicas que vibram na mesma cor" color={color}>
          <Box $flexDirection="row" $gap="12px" $width="100%" $justifyContent="flex-start">
            <Cover src={coverThumb(pair.a.cover, 200)} alt={`Capa de ${pair.a.title}`} $size={64} />
            <Cover src={coverThumb(pair.b.cover, 200)} alt={`Capa de ${pair.b.title}`} $size={64} />
            <Box $alignItems="flex-start" $flex={1}>
              <Text $fontFamily={serif} $fontSize="1.1rem" $color={color}>
                {pair.a.title} · {pair.b.title}
              </Text>
              <Text $fontFamily={garamond} $fontStyle="italic" $color={color}>
                {pair.a.artist} e {pair.b.artist}
              </Text>
            </Box>
          </Box>
        </Insight>
      )}

      <Insight label="Gêneros que vocês dividem" color={color}>
        <Text $fontFamily={serif} $fontSize="1.3rem" $color={color}>
          {result.sharedGenres.length ? result.sharedGenres.join(", ") : "Nenhum, cada uma traz um mundo novo"}
        </Text>
      </Insight>

      {result.sharedArtists.length > 0 && (
        <Insight label="Artistas em comum" color={color}>
          <Text $fontFamily={serif} $fontSize="1.3rem" $color={color}>
            {result.sharedArtists.join(", ")}
          </Text>
        </Insight>
      )}

      <Box $width="100%" $gap="10px">
        <PillButton $color={color} $filled onClick={share}>
          Compartilhar resultado
        </PillButton>
        <PillButton as="a" href={whatsappLink(shareText, window.location.href)} target="_blank" rel="noreferrer" $color={color}>
          Enviar no WhatsApp
        </PillButton>
        <PillButton $color={color} onClick={() => navigate(`/compatibilidade?${buildCompatibilityQuery(b)}`, { replace: false })}>
          Testar as músicas de {b.name} com outra pessoa
        </PillButton>
        {feedback && (
          <Text $fontFamily={garamond} $color={color}>
            {feedback}
          </Text>
        )}
      </Box>
    </Box>
  );
};

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

const Compatibilidade: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { a, b } = useMemo(() => parseCompatibilityParams(location.search), [location.search]);
  const [createdInvite, setCreatedInvite] = useState<SharedPerson | null>(null);
  const state = useCompatibility(a, b);
  const theme = useRotatingTheme();

  // Ao trocar de etapa (novo link), volta ao estado inicial.
  useEffect(() => setCreatedInvite(null), [location.search]);

  const done = state?.status === "done" ? state : null;
  const backgroundColor = done ? done.result.blendedBackground : theme.backgroundColor;
  const colors = done ? [...done.result.blended, ...done.result.auraA.slice(0, 1)] : theme.colors;
  const color = done ? readableTextColor(backgroundColor) : "#141414";

  let content: React.ReactNode;
  if (a && b) {
    if (!state || state.status === "loading") {
      content = (
        <Text $fontFamily={serif} $fontSize="2rem" $textAlign="center" $color={color} $margin="30vh 0 0 0">
          Misturando as auras de {a.name} e {b.name}...
        </Text>
      );
    } else if (state.status === "error") {
      content = (
        <Box $gap="16px" $margin="25vh 0 0 0">
          <Text $fontFamily={serif} $fontSize="1.8rem" $textAlign="center" $color={color}>
            Houve uma interferência cósmica e não conseguimos ler essas músicas.
          </Text>
          <PillButton $color={color} onClick={() => window.location.reload()}>
            Tentar de novo
          </PillButton>
        </Box>
      );
    } else {
      content = <ResultView a={a} b={b} result={state.result} color={color} />;
    }
  } else if (a) {
    content = (
      <ChooseStep
        color={color}
        heading={`${a.name} te chamou para um encontro de auras`}
        subheading="Escolha 5 músicas que são a sua cara. As cores das capas e os gêneros vão dizer o quanto vocês combinam."
        cta="Revelar nossa compatibilidade"
        initialName={getSavedName() === a.name ? "" : getSavedName()}
        onDone={(person) => navigate(`/compatibilidade?${buildCompatibilityQuery(a, person)}`)}
      />
    );
  } else if (createdInvite) {
    content = <InviteStep person={createdInvite} color={color} />;
  } else {
    content = (
      <ChooseStep
        color={color}
        heading="As suas músicas combinam?"
        subheading="Escolha 5 músicas que são a sua cara e mande o convite para alguém. O Aura lê as cores das capas e os gêneros para revelar a compatibilidade de vocês."
        cta="Gerar meu convite"
        initialName={getSavedName()}
        onDone={setCreatedInvite}
      />
    );
  }

  return (
    <PageLayout title={TITLE} colors={colors} backgroundColor={backgroundColor} textColor={color}>
      {content}
    </PageLayout>
  );
};

export default Compatibilidade;
