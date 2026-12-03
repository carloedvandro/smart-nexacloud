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

type ClaimClient = {
  from: (table: "conversations") => {
    update: (v: { status: "WAITING_HUMAN" }) => {
      eq: (c: "id", v: string) => {
        eq: (c: "status", v: "AI_ACTIVE") => {
          is: (c: "assigned_user_id", v: null) => {
            select: (c: "id") => PromiseLike<{ data: { id: string }[] | null; error: unknown }>;
          };
        };
      };
    };
  };
};

/** Reserva atômica: retorna true só para um único chamador por conversa. */
export async function claimIdleConversation(client: unknown, conversationId: string): Promise<boolean> {
  const { data, error } = await (client as ClaimClient)
    .from("conversations")
    .update({ status: "WAITING_HUMAN" })
    .eq("id", conversationId)
    .eq("status", "AI_ACTIVE")
    .is("assigned_user_id", null)
    .select("id");
  return !error && (data ?? []).length > 0;
}

/**
 * Conversas com a IA em que o lead parou de responder há mais de 3 minutos
 * são enviadas ao rodízio de consultores (com conversa e lead juntos).
 */
export async function handoffIdleAiConversations(): Promise<number> {
  const now = Date.now();
  const { data: convs } = await supabaseAdmin
    .from("conversations")
    .select("id, company_id, last_message_at, lead:leads(name, phone, whatsapp)")
    .eq("status", "AI_ACTIVE")
    .is("assigned_user_id", null)
    .lte("last_message_at", new Date(now - IDLE_HANDOFF_MS).toISOString())
    .gte("last_message_at", new Date(now - MAX_AGE_MS).toISOString())
    .limit(50);
  const { handoff, companyMarkers, isConsultantLead } = await import("./agent.server");
  const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");
  const staffCache = new Map<string, { markers: string[]; phones: Set<string> }>();
  async function staff(companyId: string) {
    const hit = staffCache.get(companyId);
    if (hit) return hit;
    const [{ data: company }, { data: profiles }, { data: conns }] = await Promise.all([
      supabaseAdmin.from("companies").select("name").eq("id", companyId).maybeSingle(),
      supabaseAdmin.from("profiles").select("phone").eq("company_id", companyId),
      supabaseAdmin.from("whatsapp_connections").select("phone_number").eq("company_id", companyId),
    ]);
    const value = {
      markers: companyMarkers(company?.name),
      phones: new Set(
        [...(profiles ?? []).map((p) => digits(p.phone)), ...(conns ?? []).map((x) => digits(x.phone_number))]
          .filter((d) => d.length >= 10),
      ),
    };
    staffCache.set(companyId, value);
    return value;
  }
  let moved = 0;
  for (const c of convs ?? []) {
    // Consultor interno (Cacá APSP, Ytech...) nunca vai para o rodízio.
    const lead = c.lead as { name?: string | null; phone?: string | null; whatsapp?: string | null } | null;
    const s = await staff(c.company_id);
    const leadDigits = [digits(lead?.phone), (lead?.whatsapp ?? "").includes("@lid") ? "" : digits(lead?.whatsapp)]
      .filter((d) => d.length >= 10);
    if (isConsultantLead(lead?.name, s.markers) || leadDigits.some((d) => s.phones.has(d))) continue;

    const { data: last } = await supabaseAdmin
      .from("messages")
      .select("sender_type, created_at")
      .eq("conversation_id", c.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last || !shouldIdleHandoff(last.sender_type, last.created_at, now)) continue;
    // Já passou pelo rodízio neste silêncio (ex.: rodízio esgotou e a IA retomou):
    // não reenvia em loop; só volta a contar depois que o lead responder.
    const { data: lastCustomer } = await supabaseAdmin
      .from("messages")
      .select("created_at")
      .eq("conversation_id", c.id)
      .eq("sender_type", "customer")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    let prior = supabaseAdmin
      .from("ai_sessions")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", c.id)
      .eq("status", "HANDOFF");
    if (lastCustomer) prior = prior.gte("ended_at", lastCustomer.created_at);
    const { count } = await prior;
    if ((count ?? 0) > 0) continue;
    // Dois ciclos do relógio podem rodar ao mesmo tempo: só quem "reservar" a
    // conversa (AI_ACTIVE → WAITING_HUMAN) faz o repasse. Sem isso, o lead era
    // oferecido a dois consultores e o primeiro recebia um link já cancelado.
    if (!(await claimIdleConversation(supabaseAdmin, c.id))) continue;
    if (await handoff(c.company_id, c.id, "lead sem resposta há 3 minutos")) moved++;
  }
  return moved;
}
