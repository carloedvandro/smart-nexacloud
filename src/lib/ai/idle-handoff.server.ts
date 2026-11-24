import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Lead sem responder a última mensagem da IA por este tempo entra no rodízio. */
export const IDLE_HANDOFF_MS = 3 * 60_000;
/** Não reabre conversas muito antigas (evita jogar no rodízio leads de dias atrás). */
const MAX_AGE_MS = 6 * 60 * 60_000;

export function shouldIdleHandoff(
  lastSender: string | null | undefined,
  lastAt: string,
  now = Date.now(),
): boolean {
  if (lastSender !== "ai") return false;
  const age = now - new Date(lastAt).getTime();
  return age >= IDLE_HANDOFF_MS && age <= MAX_AGE_MS;
}

/**
 * Conversas com a IA em que o lead parou de responder há mais de 3 minutos
 * são enviadas ao rodízio de consultores (com conversa e lead juntos).
 */
export async function handoffIdleAiConversations(): Promise<number> {
  const now = Date.now();
  const { data: convs } = await supabaseAdmin
    .from("conversations")
    .select("id, company_id, last_message_at")
    .eq("status", "AI_ACTIVE")
    .is("assigned_user_id", null)
    .lte("last_message_at", new Date(now - IDLE_HANDOFF_MS).toISOString())
    .gte("last_message_at", new Date(now - MAX_AGE_MS).toISOString())
    .limit(50);
  const { handoff } = await import("./agent.server");
  let moved = 0;
  for (const c of convs ?? []) {
    const { data: last } = await supabaseAdmin
      .from("messages")
      .select("sender_type, created_at")
      .eq("conversation_id", c.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last || !shouldIdleHandoff(last.sender_type, last.created_at, now)) continue;
    if (await handoff(c.company_id, c.id, "lead sem resposta há 3 minutos")) moved++;
  }
  return moved;
}
