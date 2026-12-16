// Entrega da devolutiva em PDF por e-mail (Avaliação Individual ANSP).
// - POST (robô do GitHub Actions, identificado pelo token OIDC do GitHub): "fila" reserva quem já passou dos 30 minutos;
//   "enviar" recebe o PDF e o HTML e envia pelo Gmail; "falhou" devolve para a fila.
// - GET ?a=go: conta o clique na oferta do e-mail e redireciona para o checkout.
// - GET ?a=sair: descadastra das ofertas por e-mail.
// A senha do Gmail fica só no segredo GMAIL_APP_PASSWORD do Supabase; o destinatário vem sempre do banco.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const SELF = "https://aaqkaxvqqlbyfodwlyht.supabase.co/functions/v1/entrega";
const PAGE = "https://metodoansp.github.io/avaliacao-individual-ansp/";
const ESPERA_MIN = 30;
const MAX_TENTATIVAS = 5;
// O robô se identifica com o token OIDC do próprio GitHub Actions: nenhuma chave guardada no GitHub.
const REPO = "metodoansp/avaliacao-individual-ansp";
const OIDC_AUD = "ansp-entrega";
const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
async function roboAutorizado(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) {
    try {
      const { payload } = await jwtVerify(auth.slice(7), JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: OIDC_AUD });
      return payload.repository === REPO && payload.ref === "refs/heads/main" &&
        String(payload.job_workflow_ref ?? "").startsWith(`${REPO}/.github/workflows/entrega.yml@`);
    } catch { return false; }
  }
  const key = req.headers.get("x-worker-key") ?? "";
  return !!key && await sha256(key) === (await cfg()).worker_key_hash;
}

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const enc = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sha256(s: string) { return hex(await crypto.subtle.digest("SHA-256", enc(s))); }
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc(msg))).slice(0, 32);
}

let CFG: Record<string, string> | null = null;
async function cfg() {
  if (CFG) return CFG;
  const { data, error } = await db.from("config_privada").select("chave,valor");
  if (error || !data) throw new Error("cfg");
  CFG = Object.fromEntries(data.map((r) => [r.chave, r.valor]));
  return CFG;
}

async function link(a: "go" | "sair", id: string) {
  const s = await hmac((await cfg()).link_secret, `${a}:${id}`);
  return `${SELF}?a=${a}&i=${id}&s=${s}`;
}

async function syncSheet(id: string) {
  const url = Deno.env.get("SHEETS_WEBHOOK_URL"), secret = Deno.env.get("SHEETS_WEBHOOK_SECRET");
  if (!url || !secret) return;
  const { data: row } = await db.from("avaliacoes").select("*").eq("id", id).single();
  if (!row) return;
  delete row.token_hash; delete row.ip_hash;
  try { await fetch(url, { method: "POST", body: JSON.stringify({ secret, row }), redirect: "follow" }); } catch { /* cópia opcional */ }
}

function pagina(titulo: string, texto: string) {
  return new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title></head>
<body style="margin:0;background:#f2ede6;font-family:Arial,sans-serif;color:#1a1210"><div style="max-width:520px;margin:60px auto;background:#fdfaf7;border-radius:14px;padding:36px;border-top:4px solid #c0392b">
<div style="font-size:11px;letter-spacing:2px;font-weight:700;color:#c0392b">MÉTODO ANSP</div><h1 style="font-family:Georgia,serif;font-size:26px">${titulo}</h1><p style="line-height:1.6">${texto}</p></div></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function handleGet(url: URL) {
  const a = url.searchParams.get("a") ?? "", id = url.searchParams.get("i") ?? "", s = url.searchParams.get("s") ?? "";
  if (!["go", "sair"].includes(a) || !/^[0-9a-f-]{36}$/.test(id)) return pagina("Link inválido", "Confira se o link foi copiado inteiro.");
  if (s !== await hmac((await cfg()).link_secret, `${a}:${id}`)) return pagina("Link inválido", "Confira se o link foi copiado inteiro.");
  const { data: row } = await db.from("avaliacoes").select("id,cliques_oferta_email,primeiro_clique_email_em").eq("id", id).maybeSingle();
  if (!row) return pagina("Link inválido", "Não encontramos esta avaliação.");
  const now = new Date().toISOString();
  if (a === "sair") {
    await db.from("avaliacoes").update({ email_oferta: false, descadastro_em: now, atualizado_em: now }).eq("id", id);
    EdgeRuntime.waitUntil(syncSheet(id));
    return pagina("Pronto, seu descadastro foi feito.", "Você não vai mais receber ofertas da ANSP por e-mail. O seu relatório continua sendo seu.");
  }
  await db.from("avaliacoes").update({
    cliques_oferta_email: (row.cliques_oferta_email ?? 0) + 1,
    primeiro_clique_email_em: row.primeiro_clique_email_em ?? now,
  }).eq("id", id);
  EdgeRuntime.waitUntil(syncSheet(id));
  const destino = (await cfg()).checkout_url || PAGE;
  return new Response(null, { status: 302, headers: { Location: destino } });
}

// deno-lint-ignore no-explicit-any
async function fila(_body: any) {
  const now = Date.now();
  const pronto = new Date(now - ESPERA_MIN * 60_000).toISOString();
  const preso = new Date(now - 20 * 60_000).toISOString();
  const { data, error } = await db.from("avaliacoes")
    .select("id,codigo,criado_em,nome_completo,concurso,TEM,MAT,PLA,BAN,QUE,REV,HOR,HIS,DOR,FUT,INV,DIS,MOM,MOT,sonho,quem_vence,ipe,email_oferta,comprou,pdf_status,pdf_tentativas,pdf_lease_em,ambiente")
    .neq("ambiente", "lovable").eq("concluiu", true).lt("pdf_tentativas", MAX_TENTATIVAS)
    .or(`and(pdf_status.eq.aguardando,pdf_solicitado_em.lte.${pronto}),and(pdf_status.eq.gerando,pdf_lease_em.lte.${preso})`)
    .order("pdf_solicitado_em", { ascending: true }).limit(10);
  if (error) throw new Error("fila");
  const out = [];
  for (const r of data ?? []) {
    // Reserva com checagem do estado anterior, para dois robôs não pegarem a mesma pessoa.
    let q = db.from("avaliacoes").update({ pdf_status: "gerando", pdf_lease_em: new Date().toISOString(), pdf_tentativas: (r.pdf_tentativas ?? 0) + 1 })
      .eq("id", r.id).eq("pdf_status", r.pdf_status);
    q = r.pdf_lease_em ? q.eq("pdf_lease_em", r.pdf_lease_em) : q.is("pdf_lease_em", null);
    const { data: got } = await q.select("id");
    if (!got?.length) continue;
    out.push({ ...r, link_oferta: await link("go", r.id), link_sair: await link("sair", r.id) });
  }
  return { itens: out };
}

// deno-lint-ignore no-explicit-any
async function enviar(body: any) {
  if (typeof body.id !== "string" || typeof body.html !== "string" || typeof body.pdf !== "string" || typeof body.assunto !== "string") {
    throw new Error("payload");
  }
  const { data: row } = await db.from("avaliacoes").select("id,email,pdf_status,email_oferta").eq("id", body.id).maybeSingle();
  if (!row || row.pdf_status !== "gerando") return { ok: false, motivo: "fora da fila" };
  const c = await cfg();
  const pass = Deno.env.get("GMAIL_APP_PASSWORD");
  if (!pass) throw new Error("sem senha do Gmail");
  const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: c.gmail_user, pass: pass.replace(/\s+/g, "") } });
  const headers: Record<string, string> = {};
  if (row.email_oferta) headers["List-Unsubscribe"] = `<${await link("sair", row.id)}>`;
  try {
    await t.sendMail({
      from: { name: "Camila Quinderé | ANSP", address: c.gmail_user },
      to: row.email,
      subject: body.assunto.slice(0, 200),
      html: body.html,
      text: typeof body.texto === "string" ? body.texto : undefined,
      attachments: [{ filename: String(body.arquivo || "Raio-X-ANSP.pdf").replace(/[^\w.\-]/g, "-"), content: body.pdf, encoding: "base64", contentType: "application/pdf" }],
      headers,
    });
  } catch (e) {
    const msg = String((e as Error).message ?? e).slice(0, 300);
    await db.from("avaliacoes").update({ pdf_status: "aguardando", pdf_erro: msg }).eq("id", row.id);
    return { ok: false, motivo: msg };
  }
  const now = new Date().toISOString();
  await db.from("avaliacoes").update({ pdf_status: "enviado", pdf_enviado_em: now, pdf_erro: null, atualizado_em: now }).eq("id", row.id);
  EdgeRuntime.waitUntil(syncSheet(row.id));
  return { ok: true };
}

// deno-lint-ignore no-explicit-any
async function falhou(body: any) {
  if (typeof body.id !== "string") throw new Error("payload");
  const { data: row } = await db.from("avaliacoes").select("id,pdf_tentativas").eq("id", body.id).maybeSingle();
  if (!row) return { ok: false };
  const status = (row.pdf_tentativas ?? 0) >= MAX_TENTATIVAS ? "erro" : "aguardando";
  await db.from("avaliacoes").update({ pdf_status: status, pdf_erro: String(body.erro ?? "").slice(0, 300) }).eq("id", row.id).eq("pdf_status", "gerando");
  return { ok: true, status };
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  try {
    if (req.method === "GET") return await handleGet(url);
    if (req.method !== "POST") return new Response("Método não permitido.", { status: 405 });
    if (!await roboAutorizado(req)) return new Response(JSON.stringify({ error: "proibido" }), { status: 403 });
    const text = await req.text();
    if (text.length > 8_000_000) return new Response(JSON.stringify({ error: "grande demais" }), { status: 413 });
    const body = JSON.parse(text);
    const result = body.action === "fila" ? await fila(body)
      : body.action === "enviar" ? await enviar(body)
      : body.action === "falhou" ? await falhou(body)
      : { error: "ação inválida" };
    return new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("entrega error", (e as Error).message);
    return new Response(JSON.stringify({ error: "falha" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
