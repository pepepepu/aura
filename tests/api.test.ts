import { describe, expect, it } from "vitest";
import { mapItunesTrack, parseIds } from "../api/songs";
import { isAllowedCoverUrl } from "../api/cover";

describe("api/songs", () => {
  it("converte uma faixa do iTunes", () => {
    const song = mapItunesTrack({
      wrapperType: "track",
      kind: "song",
      trackId: 1440857781,
      trackName: "Velha Infância",
      artistName: "Tribalistas",
      collectionName: "Tribalistas",
      artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/Music/x/100x100bb.jpg",
      primaryGenreName: "MPB",
      previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
    });
    expect(song).toEqual({
      id: "1440857781",
      title: "Velha Infância",
      artist: "Tribalistas",
      album: "Tribalistas",
      cover: "https://is1-ssl.mzstatic.com/image/thumb/Music/x/600x600bb.jpg",
      genre: "MPB",
      previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
    });
  });

  it("ignora resultados que não são músicas", () => {
    expect(mapItunesTrack({ wrapperType: "collection", trackId: 1 })).toBeNull();
  });

  it("valida ids", () => {
    expect(parseIds("1,2.abc,3")).toEqual(["1", "2", "3"]);
  });
});

describe("api/cover", () => {
  it("só aceita o CDN da Apple em https", () => {
    expect(isAllowedCoverUrl("https://is1-ssl.mzstatic.com/a.jpg")).toBe(true);
    expect(isAllowedCoverUrl("http://is1-ssl.mzstatic.com/a.jpg")).toBe(false);
    expect(isAllowedCoverUrl("https://evil.com/mzstatic.com.jpg")).toBe(false);
    expect(isAllowedCoverUrl("https://mzstatic.com.evil.com/a.jpg")).toBe(false);
    expect(isAllowedCoverUrl("não é url")).toBe(false);
  });
});
