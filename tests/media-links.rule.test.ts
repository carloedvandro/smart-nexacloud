import { describe, expect, it, vi } from "vitest";
import { resolveStableMediaLinks, type MediaLinkCache } from "../src/lib/whatsapp/stable-media-links";

describe("recuperação de mídia sem interromper reprodução", () => {
  it("após 45 segundos busca só a figurinha ausente e mantém áudio e vídeo", async () => {
    const cache: MediaLinkCache = {};
    let request = 0;
    const fetchLinks = vi.fn(async (paths: string[]): Promise<Record<string, string>> => {
      request += 1;
      return Object.fromEntries(paths.filter((path) => path !== "sticker").map((path) => [path, `${path}-${request}`]));
    });
    const first = await resolveStableMediaLinks(["audio", "video", "sticker"], cache, fetchLinks, 0);
    const retry = await resolveStableMediaLinks(["audio", "video", "sticker"], cache, fetchLinks, 45_000);
    expect(fetchLinks.mock.calls[1]?.[0]).toEqual(["sticker"]);
    expect(first["audio"]).toBe("audio-1");
    expect(retry["audio"]).toBe("audio-1");
    expect(retry["video"]).toBe("video-1");
  });

  it("renova links após 30 minutos sem perder o mecanismo de expiração", async () => {
    const cache: MediaLinkCache = {};
    let request = 0;
    const fetchLinks = vi.fn(async () => ({ audio: `link-${++request}` }));
    await resolveStableMediaLinks(["audio"], cache, fetchLinks, 0);
    expect(await resolveStableMediaLinks(["audio"], cache, fetchLinks, 30 * 60_000)).toEqual({ audio: "link-2" });
  });

  it("inclui mídia recuperada sem trocar a já resolvida", async () => {
    const cache: MediaLinkCache = {};
    await resolveStableMediaLinks(["audio", "sticker"], cache, async () => ({ audio: "audio-original" }), 0);
    const recovered = await resolveStableMediaLinks(["audio", "sticker"], cache, async () => ({ sticker: "sticker-ok" }), 45_000);
    expect(recovered).toEqual({ audio: "audio-original", sticker: "sticker-ok" });
  });
});