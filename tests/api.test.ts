import { describe, expect, it } from "vitest";
import { mapItunesAlbum, mapItunesTrack, parseIds } from "../api/songs";
import { isAllowedCoverUrl } from "../api/cover";
import { pickRecord, toPayload } from "../api/lyrics";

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
      trackTimeMillis: 250440,
      collectionId: 1440857705,
      trackNumber: 3,
    });
    expect(song).toEqual({
      id: "1440857781",
      title: "Velha Infância",
      artist: "Tribalistas",
      album: "Tribalistas",
      cover: "https://is1-ssl.mzstatic.com/image/thumb/Music/x/600x600bb.jpg",
      genre: "MPB",
      previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
      durationMs: 250440,
      albumId: "1440857705",
      track: 3,
      disc: 1,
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

describe("api/lyrics", () => {
  const synced = "[00:10.00] a\n[00:12.00] b";
  it("prefere letra sincronizada com duração próxima", () => {
    const record = pickRecord(
      [
        { id: 1, duration: 300, syncedLyrics: synced },
        { id: 2, duration: 251, syncedLyrics: null },
        { id: 3, duration: 250, syncedLyrics: synced },
      ],
      251,
    );
    expect(record?.id).toBe(3);
  });

  it("descarta durações muito diferentes", () => {
    expect(pickRecord([{ id: 1, duration: 200, syncedLyrics: synced }], 251)).toBeNull();
  });

  it("monta a resposta enxuta", () => {
    expect(toPayload(null)).toEqual({ found: false, instrumental: false, duration: null, synced: null });
    expect(toPayload({ duration: 250, syncedLyrics: synced })).toEqual({ found: true, instrumental: false, duration: 250, synced });
  });
});

describe("api/songs álbum", () => {
  it("lê o registro do álbum", () => {
    expect(
      mapItunesAlbum({ wrapperType: "collection", collectionId: 9, artistName: "A", collectionName: "B", artworkUrl100: "https://x/100x100bb.jpg" }),
    ).toEqual({ id: "9", title: "B", artist: "A", cover: "https://x/600x600bb.jpg" });
    expect(mapItunesAlbum({ wrapperType: "track", kind: "song", trackId: 1 })).toBeNull();
  });
});
