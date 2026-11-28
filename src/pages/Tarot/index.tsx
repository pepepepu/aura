import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import styled, { keyframes } from "styled-components";
import { AuraBG, Box, Cover, GrainOverlay, PageLayout, PillButton, SVG, Text, TextInput } from "../../components";
import { readableTextColor } from "../../core/color";
import { drawDailyCard, localDateKey } from "../../core/tarot";
import { sanitizeName } from "../../core/share";
import type { Song } from "../../core/types";
import { coverThumb, searchSongs } from "../../services/music";
import { getSavedName, saveName, shareOrCopy } from "../../services/share";
import AuraSymbol from "../../assets/svg/aura.svg?react";

const serif = "Instrument Serif";
const garamond = "EB Garamond";

const magicGlow = keyframes`
  0% { opacity: 0.8; transform: scale(1.0); }
  50% { opacity: 1; transform: scale(1.4); }
  100% { opacity: 0.8; transform: scale(1.0); }
`;

const CardWrapper = styled.button<{ $glowColor: string }>`
  position: relative;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  perspective: 1000px;

  &::before {
    content: "";
    position: absolute;
    inset: -15px;
    background: radial-gradient(circle, ${({ $glowColor }) => $glowColor} 0%, transparent 70%);
    filter: blur(50px);
    z-index: -1;
    animation: ${magicGlow} 5s infinite ease-in-out;
  }

  @media (prefers-reduced-motion: reduce) {
    &::before {
      animation: none;
    }
  }
`;

const faceStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  backfaceVisibility: "hidden",
  display: "flex",
};

/** A música sugerida pela carta, buscada no catálogo para mostrar capa e prévia. */
function useCardSong(title: string, artist: string, enabled: boolean): Song | null {
  const [song, setSong] = useState<Song | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    searchSongs(`${title} ${artist}`, controller.signal)
      .then((songs) => {
        const normalizedArtist = artist.toLowerCase();
        setSong(songs.find((s) => s.artist.toLowerCase().includes(normalizedArtist)) ?? songs[0] ?? null);
      })
      .catch(() => setSong(null));
    return () => controller.abort();
  }, [title, artist, enabled]);
  return song;
}

const SongOfTheDay: React.FC<{ title: string; artist: string; color: string }> = ({ title, artist, color }) => {
  const song = useCardSong(title, artist, true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = () => {
    if (!song?.previewUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(song.previewUrl);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const query = encodeURIComponent(`${title} ${artist}`);

  return (
    <Box $width="100%" $alignItems="flex-start" $gap="10px">
      <Text $fontFamily={garamond} $fontStyle="italic" $color={color}>
        A música que a carta escolheu para o seu dia
      </Text>
      <Box $flexDirection="row" $gap="14px" $width="100%" $justifyContent="flex-start">
        {song && <Cover src={coverThumb(song.cover, 200)} alt={`Capa de ${title}`} $size={72} />}
        <Box $alignItems="flex-start" $flex={1}>
          <Text $fontFamily={serif} $fontSize="1.5rem" $lineHeight="1.1" $color={color}>
            {title}
          </Text>
          <Text $fontFamily={garamond} $fontStyle="italic" $color={color}>
            {artist}
          </Text>
        </Box>
      </Box>
      <Box $flexDirection="row" $gap="10px" $flexWrap="wrap" $justifyContent="flex-start">
        {song?.previewUrl && (
          <PillButton $color={color} $filled onClick={toggle}>
            {playing ? "Pausar" : "Ouvir um trecho"}
          </PillButton>
        )}
        <PillButton as="a" href={`https://open.spotify.com/search/${query}`} target="_blank" rel="noreferrer" $color={color}>
          Spotify
        </PillButton>
        <PillButton as="a" href={`https://music.youtube.com/search?q=${query}`} target="_blank" rel="noreferrer" $color={color}>
          YouTube Music
        </PillButton>
      </Box>
    </Box>
  );
};

const AskName: React.FC<{ onDone: (name: string) => void; color: string }> = ({ onDone, color }) => {
  const [name, setName] = useState("");
  const clean = sanitizeName(name);
  return (
    <Box $width="100%" $gap="18px" $margin="18vh 0 0 0">
      <Text $fontFamily={serif} $fontSize="2.6rem" $lineHeight="1" $textAlign="center" $color={color}>
        Os arcanos querem saber seu nome
      </Text>
      <Text $fontFamily={garamond} $fontSize="1.15rem" $fontStyle="italic" $textAlign="center" $color={color}>
        Cada pessoa recebe uma carta por dia, com uma cor e uma música para guiar a sua energia.
      </Text>
      <form
        style={{ width: "100%", display: "flex", flexDirection: "column", gap: 14, alignItems: "center" }}
        onSubmit={(e) => {
          e.preventDefault();
          if (clean) onDone(clean);
        }}
      >
        <TextInput $color={color} value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" aria-label="Seu nome" maxLength={24} />
        <PillButton $color={color} $filled type="submit" disabled={!clean} style={{ color: "#1c1630" }}>
          Tirar minha carta
        </PillButton>
      </form>
    </Box>
  );
};

const Tarot: React.FC = () => {
  const [name, setName] = useState(getSavedName);
  const [isRevealed, setIsRevealed] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [feedback, setFeedback] = useState("");
  const today = localDateKey();
  const card = useMemo(() => (name ? drawDailyCard(name, today) : null), [name, today]);

  const palette = card?.colorPalette ?? ["#DF8FEE", "#E773B8", "#EB8079", "#EE9965", "#EFAD57"];
  const backgroundColor = isRevealed ? palette[0] : "#1c1630";
  const color = readableTextColor(backgroundColor);

  const chooseName = (value: string) => {
    saveName(value);
    setName(value);
  };

  const share = async () => {
    if (!card) return;
    const outcome = await shareOrCopy({
      title: "Aura · Tarot do dia",
      text: `Minha carta de hoje no Aura é ${card.card}, e a música do dia é "${card.song.title}" (${card.song.artist}). Tire a sua:`,
      url: `${window.location.origin}/tarot`,
    });
    setFeedback(outcome === "copied" ? "Link copiado!" : "");
  };

  return (
    <PageLayout title="Tarot do dia" colors={palette.slice(1)} backgroundColor={backgroundColor} textColor={color}>
      {!card ? (
        <AskName onDone={chooseName} color={color} />
      ) : (
        <Box $width="100%" $gap="26px">
          <Text $fontFamily={garamond} $fontSize="1.15rem" $fontStyle="italic" $textAlign="center" $color={color}>
            {isRevealed ? `A carta de ${name} para hoje` : `${name}, sua carta de hoje aguarda. Toque para revelar.`}
          </Text>

          <CardWrapper $glowColor={isRevealed ? palette[2] ?? color : "#cdb4ff"} onClick={() => setIsRevealed(true)} aria-label="Revelar carta">
            <motion.div
              style={{ width: 210, height: 315, position: "relative", transformStyle: "preserve-3d" }}
              animate={{ rotateY: isRevealed ? 180 : 0 }}
              transition={{ duration: 0.8, ease: "easeInOut" }}
              onAnimationComplete={() => isRevealed && setShowDetails(true)}
            >
              <div style={faceStyle}>
                <Box $width="100%" $height="100%" $background="#f5f2ea" $padding="10px" $border="2px solid #f5f2ea">
                  <GrainOverlay opacity={0.3} />
                  <Box $width="100%" $height="100%" $border="1px solid #1c1630" $overflow="hidden">
                    <SVG $width="200px" $color="#1c1630">
                      <AuraSymbol />
                    </SVG>
                  </Box>
                </Box>
              </div>
              <div style={{ ...faceStyle, transform: "rotateY(180deg) translateZ(1px)" }}>
                <Box $width="100%" $height="100%" $border={`2px solid ${color}`}>
                  <AuraBG width="100%" height="100%" colors={palette.slice(1)} backgroundColor={palette[0]} interactive={false} grainy>
                    <Box $width="100%" $height="100%" $justifyContent="space-between">
                      <Box $width="100%" $padding="20px">
                        <Text $fontFamily={serif} $fontSize="1.1rem" $color={color}>
                          {card.number}
                        </Text>
                      </Box>
                      <Box $width="100%" $padding="10px" $background={color}>
                        <Text $fontFamily={serif} $fontStyle="italic" $color={backgroundColor}>
                          {card.card_en}
                        </Text>
                      </Box>
                    </Box>
                  </AuraBG>
                </Box>
              </div>
            </motion.div>
          </CardWrapper>

          <AnimatePresence>
            {showDetails && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 1, ease: "easeOut" }}
                style={{ width: "100%", display: "flex", flexDirection: "column", gap: 24, alignItems: "center" }}
              >
                <Box $gap="8px">
                  <Text $fontFamily={serif} $fontSize="2.8rem" $lineHeight="1" $textAlign="center" $color={color}>
                    {card.card}
                  </Text>
                  <Text $fontFamily={garamond} $fontSize="1.15rem" $textAlign="center" $lineHeight="1.35" $color={color}>
                    {card.meaning}
                  </Text>
                </Box>

                <SongOfTheDay title={card.song.title} artist={card.song.artist} color={color} />

                <Box $gap="10px" $width="100%">
                  <PillButton $color={color} onClick={share}>
                    Compartilhar minha carta
                  </PillButton>
                  {feedback && (
                    <Text $fontFamily={garamond} $color={color}>
                      {feedback}
                    </Text>
                  )}
                  <Text $fontFamily={garamond} $fontStyle="italic" $textAlign="center" $color={color}>
                    Uma nova carta te espera amanhã.
                  </Text>
                  <PillButton
                    $color={color}
                    style={{ border: "none", fontSize: "0.95rem", textDecoration: "underline" }}
                    onClick={() => {
                      setName("");
                      setIsRevealed(false);
                      setShowDetails(false);
                    }}
                  >
                    Não é {name}? Trocar nome
                  </PillButton>
                </Box>
              </motion.div>
            )}
          </AnimatePresence>
        </Box>
      )}
    </PageLayout>
  );
};

export default Tarot;
