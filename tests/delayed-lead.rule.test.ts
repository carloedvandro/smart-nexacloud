import { describe, expect, it } from "vitest";
import { delayedLeadMessageKey, shouldRouteDelayedLead } from "@/lib/whatsapp/event-worker.server";

describe("lead entregue com atraso", () => {
  it("vai para o rodízio quando ninguém respondeu", () => {
    expect(shouldRouteDelayedLead({ hasReply: false, alreadyRouted: false })).toBe(true);
  });
  it("não reencaminha conversa já respondida ou já no rodízio", () => {
    expect(shouldRouteDelayedLead({ hasReply: true, alreadyRouted: false })).toBe(false);
    expect(shouldRouteDelayedLead({ hasReply: false, alreadyRouted: true })).toBe(false);
  });
  it("lê o identificador dentro de data.key no webhook da MEGA", () => {
    expect(delayedLeadMessageKey({
      event: "messages.upsert",
      data: { key: { id: "message", remoteJid: "5511999999999@s.whatsapp.net", fromMe: false } },
    })).toEqual({ id: "message", fromMe: false });
  });
  it("mantém a leitura da chave na raiz para payloads antigos", () => {
    expect(delayedLeadMessageKey({ key: { id: "legacy", fromMe: true } })).toEqual({ id: "legacy", fromMe: true });
  });
});
