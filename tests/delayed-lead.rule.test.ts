import { describe, expect, it } from "vitest";
import { shouldRouteDelayedLead } from "@/lib/whatsapp/event-worker.server";

describe("lead entregue com atraso", () => {
  it("vai para o rodízio quando ninguém respondeu", () => {
    expect(shouldRouteDelayedLead({ hasReply: false, alreadyRouted: false })).toBe(true);
  });
  it("não reencaminha conversa já respondida ou já no rodízio", () => {
    expect(shouldRouteDelayedLead({ hasReply: true, alreadyRouted: false })).toBe(false);
    expect(shouldRouteDelayedLead({ hasReply: false, alreadyRouted: true })).toBe(false);
  });
});
