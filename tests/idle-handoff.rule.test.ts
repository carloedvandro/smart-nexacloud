import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
import { shouldIdleHandoff } from "../src/lib/ai/idle-handoff.server";

const now = Date.parse("2026-11-24T19:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();
describe("repasse por inatividade", () => {
  it("lead calado há 3 minutos após a IA vai ao rodízio", () => {
    expect(shouldIdleHandoff("ai", ago(3 * 60_000), now)).toBe(true);
  });
  it("antes de 3 minutos não repassa", () => {
    expect(shouldIdleHandoff("ai", ago(2 * 60_000), now)).toBe(false);
  });
  it("se a última mensagem é do lead não repassa", () => {
    expect(shouldIdleHandoff("customer", ago(10 * 60_000), now)).toBe(false);
  });
});
