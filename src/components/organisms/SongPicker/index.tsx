import React, { useEffect, useState } from "react";
import styled from "styled-components";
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
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: none;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.22);
  backdrop-filter: blur(10px);
  color: ${({ $color }) => $color};
  text-align: left;
  cursor: pointer;
  font-family: "EB Garamond", serif;

  &:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.38);
  }

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const SongText: React.FC<{ song: Song; color: string }> = ({ song, color }) => (
  <Box $alignItems="flex-start" $flex={1} $overflow="hidden">
    <Text $fontFamily="Instrument Serif" $fontSize="1.15rem" $color={color} $lineHeight="1.1">
      {song.title}
    </Text>
    <Text $fontFamily="EB Garamond" $fontSize="0.95rem" $fontStyle="italic" $color={color}>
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
          {selected.map((song, i) => (
            <li key={song.id}>
              <Row $color={color} type="button" onClick={() => remove(song.id)} aria-label={`Remover ${song.title}`}>
                <Text $fontFamily="Instrument Serif" $fontSize="1.1rem" $color={color}>
                  {i + 1}
                </Text>
                <Cover src={coverThumb(song.cover)} alt="" $size={44} />
                <SongText song={song} color={color} />
                <Text $fontFamily="EB Garamond" $fontSize="1.3rem" $color={color} aria-hidden>
                  ×
                </Text>
              </Row>
            </li>
          ))}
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
            <Text $fontFamily="EB Garamond" $fontStyle="italic" $color={color}>
              Procurando nas estrelas...
            </Text>
          )}
          {status === "error" && (
            <Text $fontFamily="EB Garamond" $fontStyle="italic" $color={color}>
              A busca falhou. Tente de novo em instantes.
            </Text>
          )}
          {results.length > 0 && (
            <List aria-label="Resultados da busca">
              {results.map((song) => {
                const alreadyPicked = selected.some((s) => s.id === song.id);
                return (
                  <li key={song.id}>
                    <Row $color={color} type="button" disabled={alreadyPicked} onClick={() => add(song)}>
                      <Cover src={coverThumb(song.cover)} alt="" $size={44} />
                      <SongText song={song} color={color} />
                    </Row>
                  </li>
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
