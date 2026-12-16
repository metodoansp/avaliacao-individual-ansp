// Monta o e-mail da devolutiva (HTML para clientes de e-mail) a partir dos dados de uma avaliação.
// Três versões: com oferta (aceite comercial e não comprou), comprador (ordem dos protocolos) e sem oferta.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
const TPL = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
export const IMG_PUBLICAS = {
  hero: 'https://metodoansp.github.io/avaliacao-individual-ansp/email/camila-hero.jpg',
  avatar: 'https://metodoansp.github.io/avaliacao-individual-ansp/email/camila-avatar.jpg',
};
const PRIVACIDADE = 'https://metodoansp.github.io/avaliacao-individual-ansp/privacidade.html';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const P = "font-family:'DM Sans',Arial,sans-serif;font-size:16px;line-height:1.7;color:#1a1210";
const p = t => `<p style="margin:0 0 16px">${t}</p>`;
const botao = (href, txt) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
  <td align="center" style="background:#c0392b;border-radius:10px">
    <a href="${esc(href)}" style="display:block;padding:18px 16px;font-family:'DM Sans',Arial,sans-serif;font-size:15px;font-weight:700;letter-spacing:1px;color:#fff;text-decoration:none">${txt}</a>
  </td></tr></table>`;

/**
 * d = { nome, primeiro, concurso, codigo, ipe, faixa, destaque, prioridades: [[titulo, acao, protocolo]],
 *       sonho, data, comprou, oferta, links: { oferta, sair, acesso }, imgs: { hero, avatar } }
 */
export function montarEmail(d) {
  const tipo = d.comprou ? 'comprador' : d.oferta ? 'oferta' : 'sem-oferta';
  const imgs = d.imgs || IMG_PUBLICAS;
  const sonho = String(d.sonho || '').trim().replace(/[.!\s]+$/, '');

  const prioridades = (d.prioridades || []).map((x, i) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;border:1px solid #e4d9cf;border-radius:10px;background:#fff"><tr>
    <td width="54" valign="top" style="padding:16px 0 16px 18px;font-family:'Playfair Display',Georgia,serif;font-size:24px;font-weight:700;color:#c0392b">0${i + 1}</td>
    <td valign="top" style="padding:16px 18px 16px 6px;font-family:'DM Sans',Arial,sans-serif;font-size:14px;line-height:1.55;color:#4a3c36">
      <div style="font-size:16px;font-weight:700;color:#1a1210;margin-bottom:4px">${esc(x[0])}</div>
      <span style="color:#922b21;font-weight:700">Faça isso esta semana:</span> ${esc(x[1])}
    </td></tr></table>`).join('')
    || `<div style="${P}">Nenhum dos cinco hábitos ficou abaixo do máximo. Continue acompanhando o seu desempenho.</div>`;

  const abertura = `
  ${p(`Oi, ${esc(d.primeiro)}!`)}
  ${p('Aqui é a Camila Quinderé.')}
  ${d.comprou
    ? p('Que bom ter você no Bizus de Ouro! Sua Avaliação Individual ANSP está pronta e estou te enviando o relatório completo em anexo.')
    : d.lovable
      ? p('Você fez a Avaliação Individual ANSP e pediu a sua devolutiva. Ela está pronta, e estou te enviando o relatório completo em anexo.')
      : p('Sua Avaliação Individual ANSP está pronta e estou te enviando o relatório completo em anexo.')}
  ${p('Guarde esse material. Ele representa o momento atual da sua preparação e mostra os pontos que merecem sua atenção a partir de agora.')}
  <p style="margin:0 0 4px">Seu Índice de Preparação Estratégica foi de <b>${esc(d.ipe)} de 100</b>.</p>`;

  const sonhoBloco = sonho ? `
  <tr><td style="padding:30px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a1210"><tr>
      <td class="px" style="padding:38px 44px;font-family:'DM Sans',Arial,sans-serif;font-size:16px;line-height:1.7;color:#f2ede6">
        <div style="font-size:11px;letter-spacing:2.4px;font-weight:700;color:#c0392b;text-transform:uppercase;margin-bottom:14px">Volte ao que você nos disse</div>
        ${p('Mas quero voltar a uma coisa que você me contou durante a avaliação.')}
        ${p('Quando perguntei o que mudaria na sua vida no dia da aprovação, você respondeu:')}
        <div style="font-family:'Playfair Display',Georgia,serif;font-style:italic;font-size:22px;line-height:1.45;color:#fdfaf7;margin:6px 0 22px">“${esc(sonho)}”.</div>
        ${d.comprou
          ? p('Você já tomou uma decisão que aproxima você dele. Agora o diagnóstico e o plano estão nas suas mãos.')
          : `${p('Agora quero te fazer outra pergunta.')}
             <div style="font-family:'Playfair Display',Georgia,serif;font-size:24px;line-height:1.3;font-weight:700;color:#fff;margin:4px 0 4px">Esse sonho está realmente nas suas prioridades ou continua apenas nas suas palavras?</div>`}
      </td></tr></table>
  </td></tr>` : '';

  const fechamento = `
  <tr><td class="px" style="padding:24px 44px 0;${P}">
    ${p('Você já deu um primeiro passo importante: descobriu o que precisa mudar.')}
    ${p('Agora é hora de transformar essa informação em atitude.')}
    <p style="margin:0;font-weight:700">Bora fazer esse sonho caber na sua vida?</p>
  </td></tr>`;

  const ofertaBloco = `
  <tr><td class="px" style="padding:32px 44px 4px;${P}">
    ${p('Eu sei que estudar para concurso não é simples. Foram sete aprovações e muitas lições aprendidas no caminho até aqui.')}
    ${p('Uma das mais importantes foi entender que vontade, sozinha, não corrige uma estratégia que não está funcionando.')}
    ${p('Por isso, preparei o <b>Bizus de Ouro — Seu plano de evolução nos estudos.</b>')}
    ${p('Nele, você encontrará orientações práticas para trabalhar os mesmos cinco hábitos que acabamos de avaliar, incluindo modelos de planejamento, estratégias de banca, análise de questões, seleção de materiais e revisão direcionada pelo desempenho.')}
    <p style="margin:0">Você também terá um plano de ação para os próximos 30 dias.</p>
  </td></tr>
  <tr><td class="px" style="padding:22px 44px 6px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:2px solid #c0392b;border-radius:14px;background:#fff"><tr>
      <td style="padding:28px 28px 30px;font-family:'DM Sans',Arial,sans-serif;color:#1a1210">
        <div style="font-size:11px;letter-spacing:2.4px;font-weight:700;color:#c0392b;text-transform:uppercase">Método ANSP · Bizus de Ouro</div>
        <div style="font-family:'Playfair Display',Georgia,serif;font-size:25px;font-weight:700;line-height:1.2;margin:8px 0 16px">Seu plano de evolução nos estudos.</div>
        ${d.prioridades?.length ? `<div style="font-size:14px;color:#4a3c36;margin-bottom:6px">Pelo resultado da sua avaliação, recomendo que comece por:</div>
        <div style="background:#f2ede6;border-radius:8px;padding:12px 16px;font-size:15px;font-weight:700;color:#922b21;margin-bottom:22px">${esc(d.prioridades[0][2])}</div>` : ''}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a1210;border-radius:12px"><tr>
          <td align="center" style="padding:22px 16px;font-family:'DM Sans',Arial,sans-serif;color:#f2ede6">
            <div style="font-size:11px;letter-spacing:2px;color:#bda99f;text-transform:uppercase">30 dias de direcionamento por</div>
            <div class="price" style="font-family:'Playfair Display',Georgia,serif;font-size:46px;font-weight:700;color:#fff;line-height:1.15;margin:4px 0 0">menos de R$&nbsp;0,50</div>
            <div style="font-size:12px;letter-spacing:2px;color:#c0392b;font-weight:700">POR DIA</div>
            <div style="font-size:15px;margin-top:12px">R$ 14,90 · Pagamento único. Sem mensalidade.</div>
          </td></tr></table>
        <div style="margin-top:20px">${botao(d.links?.oferta || '#', 'QUERO MEU PLANO DE EVOLUÇÃO')}</div>
      </td></tr></table>
  </td></tr>` + fechamento;

  const compradorBloco = `
  <tr><td class="px" style="padding:32px 44px 4px;${P}">
    ${p('Para tirar o máximo do Bizus de Ouro, comece pelos protocolos nesta ordem, que é a ordem das suas prioridades:')}
  </td></tr>
  <tr><td class="px" style="padding:0 44px 6px">
    ${(d.prioridades || []).map((x, i) => `<div style="font-family:'DM Sans',Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1210;padding:12px 16px;margin-bottom:8px;background:#f2ede6;border-radius:8px"><b style="color:#c0392b">${i + 1}º</b>&nbsp; ${esc(x[2])}</div>`).join('')}
  </td></tr>
  ${d.links?.acesso ? `<tr><td class="px" style="padding:16px 44px 0">${botao(d.links.acesso, 'ACESSAR MEU BIZUS DE OURO')}</td></tr>` : ''}
  <tr><td class="px" style="padding:24px 44px 0;${P}">
    <p style="margin:0;font-weight:700">Bora fazer esse sonho caber na sua vida?</p>
  </td></tr>`;

  const ps = `<tr><td class="px" style="padding:14px 44px 34px;font-family:'DM Sans',Arial,sans-serif;font-size:14px;line-height:1.65;color:#4a3c36">
  <b>P.S.:</b> ${tipo === 'comprador'
    ? 'Seu relatório individual está anexo a este e-mail. Use as três prioridades dele como ponto de partida e volte a ele quando quiser medir a sua evolução.'
    : tipo === 'oferta'
      ? 'Seu relatório individual está anexo a este e-mail. Mesmo que você decida não adquirir o Bizus de Ouro agora, utilize as orientações gratuitas que recebeu. Quero que essa avaliação já faça diferença na sua preparação.'
      : 'Seu relatório individual está anexo a este e-mail. Utilize as orientações gratuitas que recebeu. Quero que essa avaliação já faça diferença na sua preparação.'}
</td></tr>`;

  const rodape = `Você recebeu este e-mail porque fez a Avaliação Individual ANSP${d.data ? ' em ' + esc(d.data) : ''}${d.lovable ? ' e pediu a sua devolutiva' : tipo === 'oferta' ? ' e autorizou o contato da ANSP' : ''}.<br>
  ${tipo === 'oferta' && d.links?.sair ? `<a href="${esc(d.links.sair)}" style="color:#f2ede6">Não quero mais receber ofertas</a> · ` : ''}<a href="${PRIVACIDADE}" style="color:#f2ede6">Política de Privacidade</a><br>
  <span style="color:#7a6a62">ANSP · Aprovação Não é Só Papiro · Instagram @camila.quindere</span>`;

  const assunto = d.comprou ? `${d.primeiro}, seu Bizus de Ouro e seu Raio X estão prontos.` : `${d.primeiro}, agora você sabe o que precisa mudar.`;
  const v = {
    assunto: esc(assunto),
    preheader: esc(`Seu IPE foi ${d.ipe} de 100. O relatório completo está em anexo.`),
    titulo_capa: 'Raio X da sua preparação.',
    nome: esc(d.nome), concurso: esc(d.concurso), codigo: esc(d.codigo), ipe: esc(d.ipe), faixa: esc(d.faixa),
    destaque_individual: esc(d.destaque), pontos_de_atencao: prioridades,
    arquivo_pdf: esc(arquivoPdf(d)),
    corpo_abertura: abertura,
    bloco_final: sonhoBloco + (tipo === 'comprador' ? compradorBloco : tipo === 'oferta' ? ofertaBloco : fechamento),
    ps, rodape, img_hero: imgs.hero, img_avatar: imgs.avatar,
  };
  let html = TPL;
  for (let i = 0; i < 2; i++) html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in v ? v[k] : m));

  const texto = [
    `Oi, ${d.primeiro}!`, '', 'Aqui é a Camila Quinderé.', '',
    'Sua Avaliação Individual ANSP está pronta e o relatório completo está em anexo.', '',
    `Seu Índice de Preparação Estratégica foi de ${d.ipe} de 100.`, '',
    ...(d.prioridades || []).map((x, i) => `${i + 1}. ${x[0]}: ${x[1]}`), '',
    tipo === 'oferta' ? `Bizus de Ouro, R$ 14,90 (menos de R$ 0,50 por dia): ${d.links?.oferta}` : '',
    '', 'Camila Quinderé · Aprovação Não é Só Papiro',
    tipo === 'oferta' && d.links?.sair ? `Não quero mais receber ofertas: ${d.links.sair}` : '',
  ].join('\n');
  return { html, assunto, texto, tipo, arquivo: arquivoPdf(d) };
}

export function arquivoPdf(d) {
  const n = String(d.primeiro || 'ANSP').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '');
  return `Raio-X-ANSP-${n || 'Avaliacao'}.pdf`;
}
