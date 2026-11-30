import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  reply: vi.fn(async () => true),
  identify: vi.fn(async () => ({ profileId: "consultant", fullName: "Consultor" })),
  credentials: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { is_trunk: true } }) }) }) }),
    rpc: mocks.rpc,
  },
}));
vi.mock("@/lib/queue/bridge.server", () => ({
  handleConsultantInbound: mocks.reply,
  resolveConsultantByPhone: mocks.identify,
}));
vi.mock("@/lib/whatsapp/credentials.server", () => ({ loadMegaCredentials: mocks.credentials }));
vi.mock("@/lib/whatsapp/mega.server", () => ({ MegaApiService: {}, extractConnectedPhone: vi.fn() }));
import { processWebhookEvent } from "../src/lib/whatsapp/ingest.server";

const event = (message: Record<string, unknown>) => ({
  companyId: "company", connectionId: "trunk",
  payload: { event: "messages.upsert", data: { key: { id: "message", remoteJid: "5511999999999@s.whatsapp.net", fromMe: false }, message } },
});

describe("caminho imediato e fila persistente", () => {
  beforeEach(() => vi.clearAllMocks());
  it("um texto de consultor recebe apenas uma resposta entre as duas etapas", async () => {
    const input = event({ conversation: "Olá" });
    await processWebhookEvent({ ...input, ingestOnly: true });
    expect(mocks.reply).not.toHaveBeenCalled();
    expect(mocks.identify).toHaveBeenCalledOnce();
    await processWebhookEvent(input);
    expect(mocks.reply).toHaveBeenCalledOnce();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it.each(["audioMessage", "imageMessage", "stickerMessage", "videoMessage", "documentMessage"])(
    "%s não baixa mídia nem envia resposta na etapa imediata",
    async (kind) => {
      const result = await processWebhookEvent({ ...event({ [kind]: { url: "https://example.org/media" } }), ingestOnly: true });
      expect(result.reason).toBe("mídia pendente para o worker");
      expect(mocks.credentials).not.toHaveBeenCalled();
      expect(mocks.reply).not.toHaveBeenCalled();
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );
});