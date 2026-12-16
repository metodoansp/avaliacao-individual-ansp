// Entrega da devolutiva em PDF por e-mail (Avaliação Individual ANSP).
// - POST (robô do GitHub Actions, identificado pelo token OIDC do GitHub): "fila" reserva quem já passou dos 30 minutos;
//   "enviar" recebe o PDF e o HTML e envia pelo Gmail; "falhou" devolve para a fila.
// - GET ?a=go: conta o clique na oferta do e-mail e redireciona para o checkout.
// - GET ?a=sair: descadastra das ofertas por e-mail.
// - Dia 5 ("Antes da Farda"): "fila_d5" / "enviar_d5" / "falhou_d5". Só roda com config_privada.envio_d5 = 'ligado'
//   (ou 'so_teste', que só considera avaliações de teste). Cada envio vira uma linha em envios_email (um por lead e etapa),
//   com abertura (?a=ab), clique (?a=go&e=) e descadastro (?a=sair&e=) por narrativa.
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

// Guarda a configuração por 1 minuto: trocar o checkout ou ligar o Dia 5 vale logo, sem reimplantar.
let CFG: Record<string, string> | null = null, CFG_EM = 0;
async function cfg() {
  if (CFG && Date.now() - CFG_EM < 60_000) return CFG;
  const { data, error } = await db.from("config_privada").select("chave,valor");
  if (error || !data) throw new Error("cfg");
  CFG = Object.fromEntries(data.map((r) => [r.chave, r.valor]));
  CFG_EM = Date.now();
  return CFG;
}

async function link(a: "go" | "sair", id: string) {
  const s = await hmac((await cfg()).link_secret, `${a}:${id}`);
  return `${SELF}?a=${a}&i=${id}&s=${s}`;
}

async function syncSheet(id: string) {
  const c = await cfg();
  const url = Deno.env.get("SHEETS_WEBHOOK_URL") || c.sheets_webhook_url, secret = Deno.env.get("SHEETS_WEBHOOK_SECRET") || c.sheets_webhook_secret;
  if (!url || !secret) return;
  const { data: row } = await db.from("avaliacoes").select("*").eq("id", id).single();
  if (!row) return;
  delete row.token_hash; delete row.ip_hash;
  try {
    const r = await fetch(url, { method: "POST", body: JSON.stringify({ secret, row }), redirect: "follow" });
    if (r.ok && (await r.text()).includes("ok")) await db.from("avaliacoes").update({ sheet_ok: true, sheet_sync_em: new Date().toISOString() }).eq("id", id);
  } catch { /* o robô tenta de novo na próxima rodada */ }
}

// Cópia na planilha feita pelo robô a cada rodada: pega quem mudou depois da última cópia (inclui start/finalize da página).
// deno-lint-ignore no-explicit-any
async function sincronizarPlanilha(_body: any) {
  const { data } = await db.from("avaliacoes").select("id,atualizado_em,sheet_sync_em").order("atualizado_em", { ascending: true }).limit(1000);
  const pend = (data ?? []).filter((r) => !r.sheet_sync_em || new Date(r.atualizado_em) > new Date(r.sheet_sync_em)).slice(0, 25);
  for (const r of pend) await syncSheet(r.id);
  return { copiadas: pend.length };
}

async function linkEnvio(a: "go" | "sair" | "ab", envioId: string) {
  const s = await hmac((await cfg()).link_secret, `${a}:e:${envioId}`);
  return `${SELF}?a=${a}&e=${envioId}&s=${s}`;
}

function destinoCheckout(narrativa?: string | null, etapa?: string | null) {
  return cfg().then((c) => {
    // Boas-vindas: o botão leva ao acesso do Bizus de Ouro, não ao checkout.
    if (etapa && etapa in DIAS_BV) return c.bizus_acesso_url || PAGE;
    if (!c.checkout_url) return PAGE;
    const u = new URL(c.checkout_url);
    u.searchParams.set("utm_source", "email");
    u.searchParams.set("utm_medium", "email");
    u.searchParams.set("utm_campaign", etapa === "d5" ? "dia5_antes_da_farda" : etapa && etapa in DIAS_ETAPA ? `dia${etapa.slice(1)}` : (etapa ?? "devolutiva"));
    if (narrativa) u.searchParams.set("utm_content", narrativa);
    return u.toString();
  });
}

const PIXEL = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

async function handleEnvio(a: string, eid: string, s: string) {
  if (s !== await hmac((await cfg()).link_secret, `${a}:e:${eid}`)) {
    return a === "ab" ? new Response(PIXEL, { headers: { "Content-Type": "image/gif" } }) : pagina("Link inválido", "Confira se o link foi copiado inteiro.");
  }
  const { data: e } = await db.from("envios_email").select("*").eq("id", eid).maybeSingle();
  if (!e) return a === "ab" ? new Response(PIXEL, { headers: { "Content-Type": "image/gif" } }) : pagina("Link inválido", "Não encontramos este e-mail.");
  const now = new Date().toISOString();
  if (a === "ab") {
    await db.from("envios_email").update({ aberturas: (e.aberturas ?? 0) + 1, primeira_abertura_em: e.primeira_abertura_em ?? now }).eq("id", eid);
    return new Response(PIXEL, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
  }
  if (a === "sair") {
    await db.from("envios_email").update({ descadastro_em: e.descadastro_em ?? now }).eq("id", eid);
    await db.from("avaliacoes").update({ email_oferta: false, descadastro_em: now, atualizado_em: now }).eq("id", e.avaliacao_id);
    EdgeRuntime.waitUntil(syncSheet(e.avaliacao_id));
    return pagina("Pronto, seu descadastro foi feito.", "Você não vai mais receber ofertas da ANSP por e-mail. O seu relatório continua sendo seu.");
  }
  await db.from("envios_email").update({ cliques: (e.cliques ?? 0) + 1, primeiro_clique_em: e.primeiro_clique_em ?? now }).eq("id", eid);
  if (e.etapa in DIAS_BV) return new Response(null, { status: 302, headers: { Location: await destinoCheckout(e.narrativa, e.etapa) } });
  const { data: row } = await db.from("avaliacoes").select("cliques_oferta_email,primeiro_clique_email_em").eq("id", e.avaliacao_id).maybeSingle();
  if (row) {
    await db.from("avaliacoes").update({
      cliques_oferta_email: (row.cliques_oferta_email ?? 0) + 1,
      primeiro_clique_email_em: row.primeiro_clique_email_em ?? now,
    }).eq("id", e.avaliacao_id);
    EdgeRuntime.waitUntil(syncSheet(e.avaliacao_id));
  }
  return new Response(null, { status: 302, headers: { Location: await destinoCheckout(e.narrativa, e.etapa) } });
}

function pagina(titulo: string, texto: string) {
  return new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title></head>
<body style="margin:0;background:#f2ede6;font-family:Arial,sans-serif;color:#1a1210"><div style="max-width:520px;margin:60px auto;background:#fdfaf7;border-radius:14px;padding:36px;border-top:4px solid #c0392b">
<div style="font-size:11px;letter-spacing:2px;font-weight:700;color:#c0392b">MÉTODO ANSP</div><h1 style="font-family:Georgia,serif;font-size:26px">${titulo}</h1><p style="line-height:1.6">${texto}</p></div></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function handleGet(url: URL) {
  const a = url.searchParams.get("a") ?? "", id = url.searchParams.get("i") ?? "", s = url.searchParams.get("s") ?? "";
  const eid = url.searchParams.get("e") ?? "";
  if (eid && ["go", "sair", "ab"].includes(a) && /^[0-9a-f-]{36}$/.test(eid)) return await handleEnvio(a, eid, s);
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
  return new Response(null, { status: 302, headers: { Location: await destinoCheckout(null, "devolutiva") } });
}

// deno-lint-ignore no-explicit-any
async function fila(_body: any) {
  const now = Date.now();
  const pronto = new Date(now - ESPERA_MIN * 60_000).toISOString();
  const preso = new Date(now - 20 * 60_000).toISOString();
  const { data, error } = await db.from("avaliacoes")
    .select("id,codigo,criado_em,nome_completo,concurso,TEM,MAT,PLA,BAN,QUE,REV,HOR,HIS,DOR,FUT,INV,DIS,MOM,MOT,sonho,quem_vence,ipe,email_oferta,comprou,pdf_status,pdf_tentativas,pdf_lease_em,ambiente")
    .eq("concluiu", true).lt("pdf_tentativas", MAX_TENTATIVAS)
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

// ---------- Sequência: Dia 1, Dia 3, Dia 5 ("Antes da Farda") e Dia 7 ----------
// Cada etapa tem a sua trava em config_privada (envio_d1, envio_d3, envio_d5, envio_d7 = desligado | so_teste | ligado).
const DIAS_ETAPA: Record<string, number> = { d1: 1, d3: 3, d5: 5, d7: 7 };
// Boas-vindas de quem comprou o Bizus de Ouro (envio_bv0, envio_bv3): dias contados da compra (comprou_em).
// Só compras recentes: quem comprou há mais de 2 dias da etapa não recebe (evita "boas-vindas" atrasadas).
const DIAS_BV: Record<string, number> = { bv0: 0, bv3: 3 };
const D5_MAX_POR_RODADA = 20;
const D5_MAX_TENTATIVAS = 3;
const COLS_RESPOSTAS = "id,codigo,criado_em,nome_completo,concurso,TEM,MAT,PLA,BAN,QUE,REV,HOR,HIS,DOR,FUT,INV,DIS,MOM,MOT,sonho,quem_vence,ipe,ambiente";

// deno-lint-ignore no-explicit-any
function elegivelOferta(r: any) {
  // oferta_manual_em: lead sem aceite comercial incluído na oferta por decisão da Camila (ex.: avaliações do Lovable de 16/12).
  return r.email_oferta === true && r.comprou !== true && !r.descadastro_em && (r.consentimento_comercial === true || !!r.oferta_manual_em);
}

// deno-lint-ignore no-explicit-any
async function filaEtapa(body: any) {
  const etapa = String(body.etapa ?? "d5");
  const bv = etapa in DIAS_BV;
  if (!(etapa in DIAS_ETAPA) && !bv) throw new Error("etapa");
  const modo = (await cfg())[`envio_${etapa}`] ?? "desligado";
  if (modo !== "ligado" && modo !== "so_teste") return { itens: [], modo, etapa };
  const limite = new Date(Date.now() - (bv ? DIAS_BV[etapa] : DIAS_ETAPA[etapa]) * 86_400_000).toISOString();
  let q = bv
    ? db.from("avaliacoes")
      .select(COLS_RESPOSTAS + ",comprou,comprou_em")
      .eq("concluiu", true).eq("comprou", true)
      .lte("comprou_em", limite).gte("comprou_em", new Date(Date.now() - (DIAS_BV[etapa] + 2) * 86_400_000).toISOString())
      .order("comprou_em", { ascending: true }).limit(200)
    : db.from("avaliacoes")
    .select(COLS_RESPOSTAS + ",email_oferta,comprou,descadastro_em,consentimento_comercial,oferta_manual_em")
    .eq("concluiu", true).eq("pdf_status", "enviado")
    .eq("email_oferta", true).or("consentimento_comercial.eq.true,oferta_manual_em.not.is.null").is("descadastro_em", null)
    .or("comprou.is.null,comprou.eq.false")
    .lte("pdf_solicitado_em", limite)
    .order("pdf_solicitado_em", { ascending: true }).limit(200);
  if (modo === "so_teste") q = q.eq("ambiente", "teste");
  const { data, error } = await q;
  if (error) throw new Error("fila_d5");
  const ids = (data ?? []).map((r) => r.id);
  if (!ids.length) return { itens: [], modo, etapa };
  const { data: ja } = await db.from("envios_email").select("*").eq("etapa", etapa).in("avaliacao_id", ids);
  const porAval = new Map((ja ?? []).map((e) => [e.avaliacao_id, e]));
  const preso = Date.now() - 20 * 60_000;
  const out = [];
  for (const r of data ?? []) {
    if (out.length >= D5_MAX_POR_RODADA) break;
    if (bv ? r.comprou !== true : !elegivelOferta(r)) continue;
    const e = porAval.get(r.id);
    let envioId: string | null = null;
    if (!e) {
      // A chave única (avaliacao_id, etapa) garante um só e-mail de cada etapa por lead, mesmo com dois robôs ao mesmo tempo.
      const { data: novo, error: err } = await db.from("envios_email")
        .insert({ avaliacao_id: r.id, etapa, biblioteca: etapa === "d5" ? "Antes da Farda" : bv ? "Boas-vindas Bizus de Ouro" : "Sequência pós-avaliação" }).select("id").maybeSingle();
      if (err || !novo) continue;
      envioId = novo.id;
    } else {
      const retentar = (e.status === "falhou" && e.tentativas < D5_MAX_TENTATIVAS) ||
        (e.status === "reservado" && new Date(e.reservado_em).getTime() < preso && e.tentativas < D5_MAX_TENTATIVAS);
      if (!retentar) continue;
      const { data: got } = await db.from("envios_email")
        .update({ status: "reservado", reservado_em: new Date().toISOString(), tentativas: e.tentativas + 1 })
        .eq("id", e.id).eq("status", e.status).eq("tentativas", e.tentativas).select("id");
      if (!got?.length) continue;
      envioId = e.id;
    }
    out.push({
      ...r, envio_id: envioId,
      link_oferta: await linkEnvio("go", envioId!), link_sair: await linkEnvio("sair", envioId!), link_abertura: await linkEnvio("ab", envioId!),
    });
  }
  return { itens: out, modo, etapa };
}

const NARRATIVAS = new Set(["PLA_A", "PLA_B", "PLA_C", "BAN_A", "BAN_B", "QUE_A", "QUE_B", "QUE_C", "MAT_A", "MAT_B", "MAT_C", "REV_A", "REV_B", "AVANCADO", "D1", "D3", "D7", "BV0", "BV3"]);

// deno-lint-ignore no-explicit-any
async function enviarD5(body: any) {
  if (typeof body.envio_id !== "string" || typeof body.html !== "string" || typeof body.assunto !== "string" || !NARRATIVAS.has(body.narrativa)) {
    throw new Error("payload");
  }
  const { data: e } = await db.from("envios_email").select("*").eq("id", body.envio_id).maybeSingle();
  if (!e || !(e.etapa in DIAS_ETAPA || e.etapa in DIAS_BV) || e.status !== "reservado") return { ok: false, motivo: "fora da fila" };
  const bv = e.etapa in DIAS_BV;
  const { data: r } = await db.from("avaliacoes").select("id,email,email_oferta,comprou,descadastro_em,consentimento_comercial,oferta_manual_em").eq("id", e.avaliacao_id).maybeSingle();
  // Confere de novo na hora do envio: pode ter comprado ou se descadastrado depois da reserva.
  if (!r || (bv ? r.comprou !== true : !elegivelOferta(r))) {
    await db.from("envios_email").update({ status: "cancelado", erro: "não elegível no envio" }).eq("id", e.id);
    return { ok: false, motivo: "não elegível" };
  }
  const c = await cfg();
  const pass = Deno.env.get("GMAIL_APP_PASSWORD");
  if (!pass) throw new Error("sem senha do Gmail");
  const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: c.gmail_user, pass: pass.replace(/\s+/g, "") } });
  await db.from("envios_email").update({ narrativa: body.narrativa, assunto: body.assunto.slice(0, 200) }).eq("id", e.id);
  try {
    await t.sendMail({
      from: { name: "Camila Quinderé | ANSP", address: c.gmail_user },
      to: r.email,
      subject: body.assunto.slice(0, 200),
      html: body.html,
      text: typeof body.texto === "string" ? body.texto : undefined,
      headers: bv ? {} : { "List-Unsubscribe": `<${await linkEnvio("sair", e.id)}>` },
    });
  } catch (err) {
    const msg = String((err as Error).message ?? err).slice(0, 300);
    await db.from("envios_email").update({ status: e.tentativas >= D5_MAX_TENTATIVAS ? "erro" : "falhou", erro: msg }).eq("id", e.id);
    return { ok: false, motivo: msg };
  }
  await db.from("envios_email").update({ status: "enviado", enviado_em: new Date().toISOString(), erro: null }).eq("id", e.id);
  return { ok: true };
}

// deno-lint-ignore no-explicit-any
async function falhouD5(body: any) {
  if (typeof body.envio_id !== "string") throw new Error("payload");
  const { data: e } = await db.from("envios_email").select("id,tentativas").eq("id", body.envio_id).maybeSingle();
  if (!e) return { ok: false };
  const status = e.tentativas >= D5_MAX_TENTATIVAS ? "erro" : "falhou";
  await db.from("envios_email").update({ status, erro: String(body.erro ?? "").slice(0, 300) }).eq("id", e.id).eq("status", "reservado");
  return { ok: true, status };
}

// Etapa que não se aplica ao lead (ex.: Dia 1 sem ponto de atenção, Dia 3 sem sonho): marca como pulada.
// deno-lint-ignore no-explicit-any
async function pularEtapa(body: any) {
  if (typeof body.envio_id !== "string") throw new Error("payload");
  await db.from("envios_email").update({ status: "pulado", erro: String(body.motivo ?? "").slice(0, 200) }).eq("id", body.envio_id).eq("status", "reservado");
  return { ok: true };
}

// ---------- Compras do Bizus de Ouro ----------
// A planilha "Vendas ANSP" (alimentada pelo Make com Tutory, Hotmart e Hubla) manda, pelo Apps Script da ANSP,
// só as linhas do Bizus de Ouro. Quem comprou sai das ofertas; o clique em um e-mail até 7 dias antes ganha a compra.
const APROVADO = /^(pagamento_aprovado|purchase_complete|purchase_approved|invoice\.payment_succeeded|approved|paid)$/i;
const ESTORNO = /(refund|chargeback|estorn|reembols)/i;
const ATRIBUICAO_DIAS = 7;

function dataVenda(s: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(String(s ?? "").trim());
  if (!m) { const d = new Date(s); return isNaN(+d) ? null : d; }
  return new Date(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T${(m[4] ?? "12").padStart(2, "0")}:${m[5] ?? "00"}:00-03:00`);
}

// deno-lint-ignore no-explicit-any
async function vendas(body: any) {
  const lista = Array.isArray(body.vendas) ? body.vendas.slice(0, 2000) : [];
  // Último evento de compra ou estorno por e-mail.
  const porEmail = new Map<string, { ok: boolean; em: Date }>();
  for (const v of lista) {
    const email = String(v.email ?? "").trim().toLowerCase();
    const st = String(v.status ?? "");
    const em = dataVenda(v.data);
    if (!email || !em || !/bizus de ouro/i.test(String(v.produto ?? ""))) continue;
    const ok = APROVADO.test(st) ? true : ESTORNO.test(st) ? false : null;
    if (ok === null) continue;
    const atual = porEmail.get(email);
    if (!atual || em > atual.em) porEmail.set(email, { ok, em });
  }
  if (!porEmail.size) return { compradores: 0, atribuidas: 0 };
  const { data: rows } = await db.from("avaliacoes").select("id,email,comprou,comprou_em").in("email", [...porEmail.keys()]);
  let compradores = 0, atribuidas = 0;
  for (const r of rows ?? []) {
    const v = porEmail.get(String(r.email).toLowerCase())!;
    if (v.ok && r.comprou !== true) {
      await db.from("avaliacoes").update({ comprou: true, comprou_em: v.em.toISOString(), email_oferta: false }).eq("id", r.id);
      compradores++;
      const desde = new Date(v.em.getTime() - ATRIBUICAO_DIAS * 86_400_000).toISOString();
      const { data: envs } = await db.from("envios_email").select("id").eq("avaliacao_id", r.id)
        .not("primeiro_clique_em", "is", null).gte("primeiro_clique_em", desde).lte("primeiro_clique_em", v.em.toISOString())
        .order("primeiro_clique_em", { ascending: false }).limit(1);
      if (envs?.length) {
        await db.from("envios_email").update({ compra_atribuida: true, compra_em: v.em.toISOString() }).eq("id", envs[0].id);
        atribuidas++;
      }
    } else if (!v.ok && r.comprou === true) {
      await db.from("avaliacoes").update({ comprou: false }).eq("id", r.id);
      await db.from("envios_email").update({ compra_atribuida: false }).eq("avaliacao_id", r.id);
    }
  }
  return { compradores, atribuidas };
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  try {
    if (req.method === "GET") return await handleGet(url);
    if (req.method !== "POST") return new Response("Método não permitido.", { status: 405 });
    const text = await req.text();
    if (text.length > 8_000_000) return new Response(JSON.stringify({ error: "grande demais" }), { status: 413 });
    const body = JSON.parse(text);
    if (body.action === "vendas") {
      // Vem do Apps Script da conta ANSP, identificado pela mesma senha da planilha de backup.
      const c = await cfg();
      if (!c.sheets_webhook_secret || body.secret !== c.sheets_webhook_secret) return new Response(JSON.stringify({ error: "proibido" }), { status: 403 });
      return new Response(JSON.stringify(await vendas(body)), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (!await roboAutorizado(req)) return new Response(JSON.stringify({ error: "proibido" }), { status: 403 });
    const result = body.action === "fila" ? await fila(body)
      : body.action === "enviar" ? await enviar(body)
      : body.action === "falhou" ? await falhou(body)
      : body.action === "planilha" ? await sincronizarPlanilha(body)
      : body.action === "fila_d5" ? await filaEtapa({ etapa: "d5" })
      : body.action === "fila_etapa" ? await filaEtapa(body)
      : body.action === "enviar_d5" || body.action === "enviar_etapa" ? await enviarD5(body)
      : body.action === "falhou_d5" || body.action === "falhou_etapa" ? await falhouD5(body)
      : body.action === "pular_etapa" ? await pularEtapa(body)
      : { error: "ação inválida" };
    return new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("entrega error", (e as Error).message);
    return new Response(JSON.stringify({ error: "falha" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
