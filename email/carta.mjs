// Modelo de "carta pessoal" da Camila (Dia 1, 3, 5 e 7): parágrafos curtos, um único botão, assinatura com foto real.
// Os textos ficam em arquivos .txt, um bloco por e-mail ("=== CODIGO", "ASSUNTO: ...", parágrafos, "[BOTÃO]").
import fs from 'node:fs';
import { IMG_PUBLICAS } from './montar.mjs';

const PRIVACIDADE = 'https://metodoansp.github.io/avaliacao-individual-ansp/privacidade.html';
const esc = s => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const F = "font-family:'DM Sans',Arial,sans-serif";

/** Lê um arquivo de textos: { CODIGO: { assunto, antes: [..], cta, depois: [..] } } */
export function lerBlocos(arquivo) {
  const txt = fs.readFileSync(arquivo, 'utf8').replace(/\r/g, '');
  const out = {};
  for (const bloco of txt.split(/^=== /m).slice(1)) {
    const linhas = bloco.split('\n');
    const codigo = linhas.shift().trim();
    const assunto = linhas.shift().replace(/^ASSUNTO:\s*/, '').trim();
    const paras = linhas.join('\n').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
    const i = paras.findIndex(t => /^\[[^\[].*\]$/.test(t));
    if (i < 0) throw new Error(`${codigo} sem botão`);
    out[codigo] = { assunto, antes: paras.slice(0, i), cta: paras[i].slice(1, -1), depois: paras.slice(i + 1) };
  }
  return out;
}

/**
 * n = bloco; d = { vars: {primeiro_nome, ...}, data, links: { oferta, sair, abertura }, imgs, temPonto, rodape? }
 * Devolve { html, assunto, texto }.
 */
export function montarCarta(n, d) {
  const imgs = d.imgs || IMG_PUBLICAS;
  const vars = d.vars || {};
  const troca = t => t.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m));
  // Linhas condicionais: "?ponto " só com ponto de atenção, "!ponto " só sem.
  const filtra = arr => arr.filter(t => !(t.startsWith('?ponto ') && !d.temPonto) && !(t.startsWith('!ponto ') && d.temPonto))
    .map(t => t.replace(/^[?!]ponto /, ''));
  const html1 = t => {
    const s = troca(t);
    if (/^\[\[[\s\S]*\]\]$/.test(s)) return `<div style="background:#f2ede6;border-left:3px solid #c0392b;border-radius:6px;padding:14px 18px;margin:0 0 18px;font-weight:700;color:#922b21">${esc(s.slice(2, -2)).replace(/\n/g, '<br>')}</div>`;
    if (s.startsWith('> ')) return `<div style="font-family:'Playfair Display',Georgia,serif;font-style:italic;font-size:21px;line-height:1.45;color:#1a1210;border-left:3px solid #c0392b;padding:2px 0 2px 18px;margin:0 0 20px">“${esc(s.slice(2).replace(/[.!\s]+$/, ''))}”.</div>`;
    return `<p style="margin:0 0 18px">${esc(s)}</p>`;
  };
  const txt1 = t => { const s = troca(t); return s.startsWith('[[') ? s.slice(2, -2) : s.startsWith('> ') ? `“${s.slice(2)}”` : s; };
  const antes = filtra(n.antes), depois = filtra(n.depois);
  const href = d.links?.oferta || '#';
  const assunto = troca(n.assunto);

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(assunto)}</title>
<style>
@media (max-width:620px){ .carta{padding:30px 22px 8px!important} .assin{padding:0 22px 30px!important} .rod{padding:22px!important} body,.fundo{background:#fdfaf7!important} }
</style></head>
<body style="margin:0;padding:0;background:#f2ede6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(txt1(antes[1] || ''))}</div>
<table role="presentation" class="fundo" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2ede6"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#fdfaf7;border-top:4px solid #c0392b">
    <tr><td class="carta" style="padding:42px 48px 10px;${F};font-size:17px;line-height:1.7;color:#1a1210">
      ${antes.map(html1).join('\n      ')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 26px"><tr>
        <td align="center" style="background:#c0392b;border-radius:8px">
          <a href="${esc(href)}" style="display:block;padding:17px 18px;${F};font-size:15px;font-weight:700;letter-spacing:.6px;line-height:1.35;color:#fff;text-decoration:none">${esc(n.cta)}</a>
        </td></tr></table>
      ${depois.map(html1).join('\n      ')}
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
      ${d.rodape ? esc(d.rodape) : `Você recebeu este e-mail porque fez a Avaliação Individual ANSP${d.data ? ' em ' + esc(d.data) : ''} e autorizou o contato da ANSP.`}<br>
      ${d.links?.sair ? `<a href="${esc(d.links.sair)}" style="color:#f2ede6">Não quero mais receber ofertas</a> · ` : ''}<a href="${PRIVACIDADE}" style="color:#f2ede6">Política de Privacidade</a><br>
      <span style="color:#7a6a62">ANSP · Aprovação Não é Só Papiro · Instagram @camila.quindere</span>
    </td></tr>
  </table>
  ${d.links?.abertura ? `<img src="${esc(d.links.abertura)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">` : ''}
</td></tr></table>
</body></html>`;

  const texto = [
    ...antes.map(txt1), `${n.cta}: ${href}`, ...depois.map(txt1),
    'Camila Quinderé\nPolicial | 7x aprovada\nAprovação Não é Só Papiro',
    d.links?.sair ? `Não quero mais receber ofertas: ${d.links.sair}` : '',
  ].filter(Boolean).join('\n\n');
  return { html, assunto, texto };
}
