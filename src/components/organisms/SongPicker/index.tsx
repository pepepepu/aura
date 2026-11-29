import React, { useEffect, useState } from "react";
import styled from "styled-components";
import { AnimatePresence, motion } from "motion/react";
import type { Song } from "../../../core/types";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { coverThumb, searchSongs } from "../../../services/music";
import { Box, Text } from "../../atoms";
import { Cover, TextInput } from "../../molecules/Form";

interface SongPickerProps {
  selected: Song[];
  onChange: (songs: Song[]) => void;
  max: number;
  color: string;
}

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Row = styled.button<{ $color: string }>`
  box-sizing: border-box;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 0;
  border: none;
  border-bottom: 1px solid rgba(20, 20, 20, 0.2);
  background: transparent;
  color: ${({ $color }) => $color};
  text-align: left;
  cursor: pointer;
  font-family: "Instrument Serif", serif;

  &:disabled {
    opacity: 0.4;
    cursor: default;
  }
`;

/** No desktop a tela não rola, então a lista de resultados é curta. */
const MAX_RESULTS = 4;

const SongText: React.FC<{ song: Song; color: string }> = ({ song, color }) => (
  <Box $alignItems="flex-start" $flex={1} $overflow="hidden">
    <Text $fontFamily="Instrument Serif" $fontSize="1.2rem" $color={color} $lineHeight="1.1">
      {song.title}
    </Text>
    <Text $fontFamily="Instrument Serif" $fontSize="1.05rem" $color={color}>
      {song.artist}
    </Text>
  </Box>
);

/** Busca e seleção de músicas, com limite de quantidade. */
const SongPicker: React.FC<SongPickerProps> = ({ selected, onChange, max, color }) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Song[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const debouncedQuery = useDebouncedValue(query.trim());
  const isFull = selected.length >= max;

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    searchSongs(debouncedQuery, controller.signal)
      .then((songs) => {
        setResults(songs);
        setStatus("idle");
      })
      .catch((error: unknown) => {
        if ((error as DOMException)?.name !== "AbortError") setStatus("error");
      });
    return () => controller.abort();
  }, [debouncedQuery]);

  const add = (song: Song) => {
    if (isFull || selected.some((s) => s.id === song.id)) return;
    onChange([...selected, song]);
    setQuery("");
    setResults([]);
  };

  const remove = (id: string) => onChange(selected.filter((s) => s.id !== id));

  return (
    <Box $width="100%" $gap="14px">
      {selected.length > 0 && (
        <List aria-label="Músicas escolhidas">
          <AnimatePresence initial={false}>
            {selected.map((song, i) => (
              <motion.li
                key={song.id}
                layout
                initial={{ opacity: 0, filter: "blur(8px)" }}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, filter: "blur(8px)" }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                <Row $color={color} type="button" onClick={() => remove(song.id)} aria-label={`Remover ${song.title}`}>
                  <Text $fontFamily="Instrument Serif" $fontSize="1.1rem" $color={color} style={{ width: 16, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                    {i + 1}
                  </Text>
                  <Cover src={coverThumb(song.cover)} alt="" $size={40} />
                  <SongText song={song} color={color} />
                  <Text $fontFamily="Instrument Serif" $fontSize="1.3rem" $color={color} aria-hidden>
                    ×
                  </Text>
                </Row>
              </motion.li>
            ))}
          </AnimatePresence>
        </List>
      )}

      {!isFull && (
        <>
          <TextInput
            $color={color}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Busque a música ${selected.length + 1} de ${max}...`}
            aria-label="Buscar música"
          />
          {status === "loading" && (
            <Text $fontFamily="Instrument Serif" $fontStyle="italic" $color={color}>
              Procurando nas estrelas...
            </Text>
          )}
          {status === "error" && (
            <Text $fontFamily="Instrument Serif" $fontStyle="italic" $color={color}>
              A busca falhou. Tente de novo em instantes.
            </Text>
          )}
          {results.length > 0 && (
            <List aria-label="Resultados da busca">
              {results.slice(0, MAX_RESULTS).map((song) => {
                const alreadyPicked = selected.some((s) => s.id === song.id);
                return (
                  <motion.li
                    key={song.id}
                    initial={{ opacity: 0, filter: "blur(8px)" }}
                    animate={{ opacity: 1, filter: "blur(0px)" }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <Row $color={color} type="button" disabled={alreadyPicked} onClick={() => add(song)}>
                      <Cover src={coverThumb(song.cover)} alt="" $size={40} />
                      <SongText song={song} color={color} />
                    </Row>
                  </motion.li>
                );
              })}
            </List>
          )}
        </>
      )}
    </Box>
  );
};

export default SongPicker;
