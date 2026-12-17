// Backend da Avaliação Individual ANSP.
// Ações: start (contato + consentimento), finalize (respostas, recálculo no servidor), whatsapp (pedido de envio),
// click (clique na oferta) e eventos (farejador: visita, tempo por pergunta, abandono; sem dados pessoais).
// Usa a service role injetada pelo Supabase; nenhuma chave fica no frontend.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { compute, feedbackText, letter, validateAnswers, type Answers } from "./scoring.ts";

const TERMO_VERSAO = "2026-12-16-v1";
const FINALIDADE_DEVOLUTIVA = "Gerar, guardar e enviar a devolutiva individual da avaliação";
const FINALIDADE_COMERCIAL = "Contato comercial da ANSP sobre produtos e mentoria (WhatsApp, e-mail, Instagram)";
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://metodoansp.github.io,https://avaliacao.camilaquindere.com").split(",").map((s) => s.trim());
const AMBIENTE = Deno.env.get("AMBIENTE") ?? "producao";
const TIPOS_EVENTO = new Set(["visita", "clicou_comecar", "contato_visto", "contato_ok", "pergunta", "voltou", "resultado", "oferta_click", "saiu"]);

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

function cors(origin: string | null) {
  const allow = origin && ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

class Fail extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

async function sha256(value: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function salt() {
  const { data, error } = await db.from("config_privada").select("valor").eq("chave", "ip_salt").single();
  if (error || !data) throw new Error("salt");
  return data.valor as string;
}

async function checkLimit(key: string, max: number) {
  const cutoff = new Date(Date.now() - 3600_000).toISOString();
  const { count, error } = await db.from("rate_limits").select("chave", { count: "exact", head: true })
    .eq("chave", key).gte("criado_em", cutoff);
  if (error) throw new Error("rate");
  if ((count ?? 0) >= max) throw new Fail("Muitas tentativas. Tente de novo em alguns minutos.", 429);
}

async function authorized(id: unknown, token: unknown) {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id) || typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    throw new Fail("Não foi possível continuar esta avaliação.", 403);
  }
  const { data: row } = await db.from("avaliacoes").select("*").eq("id", id).maybeSingle();
  if (!row || row.token_hash !== await sha256(token)) throw new Fail("Não foi possível continuar esta avaliação.", 403);
  return row;
}

// Cópia de segurança na planilha (opcional): só roda se o webhook estiver configurado como secret.
async function syncSheet(id: string) {
  const url = Deno.env.get("SHEETS_WEBHOOK_URL");
  const secret = Deno.env.get("SHEETS_WEBHOOK_SECRET");
  if (!url || !secret) return;
  const { data: row } = await db.from("avaliacoes").select("*").eq("id", id).single();
  if (!row) return;
  delete row.token_hash;
  delete row.ip_hash;
  let ok = false;
  try {
    const r = await fetch(url, { method: "POST", body: JSON.stringify({ secret, row }), redirect: "follow" });
    ok = r.ok && (await r.text()).includes("ok");
  } catch { ok = false; }
  await db.from("avaliacoes").update({ sheet_ok: ok }).eq("id", id);
}

// deno-lint-ignore no-explicit-any
async function start(body: any, ip: string) {
  const nome = str(body.name, 120), email = str(body.email, 254).toLowerCase();
  const digits = str(body.tel, 30).replace(/\D/g, "");
  if (nome.split(/\s+/).length < 2) throw new Fail("Informe nome e sobrenome.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Fail("Informe um e-mail válido.");
  if (!/^[1-9]{2}9\d{8}$/.test(digits)) throw new Fail("Informe o DDD e o número com 11 dígitos.");
  // Validação do consentimento no servidor
  if (body.consent !== true) throw new Fail("Confirme o consentimento para continuar.");
  if (body.termVersion !== TERMO_VERSAO) throw new Fail("Atualize a página para aceitar a versão vigente do termo.");
  const comercial = body.commercial === true;
  const noig = body.noig === true;
  const t = typeof body.tracking === "object" && body.tracking ? body.tracking : {};
  const visita = typeof body.visita === "string" && /^[a-z0-9]{12,40}$/.test(body.visita) ? body.visita : null;
  const s = await salt();
  const whatsapp = "55" + digits;
  const ipHash = await sha256(`${s}:${ip}`);
  await checkLimit(`ip:${ipHash}`, 30);
  await checkLimit(`wa:${await sha256(`${s}:${whatsapp}`)}`, 3);
  await db.from("rate_limits").insert([{ chave: `ip:${ipHash}` }, { chave: `wa:${await sha256(`${s}:${whatsapp}`)}` }]);

  const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const now = new Date().toISOString();
  const base = {
    token_hash: await sha256(token), ambiente: AMBIENTE,
    nome_completo: nome, email, whatsapp,
    instagram: noig ? null : str(body.ig, 60).replace(/^@?/, "@").replace(/^@$/, "") || null,
    sem_instagram: noig,
    consentimento_devolutiva: true, consentimento_em: now, termo_versao: TERMO_VERSAO,
    finalidade_devolutiva: FINALIDADE_DEVOLUTIVA,
    consentimento_comercial: comercial, consentimento_comercial_em: comercial ? now : null,
    finalidade_comercial: comercial ? FINALIDADE_COMERCIAL : null,
    ig: str(t.ig, 500) || null, utm_source: str(t.utm_source, 500) || null, utm_medium: str(t.utm_medium, 500) || null,
    utm_campaign: str(t.utm_campaign, 500) || null, utm_content: str(t.utm_content, 500) || null, utm_term: str(t.utm_term, 500) || null,
    ip_hash: ipHash, visita_id: visita,
  };
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let codigo = /^AV-[A-HJ-NP-Z2-9]{4}$/.test(body.code) ? body.code : "";
  for (let attempt = 0; attempt < 6; attempt++) {
    if (!codigo) codigo = "AV-" + [...crypto.getRandomValues(new Uint8Array(4))].map((b) => alphabet[b % 32]).join("");
    const { data, error } = await db.from("avaliacoes").insert({ ...base, codigo }).select("id").single();
    if (data) {
      EdgeRuntime.waitUntil(syncSheet(data.id));
      return { id: data.id, token, codigo };
    }
    if (error?.code !== "23505") throw new Error("insert");
    codigo = "";
  }
  throw new Error("codigo");
}

// deno-lint-ignore no-explicit-any
async function finalize(body: any) {
  const row = await authorized(body.id, body.token);
  const A: Answers = body.answers ?? {};
  if (typeof A.CON === "string") A.CON = A.CON.trim();
  const bad = validateAnswers(A);
  if (bad) throw new Fail(`Resposta inválida: ${bad}`);
  const c = compute(A);
  if (row.concluiu) return { codigo: row.codigo, ipe: row.ipe };
  const first = String(row.nome_completo).split(" ")[0];
  const single = (k: string) => letter(A[k]);
  const update = {
    concurso: A.CON,
    TEM: single("TEM"), MAT: single("MAT"), PLA: single("PLA"), BAN: single("BAN"), QUE: single("QUE"),
    REV: single("REV"), HOR: single("HOR"), HIS: single("HIS"), DOR: single("DOR"), FUT: single("FUT"),
    INV: single("INV"), DIS: single("DIS"), MOM: single("MOM"),
    MOT: (A.MOT as number[]).map(letter),
    sonho: A.SON, quem_vence: A.JUN ?? "",
    ipe: c.total, habitos: c.habitos, faixa_ipe: c.zone,
    prioridades: c.items.map((d) => d[0]), cruzamento: c.x, prontidao: c.readiness,
    rota: c.route, oferta_titulo: c.offerTitle,
    devolutiva_texto: feedbackText(A, first, row.codigo, c),
    concluiu: true, etapa: "devolutiva",
    // Entrega gratuita do PDF por e-mail: entra na fila automaticamente (finalidade da devolutiva).
    pdf_status: "aguardando", pdf_solicitado_em: new Date().toISOString(),
    // Nova oferta no e-mail só com aceite comercial e para quem ainda não comprou.
    email_oferta: row.consentimento_comercial === true && row.comprou !== true,
    tempo_total_seg: Math.max(0, Math.floor((Date.now() - new Date(row.criado_em).getTime()) / 1000)),
    atualizado_em: new Date().toISOString(),
  };
  const { error } = await db.from("avaliacoes").update(update).eq("id", row.id).eq("concluiu", false);
  if (error) throw new Error("update");
  const { error: le } = await db.from("leads").upsert({
    avaliacao_id: row.id, nome: row.nome_completo, email: row.email, whatsapp: row.whatsapp,
    instagram: row.instagram, concurso: A.CON, ipe: c.total, prioridade_1: c.items[0]?.[0] ?? "Base forte",
    prontidao: c.readiness, consentimento_comercial: row.consentimento_comercial,
    utm_source: row.utm_source, utm_campaign: row.utm_campaign,
  }, { onConflict: "avaliacao_id" });
  if (le) throw new Error("lead");
  EdgeRuntime.waitUntil(syncSheet(row.id));
  return { codigo: row.codigo, ipe: c.total };
}

// Clique na oferta (origem: pagina). Os cliques do e-mail passam pela ação "go".
// deno-lint-ignore no-explicit-any
async function click(body: any) {
  const row = await authorized(body.id, body.token);
  const now = new Date().toISOString();
  await db.from("avaliacoes").update({
    cliques_oferta_pagina: (row.cliques_oferta_pagina ?? 0) + 1,
    primeiro_clique_pagina_em: row.primeiro_clique_pagina_em ?? now,
  }).eq("id", row.id);
  return { ok: true };
}

// deno-lint-ignore no-explicit-any
async function whatsapp(body: any) {
  const row = await authorized(body.id, body.token);
  if (!row.concluiu) throw new Fail("Avaliação ainda não concluída.");
  if (!row.whatsapp_pedido) {
    const now = new Date().toISOString();
    await db.from("avaliacoes").update({ whatsapp_pedido: true, whatsapp_pedido_em: now, fila_status: "aguardando", atualizado_em: now })
      .eq("id", row.id).eq("whatsapp_pedido", false);
    EdgeRuntime.waitUntil(syncSheet(row.id));
  }
  return { ok: true };
}

// Farejador: eventos anônimos da página (sem nome, e-mail ou telefone). A ligação com a pessoa
// acontece só depois do aceite, pelo visita_id gravado em avaliacoes no start.
// deno-lint-ignore no-explicit-any
async function eventos(body: any) {
  const v = typeof body.v === "string" && /^[a-z0-9]{12,40}$/.test(body.v) ? body.v : null;
  if (!v || !Array.isArray(body.lista)) throw new Fail("Evento inválido.");
  // deno-lint-ignore no-explicit-any
  const rows = body.lista.slice(0, 40).filter((e: any) => e && TIPOS_EVENTO.has(e.t)).map((e: any) => {
    const d = typeof e.d === "object" && e.d && !Array.isArray(e.d) ? e.d : null;
    let dados: Record<string, string> | null = null;
    if (d) {
      dados = {};
      for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "disp", "ref", "larg", "motivo"]) {
        const s = str(d[k], 200);
        if (s) dados[k] = s;
      }
    }
    const ts = typeof e.ts === "number" && Math.abs(Date.now() - e.ts) < 6 * 3600_000 ? new Date(e.ts).toISOString() : new Date().toISOString();
    return {
      visita_id: v, tipo: e.t, criado_em: ts,
      passo: Number.isInteger(e.p) && e.p >= -1 && e.p < 100 ? e.p : null,
      pergunta: str(e.q, 10) || null,
      ms: Number.isInteger(e.ms) && e.ms >= 0 && e.ms < 86_400_000 ? e.ms : null,
      dados,
    };
  });
  if (rows.length) {
    const { error } = await db.from("avaliacao_eventos").insert(rows);
    if (error) throw new Error("eventos");
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const headers = { ...cors(origin), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Método não permitido." }), { status: 405, headers });
  if (!origin || !ORIGINS.includes(origin)) return new Response(JSON.stringify({ error: "Origem não permitida." }), { status: 403, headers });
  try {
    const text = await req.text();
    if (text.length > 20000) throw new Fail("Dados grandes demais.");
    const body = JSON.parse(text);
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
    const result = body.action === "start" ? await start(body, ip)
      : body.action === "finalize" ? await finalize(body)
      : body.action === "whatsapp" ? await whatsapp(body)
      : body.action === "click" ? await click(body)
      : body.action === "eventos" ? await eventos(body)
      : (() => { throw new Fail("Ação inválida."); })();
    return new Response(JSON.stringify(result), { status: 200, headers });
  } catch (e) {
    const status = e instanceof Fail ? e.status : 500;
    const message = e instanceof Fail ? e.message : "Não foi possível salvar agora. Tente novamente.";
    if (!(e instanceof Fail)) console.error("avaliacao error", (e as Error).message);
    return new Response(JSON.stringify({ error: message }), { status, headers });
  }
});
