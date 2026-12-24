import { paintGrain } from "../core/auraRender";

const FILM_TILE = 256;
let film: string | null = null;

export function filmTexture(): string {
  if (film !== null) return film;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FILM_TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return (film = "none");
  const tile = ctx.createImageData(FILM_TILE, FILM_TILE);
  const other = new Uint8ClampedArray(tile.data.length);
  paintGrain(tile.data, FILM_TILE, false);
  paintGrain(other, FILM_TILE, true);
  for (let i = 0; i < other.length; i += 4) {
    if (tile.data[i] !== 255) continue;
    tile.data[i] = tile.data[i + 1] = tile.data[i + 2] = other[i];
    tile.data[i + 3] = other[i + 3];
  }
  ctx.putImageData(tile, 0, 0);
  film = `url(${canvas.toDataURL()})`;
  canvas.width = canvas.height = 0;
  return film;
}
