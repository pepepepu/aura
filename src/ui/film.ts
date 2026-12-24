import { paintFilm } from "../core/auraRender";

const FILM_TILE = 256;
let film: string | null = null;

export function filmTexture(): string {
  if (film !== null) return film;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FILM_TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return (film = "none");
  const tile = ctx.createImageData(FILM_TILE, FILM_TILE);
  paintFilm(tile.data, FILM_TILE);
  ctx.putImageData(tile, 0, 0);
  film = `url(${canvas.toDataURL()})`;
  canvas.width = canvas.height = 0;
  return film;
}
