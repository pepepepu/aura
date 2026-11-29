import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Box,
  ColorDot,
  Column,
  Cover,
  PageLayout,
  PillButton,
  SongPicker,
  Text,
  TextInput,
} from "../../components";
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
const font = "Instrument Serif";
const INK = "#141414";

const urlFor = (query: string) => `${window.location.origin}/compatibilidade?${query}`;

const Heading: React.FC<{ children: React.ReactNode; center?: boolean }> = ({ children, center }) => (
  <Text $fontFamily={font} $fontSize={{ base: "2.2rem", lg: "2.8rem" }} $fontWeight="500" $lineHeight="1.05" $letterSpacing="-1px" $textAlign={center ? "center" : "left"} $color={INK}>
    {children}
  </Text>
);

const Body: React.FC<{ children: React.ReactNode; center?: boolean; size?: string }> = ({ children, center, size }) => (
  <Text $fontFamily={font} $fontSize={size ?? "1.2rem"} $lineHeight="1.4" $textAlign={center ? "center" : "left"} $color={INK}>
    {children}
  </Text>
);

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text $fontFamily={font} $fontSize="0.95rem" $letterSpacing="0.5px" $color={INK} style={{ textTransform: "uppercase", opacity: 0.7 }}>
    {children}
  </Text>
);

/* ------------------------------------------------------------------ */
/* Escolha das músicas (usada por quem cria e por quem responde)       */
/* ------------------------------------------------------------------ */

interface ChooseStepProps {
  heading: string;
  subheading: string;
  cta: string;
  initialName?: string;
  onDone: (person: SharedPerson) => void;
}

const ChooseStep: React.FC<ChooseStepProps> = ({ heading, subheading, cta, initialName = "", onDone }) => {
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
      <Column>
        <Heading>{heading}</Heading>
        <Body>{subheading}</Body>
      </Column>
      <Column>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" aria-label="Seu nome" maxLength={24} />
        <SongPicker selected={songs} onChange={setSongs} max={SONGS_PER_PERSON} color={INK} />
        <PillButton disabled={!ready} onClick={submit}>
          {ready ? cta : `Escolha ${SONGS_PER_PERSON - songs.length} música(s)`}
        </PillButton>
      </Column>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Convite pronto para enviar                                          */
/* ------------------------------------------------------------------ */

const InviteStep: React.FC<{ person: SharedPerson }> = ({ person }) => {
  const [feedback, setFeedback] = useState("");
  const url = urlFor(buildCompatibilityQuery(person));
  const text = `${person.name} escolheu 5 músicas e quer saber se as suas auras combinam. Escolha as suas:`;

  const share = async () => {
    const outcome = await shareOrCopy({ title: "Aura · Compatibilidade", text, url });
    setFeedback(outcome === "copied" ? "Link copiado!" : outcome === "failed" ? "Não deu para compartilhar. Copie o link ao lado." : "");
  };

  return (
    <>
      <Column>
        <Heading>Sua aura está pronta para o encontro</Heading>
        <Body>Envie o convite. Quando a pessoa escolher as músicas dela, vocês descobrem o quanto combinam.</Body>
      </Column>
      <Column>
        <Box $flexDirection="row" $gap="10px" $flexWrap="wrap" $justifyContent="flex-start">
          <PillButton onClick={share}>Compartilhar convite</PillButton>
          <PillButton as="a" href={whatsappLink(text, url)} target="_blank" rel="noreferrer">
            Enviar no WhatsApp
          </PillButton>
        </Box>
        <TextInput readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link do convite" />
        {feedback && <Body>{feedback}</Body>}
      </Column>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Resultado                                                           */
/* ------------------------------------------------------------------ */

type ResultState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; result: CompatibilityResult };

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
        if (!cancelled) setState({ status: "done", result });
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

const AuraRow: React.FC<{ name: string; colors: string[] }> = ({ name, colors }) => (
  <Box $flexDirection="row" $justifyContent="space-between" $width="100%" $gap="12px">
    <Body size="1.25rem">{name}</Body>
    <Box $flexDirection="row" $gap="6px">
      {colors.map((c, i) => (
        <ColorDot key={`${c}-${i}`} $color={c} $size={24} title={c} />
      ))}
    </Box>
  </Box>
);

const ResultView: React.FC<{ a: SharedPerson; b: SharedPerson; result: CompatibilityResult }> = ({ a, b, result }) => {
  const navigate = useNavigate();
  const [feedback, setFeedback] = useState("");
  const shareText = `${a.name} e ${b.name} têm ${result.score}% de compatibilidade musical no Aura: "${result.tier.title}". Descubra a sua:`;
  const pair = result.bestPair;

  const share = async () => {
    const outcome = await shareOrCopy({ title: "Aura · Compatibilidade", text: shareText, url: window.location.href });
    setFeedback(outcome === "copied" ? "Link copiado!" : "");
  };

  return (
    <>
      <Column $align="center">
        <Body center>
          {a.name} & {b.name}
        </Body>
        <Text $fontFamily={font} $fontSize={{ base: "6rem", lg: "7.5rem" }} $fontWeight="500" $letterSpacing="-2px" $lineHeight="1" $color={INK} aria-label={`${result.score} por cento`}>
          {result.score}%
        </Text>
        <Heading center>{result.tier.title}</Heading>
        <Body center>{result.tier.text}</Body>
      </Column>

      <Column>
        <Label>As auras</Label>
        <Box $width="100%" $gap="10px">
          <AuraRow name={a.name} colors={result.auraA} />
          <AuraRow name={b.name} colors={result.auraB} />
          <AuraRow name="Vocês" colors={result.blended} />
        </Box>
        {pair && (
          <>
            <Label>O ponto de encontro</Label>
            <Box $flexDirection="row" $gap="12px" $width="100%" $justifyContent="flex-start">
              <Cover src={coverThumb(pair.a.cover, 200)} alt={`Capa de ${pair.a.title}`} $size={64} />
              <Cover src={coverThumb(pair.b.cover, 200)} alt={`Capa de ${pair.b.title}`} $size={64} />
              <Box $alignItems="flex-start" $flex={1}>
                <Body>
                  {pair.a.title} · {pair.b.title}
                </Body>
                <Body size="1.05rem">
                  {pair.a.artist} e {pair.b.artist}
                </Body>
              </Box>
            </Box>
          </>
        )}
      </Column>

      <Column>
        <Label>Gêneros em comum</Label>
        <Body size="1.35rem">{result.sharedGenres.length ? result.sharedGenres.join(", ") : "Nenhum, cada um traz um mundo novo"}</Body>
        {result.sharedArtists.length > 0 && (
          <>
            <Label>Artistas em comum</Label>
            <Body size="1.35rem">{result.sharedArtists.join(", ")}</Body>
          </>
        )}
        <Box $gap="10px" $alignItems="flex-start" $margin="8px 0 0 0">
          <PillButton onClick={share}>Compartilhar resultado</PillButton>
          <PillButton as="a" href={whatsappLink(shareText, window.location.href)} target="_blank" rel="noreferrer">
            Enviar no WhatsApp
          </PillButton>
          <PillButton onClick={() => navigate(`/compatibilidade?${buildCompatibilityQuery(b)}`)}>
            Testar as músicas de {b.name} com outra pessoa
          </PillButton>
          {feedback && <Body>{feedback}</Body>}
        </Box>
      </Column>
    </>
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
  const colors = done ? [...done.result.blended, done.result.auraA[0] ?? backgroundColor] : theme.colors;

  let content: React.ReactNode;
  let stepKey: string;
  if (a && b) {
    stepKey = `resultado-${state?.status ?? "loading"}`;
    if (!state || state.status === "loading") {
      content = (
        <Column $align="center">
          <Heading center>
            Misturando as auras de {a.name} e {b.name}...
          </Heading>
        </Column>
      );
    } else if (state.status === "error") {
      content = (
        <Column $align="center">
          <Heading center>Houve uma interferência cósmica e não conseguimos ler essas músicas.</Heading>
          <PillButton onClick={() => window.location.reload()}>Tentar de novo</PillButton>
        </Column>
      );
    } else {
      content = <ResultView a={a} b={b} result={state.result} />;
    }
  } else if (a) {
    stepKey = "responder";
    content = (
      <ChooseStep
        heading={`${a.name} te chamou para um encontro de auras`}
        subheading="Escolha 5 músicas que são a sua cara."
        cta="Revelar nossa compatibilidade"
        initialName={getSavedName() === a.name ? "" : getSavedName()}
        onDone={(person) => navigate(`/compatibilidade?${buildCompatibilityQuery(a, person)}`)}
      />
    );
  } else if (createdInvite) {
    stepKey = "convite";
    content = <InviteStep person={createdInvite} />;
  } else {
    stepKey = "criar";
    content = (
      <ChooseStep
        heading="As suas músicas combinam?"
        subheading="Escolha 5 músicas que são a sua cara e mande o convite para alguém."
        cta="Gerar meu convite"
        initialName={getSavedName()}
        onDone={setCreatedInvite}
      />
    );
  }

  return (
    <PageLayout title={TITLE} colors={colors} backgroundColor={backgroundColor} textColor={INK} stepKey={stepKey}>
      {content}
    </PageLayout>
  );
};

export default Compatibilidade;
