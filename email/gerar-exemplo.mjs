// Gera os dois exemplos do e-mail (sem compra e já comprou) com os dados fictícios da Mariana.
// Uso: node email/gerar-exemplo.mjs <pasta-de-saida>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/pwtest/');
const { chromium } = require('playwright-core');

const dir = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2] || '/tmp/email-out';
fs.mkdirSync(out, { recursive: true });
const tpl = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
const b64 = f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const P = 'font-family:\'DM Sans\',Arial,sans-serif;font-size:16px;line-height:1.7;color:#1a1210';
const p = t => `<p style="margin:0 0 16px">${t}</p>`;

const M = {
  nome: 'Mariana Silva', primeiro: 'Mariana', concurso: 'Polícia Penal de Pernambuco', codigo: 'AV-7K3P',
  ipe: 30, faixa: 'Preparação sem direcionamento',
  destaque: 'Você já fez prova e não conquistou a vaga, e hoje ainda não mede os seus acertos. Sem saber onde os pontos foram perdidos, fica mais difícil corrigir a estratégia.',
  prioridades: [
    ['Você quase não revisa', 'Use questões e recuperação ativa para identificar lacunas; priorize os erros e conteúdos relevantes.', '5A — Como iniciar a revisão ativa'],
    ['Cronograma que não cabe na sua vida', 'Reduza a carga do cronograma e teste uma versão sustentável nesta semana.', '1B — Ajuste de cronograma'],
    ['Você faz questões, mas não mede', 'Registre o percentual por matéria e identifique os assuntos que precisam de reforço.', '3B — Planilha e monitoramento'],
  ],
  sonho: 'Dar uma vida mais tranquila para minha família e conquistar minha farda',
};

const prioridades = M.prioridades.map((x, i) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;border:1px solid #e4d9cf;border-radius:10px;background:#fff"><tr>
    <td width="54" valign="top" style="padding:16px 0 16px 18px;font-family:'Playfair Display',Georgia,serif;font-size:24px;font-weight:700;color:#c0392b">0${i + 1}</td>
    <td valign="top" style="padding:16px 18px 16px 6px;font-family:'DM Sans',Arial,sans-serif;font-size:14px;line-height:1.55;color:#4a3c36">
      <div style="font-size:16px;font-weight:700;color:#1a1210;margin-bottom:4px">${esc(x[0])}</div>
      <span style="color:#922b21;font-weight:700">Faça isso esta semana:</span> ${esc(x[1])}
    </td></tr></table>`).join('');

const abertura = (comprou) => `
  ${p(`Oi, ${M.primeiro}!`)}
  ${p('Aqui é a Camila Quinderé.')}
  ${comprou
    ? p('Que bom ter você no Bizus de Ouro! Sua Avaliação Individual ANSP está pronta e estou te enviando o relatório completo em anexo.')
    : p('Sua Avaliação Individual ANSP está pronta e estou te enviando o relatório completo em anexo.')}
  ${p('Guarde esse material. Ele representa o momento atual da sua preparação e mostra os pontos que merecem sua atenção a partir de agora.')}
  <p style="margin:0 0 4px">Seu Índice de Preparação Estratégica foi de <b>${M.ipe} de 100</b>.</p>`;

const sonhoBloco = (comprou) => `
  <tr><td style="padding:30px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a1210"><tr>
      <td class="px" style="padding:38px 44px;font-family:'DM Sans',Arial,sans-serif;font-size:16px;line-height:1.7;color:#f2ede6">
        <div style="font-size:11px;letter-spacing:2.4px;font-weight:700;color:#c0392b;text-transform:uppercase;margin-bottom:14px">Volte ao que você nos disse</div>
        ${p('Mas quero voltar a uma coisa que você me contou durante a avaliação.')}
        ${p('Quando perguntei o que mudaria na sua vida no dia da aprovação, você respondeu:')}
        <div style="font-family:'Playfair Display',Georgia,serif;font-style:italic;font-size:22px;line-height:1.45;color:#fdfaf7;margin:6px 0 22px">“${esc(M.sonho)}”.</div>
        ${comprou
          ? p('Você já tomou uma decisão que aproxima você dele. Agora o diagnóstico e o plano estão nas suas mãos.')
          : `${p('Agora quero te fazer outra pergunta.')}
             <div style="font-family:'Playfair Display',Georgia,serif;font-size:24px;line-height:1.3;font-weight:700;color:#fff;margin:4px 0 4px">Esse sonho está realmente nas suas prioridades ou continua apenas nas suas palavras?</div>`}
      </td></tr></table>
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
        <div style="font-size:14px;color:#4a3c36;margin-bottom:6px">Pelo resultado da sua avaliação, recomendo que comece por:</div>
        <div style="background:#f2ede6;border-radius:8px;padding:12px 16px;font-size:15px;font-weight:700;color:#922b21;margin-bottom:22px">${esc(M.prioridades[0][2])}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a1210;border-radius:12px"><tr>
          <td align="center" style="padding:22px 16px;font-family:'DM Sans',Arial,sans-serif;color:#f2ede6">
            <div style="font-size:11px;letter-spacing:2px;color:#bda99f;text-transform:uppercase">30 dias de direcionamento por</div>
            <div class="price" style="font-family:'Playfair Display',Georgia,serif;font-size:46px;font-weight:700;color:#fff;line-height:1.15;margin:4px 0 0">menos de R$&nbsp;0,50</div>
            <div style="font-size:12px;letter-spacing:2px;color:#c0392b;font-weight:700">POR DIA</div>
            <div style="font-size:15px;margin-top:12px">R$ 14,90 · Pagamento único. Sem mensalidade.</div>
          </td></tr></table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px"><tr>
          <td align="center" style="background:#c0392b;border-radius:10px">
            <a href="{{link_oferta}}" style="display:block;padding:18px 16px;font-family:'DM Sans',Arial,sans-serif;font-size:15px;font-weight:700;letter-spacing:1px;color:#fff;text-decoration:none">QUERO MEU PLANO DE EVOLUÇÃO</a>
          </td></tr></table>
      </td></tr></table>
  </td></tr>
  <tr><td class="px" style="padding:24px 44px 0;${P}">
    ${p('Você já deu um primeiro passo importante: descobriu o que precisa mudar.')}
    ${p('Agora é hora de transformar essa informação em atitude.')}
    <p style="margin:0;font-weight:700">Bora fazer esse sonho caber na sua vida?</p>
  </td></tr>`;

const compradorBloco = `
  <tr><td class="px" style="padding:32px 44px 4px;${P}">
    ${p('Para tirar o máximo do Bizus de Ouro, comece pelos protocolos nesta ordem, que é a ordem das suas prioridades:')}
  </td></tr>
  <tr><td class="px" style="padding:0 44px 6px">
    ${M.prioridades.map((x, i) => `<div style="font-family:'DM Sans',Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1210;padding:12px 16px;margin-bottom:8px;background:#f2ede6;border-radius:8px"><b style="color:#c0392b">${i + 1}º</b>&nbsp; ${esc(x[2])}</div>`).join('')}
  </td></tr>
  <tr><td class="px" style="padding:16px 44px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td align="center" style="background:#c0392b;border-radius:10px">
        <a href="{{link_acesso}}" style="display:block;padding:18px 16px;font-family:'DM Sans',Arial,sans-serif;font-size:15px;font-weight:700;letter-spacing:1px;color:#fff;text-decoration:none">ACESSAR MEU BIZUS DE OURO</a>
      </td></tr></table>
  </td></tr>
  <tr><td class="px" style="padding:24px 44px 0;${P}">
    <p style="margin:0;font-weight:700">Bora fazer esse sonho caber na sua vida?</p>
  </td></tr>`;

const ps = (comprou) => `<tr><td class="px" style="padding:14px 44px 34px;font-family:'DM Sans',Arial,sans-serif;font-size:14px;line-height:1.65;color:#4a3c36">
  <b>P.S.:</b> ${comprou
    ? 'Seu relatório individual está anexo a este e-mail. Use as três prioridades dele como ponto de partida e volte a ele quando quiser medir a sua evolução.'
    : 'Seu relatório individual está anexo a este e-mail. Mesmo que você decida não adquirir o Bizus de Ouro agora, utilize as orientações gratuitas que recebeu. Quero que essa avaliação já faça diferença na sua preparação.'}
</td></tr>`;

const rodape = (comprou) => `Você recebeu este e-mail porque fez a Avaliação Individual ANSP em 16/12/2026${comprou ? '' : ' e autorizou o contato da ANSP'}.<br>
  ${comprou ? '' : '<a href="{{link_descadastro}}" style="color:#f2ede6">Não quero mais receber ofertas</a> · '}<a href="https://metodoansp.github.io/avaliacao-individual-ansp/privacidade.html" style="color:#f2ede6">Política de Privacidade</a><br>
  <span style="color:#7a6a62">ANSP · Aprovação Não é Só Papiro · Instagram @camila.quindere</span>`;

function montar(comprou, imgs) {
  const v = {
    assunto: comprou ? `${M.primeiro}, seu Bizus de Ouro e seu Raio X estão prontos.` : `${M.primeiro}, agora você sabe o que precisa mudar.`,
    preheader: `Seu IPE foi ${M.ipe} de 100. O relatório completo está em anexo.`,
    titulo_capa: 'Raio X da sua preparação.',
    nome: esc(M.nome), concurso: esc(M.concurso), codigo: M.codigo, ipe: M.ipe, faixa: esc(M.faixa),
    destaque_individual: esc(M.destaque), pontos_de_atencao: prioridades,
    arquivo_pdf: 'Raio-X-ANSP-Mariana.pdf',
    corpo_abertura: abertura(comprou),
    bloco_final: sonhoBloco(comprou) + (comprou ? compradorBloco : ofertaBloco),
    ps: ps(comprou), rodape: rodape(comprou),
    img_hero: imgs.hero, img_avatar: imgs.avatar,
    link_oferta: '#checkout', link_acesso: '#acesso', link_descadastro: '#descadastro',
  };
  let h = tpl;
  for (let i = 0; i < 2; i++) h = h.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in v ? v[k] : m));
  return { html: h, assunto: v.assunto, preheader: v.preheader };
}

// Moldura de caixa de entrada só para a apresentação
function moldura(e) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;background:#e9e6e2;font-family:Arial,sans-serif}
  .bar{max-width:640px;margin:0 auto;padding:18px 20px 12px;background:#fff;border-bottom:1px solid #ddd}
  .s{font-size:20px;color:#202124;margin-bottom:10px}.f{font-size:13px;color:#5f6368}.f b{color:#202124}</style></head><body>
  <div class="bar"><div class="s">${esc(e.assunto)}</div><div class="f"><b>Camila Quinderé | ANSP</b> &lt;metodoansp@…&gt; · para Mariana<br>📎 1 anexo · Raio-X-ANSP-Mariana.pdf</div></div>
  <iframe srcdoc="${esc(e.html)}" style="display:block;margin:0 auto;border:0;width:100%;max-width:640px;height:4000px"></iframe></body></html>`;
}

const imgs = { hero: b64('camila-hero.jpg'), avatar: b64('camila-avatar.jpg') };
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [comprou, nome] of [[false, 'email-sem-compra'], [true, 'email-comprador']]) {
  const e = montar(comprou, imgs);
  fs.writeFileSync(path.join(out, nome + '.html'), e.html);
  for (const [w, suf] of [[640, 'computador'], [390, 'celular']]) {
    const pg = await br.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
    await pg.setContent(moldura(e), { waitUntil: 'networkidle' });
    const fr = pg.frames()[1];
    await fr.evaluate(() => document.fonts.ready);
    const hgt = await fr.evaluate(() => document.querySelector('body > table').getBoundingClientRect().height + 4);
    await pg.evaluate(h => { document.querySelector('iframe').style.height = h + 'px'; }, hgt);
    await pg.screenshot({ path: path.join(out, `${nome}-${suf}.png`), fullPage: true });
    await pg.close();
  }
}
await br.close();
console.log('ok', out);
