// Dia 5 — "Antes da Farda: histórias de quem aprendeu a passar".
// Lê as 14 narrativas da Camila (narrativas.txt, texto sem alteração) e monta o e-mail em formato de carta pessoal,
// com um único botão. A narrativa é escolhida pelo primeiro código da lista ordenada de pontos de atenção;
// sem pontos de atenção, vai a narrativa do perfil avançado.
import fs from 'node:fs';
import path from 'node:path';
import { IMG_PUBLICAS } from '../montar.mjs';

const dir = path.dirname(new URL(import.meta.url).pathname);
const PRIVACIDADE = 'https://metodoansp.github.io/avaliacao-individual-ansp/privacidade.html';
export const BIBLIOTECA = 'Antes da Farda — Histórias de quem aprendeu a passar';
export const CODIGOS = ['PLA_A', 'PLA_B', 'PLA_C', 'BAN_A', 'BAN_B', 'QUE_A', 'QUE_B', 'QUE_C', 'MAT_A', 'MAT_B', 'MAT_C', 'REV_A', 'REV_B', 'AVANCADO'];

/** { codigo: { assunto, antes: [parágrafos], cta, depois: [parágrafos] } } */
export const NARRATIVAS = (() => {
  const txt = fs.readFileSync(path.join(dir, 'narrativas.txt'), 'utf8').replace(/\r/g, '');
  const out = {};
  for (const bloco of txt.split(/^=== /m).slice(1)) {
    const linhas = bloco.split('\n');
    const codigo = linhas.shift().trim();
    const assunto = linhas.shift().replace(/^ASSUNTO:\s*/, '').trim();
    const paras = linhas.join('\n').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
    const i = paras.findIndex(t => /^\[.+\]$/.test(t));
    if (i < 0) throw new Error(`narrativa ${codigo} sem botão`);
    out[codigo] = { assunto, antes: paras.slice(0, i), cta: paras[i].slice(1, -1), depois: paras.slice(i + 1) };
  }
  for (const c of CODIGOS) if (!out[c]) throw new Error(`falta a narrativa ${c}`);
  return out;
})();

/** Primeiro código da lista ordenada de pontos de atenção (c = resultado de calcular()). */
export function codigoDia5(c, A) {
  if (!c.order?.length) return 'AVANCADO';
  const k = ['PLA', 'BAN', 'QUE', 'MAT', 'REV'][c.order[0]];
  const cod = `${k}_${'ABCDE'[A[k]]}`;
  return NARRATIVAS[cod] ? cod : 'AVANCADO';
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const F = "font-family:'DM Sans',Arial,sans-serif";

/**
 * d = { primeiro, codigo (narrativa), data, links: { oferta, sair, abertura }, imgs }
 * Devolve { html, assunto, texto, narrativa }.
 */
export function montarDia5(d) {
  const n = NARRATIVAS[d.codigo];
  if (!n) throw new Error(`narrativa desconhecida: ${d.codigo}`);
  const imgs = d.imgs || IMG_PUBLICAS;
  const nome = String(d.primeiro || '').trim();
  const troca = t => t.replace(/\{\{primeiro_nome\}\}/g, nome);
  const par = t => `<p style="margin:0 0 18px">${esc(troca(t))}</p>`;
  const href = d.links?.oferta || '#';

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(n.assunto)}</title>
<style>
@media (max-width:620px){ .carta{padding:30px 22px 8px!important} .assin{padding:0 22px 30px!important} .rod{padding:22px!important} body,.fundo{background:#fdfaf7!important} }
</style></head>
<body style="margin:0;padding:0;background:#f2ede6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(troca(n.antes[1] || ''))}</div>
<table role="presentation" class="fundo" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2ede6"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#fdfaf7;border-top:4px solid #c0392b">
    <tr><td class="carta" style="padding:42px 48px 10px;${F};font-size:17px;line-height:1.7;color:#1a1210">
      ${n.antes.map(par).join('\n      ')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 26px"><tr>
        <td align="center" style="background:#c0392b;border-radius:8px">
          <a href="${esc(href)}" style="display:block;padding:17px 18px;${F};font-size:15px;font-weight:700;letter-spacing:.6px;line-height:1.35;color:#fff;text-decoration:none">${esc(n.cta)}</a>
        </td></tr></table>
      ${n.depois.map(par).join('\n      ')}
    </td></tr>
    <tr><td class="assin" style="padding:4px 48px 40px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td valign="middle" style="padding-right:14px"><img src="${esc(imgs.avatar)}" width="58" height="58" alt="Camila Quinderé" style="display:block;border-radius:50%;border:2px solid #e4d9cf"></td>
        <td valign="middle" style="${F};color:#1a1210;line-height:1.45">
          <div style="font-family:'Playfair Display',Georgia,serif;font-size:21px;font-weight:700">Camila Quinderé</div>
          <div style="font-size:14px;color:#4a3c36">Policial | 7x aprovada</div>
          <div style="font-size:12px;letter-spacing:1.4px;text-transform:uppercase;color:#922b21;font-weight:700;margin-top:2px">Aprovação Não é Só Papiro</div>
        </td></tr></table>
    </td></tr>
    <tr><td class="rod" style="background:#1a1210;padding:24px 48px;${F};font-size:12px;line-height:1.7;color:#bda99f">
      Você recebeu este e-mail porque fez a Avaliação Individual ANSP${d.data ? ' em ' + esc(d.data) : ''} e autorizou o contato da ANSP.<br>
      ${d.links?.sair ? `<a href="${esc(d.links.sair)}" style="color:#f2ede6">Não quero mais receber ofertas</a> · ` : ''}<a href="${PRIVACIDADE}" style="color:#f2ede6">Política de Privacidade</a><br>
      <span style="color:#7a6a62">ANSP · Aprovação Não é Só Papiro · Instagram @camila.quindere</span>
    </td></tr>
  </table>
  ${d.links?.abertura ? `<img src="${esc(d.links.abertura)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">` : ''}
</td></tr></table>
</body></html>`;

  const texto = [
    ...n.antes.map(troca), '', `${n.cta}: ${href}`, '', ...n.depois.map(troca), '',
    'Camila Quinderé', 'Policial | 7x aprovada', 'Aprovação Não é Só Papiro', '',
    d.links?.sair ? `Não quero mais receber ofertas: ${d.links.sair}` : '',
  ].join('\n\n').replace(/\n{3,}/g, '\n\n');

  return { html, assunto: n.assunto, texto, narrativa: d.codigo };
}
