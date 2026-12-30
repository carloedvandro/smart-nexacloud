import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { extractRemoteJid, processWebhookEvent } from "@/lib/whatsapp/ingest.server";

type ClaimedEvent = {
  id: string;
  company_id: string | null;
  connection_id: string | null;
  payload: Record<string, unknown>;
  attempts: number;
};

/**
 * Eventos antigos não podem ser reprocessados: o WhatsApp/MEGA reenvia e a fila
 * pode acumular. Reproduzir um áudio de uma hora atrás duplica a conversa no
 * painel e faz a IA responder mensagens já vencidas.
 */
const STALE_EVENT_MS = 5 * 60_000;

/** Momento em que a mensagem foi criada no WhatsApp (segundos ou ms). */
function eventTimestampMs(payload: Record<string, unknown>): number | null {
  const data = (payload["data"] as Record<string, unknown> | undefined) ?? payload;
  for (const source of [payload, data]) {
    for (const key of ["messageTimestamp", "timestamp", "t", "date_time"]) {
      const raw = source[key];
      const value = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
      if (Number.isFinite(value) && value > 0) return value > 1e12 ? value : value * 1_000;
    }
  }
  return null;
}

/**
 * Chave da conversa dentro do lote. Mensagens da MESMA conversa continuam em
 * ordem (uma após a outra); conversas diferentes correm em paralelo, para que
 * um áudio demorado (transcrição + IA + voz) não segure as outras mensagens.
 */
function conversationKey(event: ClaimedEvent): string {
  return `${event.connection_id ?? "-"}:${extractRemoteJid(event.payload) ?? event.id}`;
}

async function runEvent(event: ClaimedEvent): Promise<boolean> {
  if (!event.company_id || !event.connection_id) {
    await finishEvent(event, "evento sem empresa ou conexão");
    return false;
  }

  const sentAt = eventTimestampMs(event.payload);
  if (sentAt && Date.now() - sentAt > STALE_EVENT_MS) {
    await finishEvent(event, "evento expirado (mensagem antiga, não reprocessada)");
    await routeDelayedLead(event);
    return false;
  }

  try {
    const outcome = await processWebhookEvent({
      companyId: event.company_id,
      connectionId: event.connection_id,
      payload: event.payload,
    });
    if (outcome.status === "error") {
      await retryEvent(event, outcome.reason ?? "erro no processamento");
      return false;
    }
    await finishEvent(event, null);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[whatsapp-worker] evento falhou", { id: event.id, message });
    await retryEvent(event, message);
    return false;
  }
}

/** Processa a fila persistente sem depender da conexão HTTP do webhook. */
export async function processPendingWhatsappEvents(limit = 10): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc("claim_whatsapp_events", { _limit: limit });
  if (error) {
    console.error("[whatsapp-worker] falha ao reservar eventos", error.message);
    return 0;
  }

  const events = (data ?? []) as ClaimedEvent[];
  if (!events.length) return 0;

  const groups = new Map<string, ClaimedEvent[]>();
  for (const event of events) {
    const key = conversationKey(event);
    const list = groups.get(key);
    if (list) list.push(event);
    else groups.set(key, [event]);
  }

  const results = await Promise.all(
    [...groups.values()].map(async (group) => {
      let done = 0;
      for (const event of group) {
        if (await runEvent(event)) done += 1;
      }
      return done;
    }),
  );
  return results.reduce((total, value) => total + value, 0);
}

async function finishEvent(event: ClaimedEvent, error: string | null): Promise<void> {
  await supabaseAdmin
    .from("whatsapp_events")
    .update({ processed_at: new Date().toISOString(), processing_started_at: null, error })
    .eq("id", event.id);
}

async function retryEvent(event: ClaimedEvent, message: string): Promise<void> {
  await supabaseAdmin
    .from("whatsapp_events")
    .update({
      processing_started_at: null,
      error: message.slice(0, 1_000),
      ...(event.attempts >= 5 ? { processed_at: new Date().toISOString() } : {}),
    })
    .eq("id", event.id);
}
/**
 * O WhatsApp às vezes entrega de uma vez mensagens de dias atrás (comum em
 * leads de anúncio, com número oculto). A Ana não responde mensagem vencida,
 * mas o lead não pode ficar parado em "Aguardando consultor": se ninguém
 * respondeu e a conversa nunca foi para o rodízio, ela entra no rodízio agora.
 */
export function shouldRouteDelayedLead(state: { hasReply: boolean; alreadyRouted: boolean }): boolean {
  return !state.hasReply && !state.alreadyRouted;
}

/** A MEGA envia a chave dentro de data; payloads antigos podem trazê-la na raiz. */
export function delayedLeadMessageKey(payload: Record<string, unknown>): { id: string; fromMe: boolean } | null {
  const data = payload["data"];
  const body = data && typeof data === "object" ? (data as Record<string, unknown>) : payload;
  const rawKey = body["key"] ?? payload["key"];
  if (!rawKey || typeof rawKey !== "object") return null;
  const key = rawKey as Record<string, unknown>;
  const id = key["id"];
  return typeof id === "string" && id ? { id, fromMe: key["fromMe"] === true } : null;
}

async function routeDelayedLead(event: ClaimedEvent): Promise<void> {
  try {
    const key = delayedLeadMessageKey(event.payload);
    if (!key || key.fromMe || !event.company_id) return;
    const { data: msg } = await supabaseAdmin
      .from("messages")
      .select("conversation_id")
      .eq("company_id", event.company_id)
      .eq("external_message_id", key.id)
      .maybeSingle();
    const conversationId = msg?.conversation_id as string | undefined;
    if (!conversationId) return;
    const [{ count: replies }, { count: sessions }] = await Promise.all([
      supabaseAdmin
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversationId)
        .neq("sender_type", "customer"),
      supabaseAdmin
        .from("ai_sessions")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversationId)
        .eq("status", "HANDOFF"),
    ]);
    if (!shouldRouteDelayedLead({ hasReply: (replies ?? 0) > 0, alreadyRouted: (sessions ?? 0) > 0 })) return;
    const { handoff } = await import("@/lib/ai/agent.server");
    await handoff(event.company_id, conversationId, "mensagem entregue com atraso pelo WhatsApp");
  } catch (error) {
    console.error("[whatsapp-worker] falha ao encaminhar lead atrasado", error instanceof Error ? error.message : error);
  }
}
