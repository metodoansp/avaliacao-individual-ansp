// Robô de entrega (roda no GitHub Actions a cada 5 minutos).
// 1. Pede ao servidor quem concluiu a avaliação há mais de 30 minutos e ainda não recebeu o PDF.
// 2. Gera o relatório de 5 páginas com o template aprovado e monta o e-mail.
// 3. Devolve PDF + e-mail ao servidor, que envia pelo Gmail. Nenhum dado pessoal fica salvo aqui.
import path from 'node:path';
import { createRequire } from 'node:module';
import { respostasDaLinha, calcular, dataBR, dataCurta } from './dados.mjs';
import { montarEmail } from '../email/montar.mjs';
import { montarDia5, codigoDia5 } from '../email/dia5/montar.mjs';
import { montarEtapa, etapaSeAplica } from '../email/sequencia/montar.mjs';
import { montarBoasVindas } from '../email/boasvindas/montar.mjs';

const require = createRequire(path.join(process.cwd(), '/'));
const { chromium } = require('playwright-core');

const URL_ = process.env.WORKER_URL;
const KEY = process.env.WORKER_KEY; // só para teste local; no GitHub Actions usa o token OIDC
if (!URL_) { console.error('WORKER_URL é obrigatório'); process.exit(1); }

async function credencial() {
  if (KEY) return { 'x-worker-key': KEY };
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error('sem credencial: rode no GitHub Actions com id-token: write');
  const r = await fetch(`${u}&audience=ansp-entrega`, { headers: { Authorization: `bearer ${t}` } });
  const { value } = await r.json();
  return { Authorization: `Bearer ${value}` };
}
const TEMPLATE = 'file://' + path.resolve(path.dirname(new URL(import.meta.url).pathname), 'template.html');

async function api(body) {
  const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', ...(await credencial()) }, body: JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`servidor ${r.status}: ${t.slice(0, 200)}`);
  return JSON.parse(t);
}

let ok = 0, falhas = 0;
const { itens } = await api({ action: 'fila' });
console.log(`PDF na fila: ${itens.length}`);
if (itens.length) await entregarPdfs(itens);
for (const etapa of ['bv0', 'bv3', 'd1', 'd3', 'd5', 'd7']) await sequencia(etapa);
try { const p = await api({ action: 'planilha' }); console.log(`planilha: ${p.copiadas} linha(s)`); } catch (e) { console.log(`planilha: ${e.message}`); }
console.log(`enviados: ${ok} · falhas: ${falhas}`);
if (falhas && !ok) process.exit(1);

async function entregarPdfs(itens) {
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const r of itens) {
  try {
    const A = respostasDaLinha(r);
    const c = calcular(A);
    const primeiro = String(r.nome_completo).trim().split(/\s+/)[0];
    const oferta = r.email_oferta === true && r.comprou !== true;
    const report = {
      name: r.nome_completo, contest: r.concurso, code: r.codigo, date: dataBR(r.criado_em), total: c.total, v: c.v, order: c.order,
      zone: c.zone, highlight: c.highlight, items: c.items, detail: c.detail, dream: String(r.sonho || '').replace(/[.!\s]+$/, ''),
      offer: oferta, bought: r.comprou === true, offerUrl: r.link_oferta,
    };
    const page = await browser.newPage();
    await page.addInitScript(x => { window.REPORT = x; }, report);
    await page.goto(TEMPLATE);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
    await page.close();

    const e = montarEmail({
      nome: r.nome_completo, primeiro, concurso: r.concurso, codigo: r.codigo, ipe: c.total, faixa: c.zone,
      destaque: c.highlight, prioridades: c.items.map(d => [d[0], d[2], d[3]]), sonho: r.sonho,
      data: dataCurta(r.criado_em), comprou: r.comprou === true, oferta, lovable: r.ambiente === 'lovable',
      links: { oferta: r.link_oferta, sair: r.link_sair },
    });
    const res = await api({ action: 'enviar', id: r.id, assunto: e.assunto, html: e.html, texto: e.texto, arquivo: e.arquivo, pdf: Buffer.from(pdf).toString('base64') });
    if (res.ok) { ok++; console.log(`${r.codigo}: enviado (${e.tipo})`); }
    else { falhas++; console.log(`${r.codigo}: não enviado (${res.motivo})`); }
  } catch (err) {
    falhas++;
    console.log(`${r.codigo}: erro ${err.message}`);
    try { await api({ action: 'falhou', id: r.id, erro: err.message }); } catch { /* volta sozinho depois de 20 min */ }
  }
}
await browser.close();
}

// Sequência pós-avaliação (Dia 1, 3, 5 "Antes da Farda" e 7). O servidor só devolve gente quando a etapa estiver ligada.
async function sequencia(etapa) {
  const { itens, modo } = await api({ action: 'fila_etapa', etapa });
  console.log(`${etapa} (${modo}): ${itens.length}`);
  for (const r of itens) {
    try {
      const A = respostasDaLinha(r);
      const c = calcular(A);
      const primeiro = String(r.nome_completo).trim().split(/\s+/)[0];
      const links = { oferta: r.link_oferta, sair: r.link_sair, abertura: r.link_abertura };
      const rodape = r.ambiente === 'lovable' ? `Você recebeu este e-mail porque fez a Avaliação Individual ANSP em ${dataCurta(r.criado_em)} e pediu a sua devolutiva.` : undefined;
      if (etapa.startsWith('d') && etapa !== 'd5' && !etapaSeAplica(etapa, c, r.sonho)) {
        await api({ action: 'pular_etapa', envio_id: r.envio_id, motivo: etapa === 'd1' ? 'sem ponto de atenção' : 'sem sonho' });
        console.log(`${r.codigo}: ${etapa} pulado`);
        continue;
      }
      const e = etapa.startsWith('bv')
        ? montarBoasVindas({ etapa, primeiro, c, data: dataCurta(r.criado_em), links: { oferta: r.link_oferta, abertura: r.link_abertura } })
        : etapa === 'd5'
        ? montarDia5({ primeiro, codigo: codigoDia5(c, A), data: dataCurta(r.criado_em), links, rodape })
        : montarEtapa({ etapa, primeiro, c, sonho: r.sonho, data: dataCurta(r.criado_em), links, rodape });
      const res = await api({ action: 'enviar_etapa', envio_id: r.envio_id, narrativa: e.narrativa, assunto: e.assunto, html: e.html, texto: e.texto });
      if (res.ok) { ok++; console.log(`${r.codigo}: ${etapa} enviado (${e.narrativa})`); }
      else { falhas++; console.log(`${r.codigo}: ${etapa} não enviado (${res.motivo})`); }
    } catch (err) {
      falhas++;
      console.log(`${r.codigo}: ${etapa} erro ${err.message}`);
      try { await api({ action: 'falhou_etapa', envio_id: r.envio_id, erro: err.message }); } catch { /* volta sozinho depois de 20 min */ }
    }
  }
}
