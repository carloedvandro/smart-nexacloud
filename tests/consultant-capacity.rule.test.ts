import { describe, expect, it } from "vitest";
import { consultantCapacity, DEFAULT_CONSULTANT_CAPACITY, resolveConsultantLimit } from "../src/lib/queue/consultant-capacity";

describe("capacidade dos consultores", () => {
  it("permite receber leads até completar 50 conversas abertas", () => {
    expect(DEFAULT_CONSULTANT_CAPACITY).toBe(50);
    expect(consultantCapacity(49, DEFAULT_CONSULTANT_CAPACITY)).toEqual({ load: 49, limit: 50, atLimit: false, remaining: 1 });
  });
  it("avisa para encerrar conversas ao atingir 50 e libera ao encerrar uma", () => {
    expect(consultantCapacity(50, 50).atLimit).toBe(true);
    expect(consultantCapacity(51, 50).remaining).toBe(0);
    expect(consultantCapacity(49, 50).atLimit).toBe(false);
  });
  it("respeita limites individuais e usa o limite da empresa quando não há override", () => {
    expect(resolveConsultantLimit(10, 50)).toBe(10);
    expect(resolveConsultantLimit(null, 50)).toBe(50);
    expect(resolveConsultantLimit("inválido", 50)).toBe(50);
  });
});