// Gera os exemplos do e-mail (com oferta, comprador e sem oferta) com os dados fictícios da Mariana.
// Uso: node email/gerar-exemplo.mjs <pasta-de-saida>   (precisa do playwright-core instalado)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { montarEmail } from './montar.mjs';
const require = createRequire(path.join(process.cwd(), '/'));
const { chromium } = require('playwright-core');

const dir = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2] || '/tmp/email-out';
fs.mkdirSync(out, { recursive: true });
const b64 = f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const M = {
  nome: 'Mariana Silva', primeiro: 'Mariana', concurso: 'Polícia Penal de Pernambuco', codigo: 'AV-7K3P',
  ipe: 30, faixa: 'Preparação sem direcionamento', data: '16/12/2026',
  destaque: 'Você já fez prova e não conquistou a vaga, e hoje ainda não mede os seus acertos. Sem saber onde os pontos foram perdidos, fica mais difícil corrigir a estratégia.',
  prioridades: [
    ['Você quase não revisa', 'Use questões e recuperação ativa para identificar lacunas; priorize os erros e conteúdos relevantes.', '5A — Como iniciar a revisão ativa'],
    ['Cronograma que não cabe na sua vida', 'Reduza a carga do cronograma e teste uma versão sustentável nesta semana.', '1B — Ajuste de cronograma'],
    ['Você faz questões, mas não mede', 'Registre o percentual por matéria e identifique os assuntos que precisam de reforço.', '3B — Planilha e monitoramento'],
  ],
  sonho: 'Dar uma vida mais tranquila para minha família e conquistar minha farda',
  links: { oferta: '#checkout', sair: '#descadastro', acesso: '#acesso' },
  imgs: { hero: b64('camila-hero.jpg'), avatar: b64('camila-avatar.jpg') },
};

function moldura(e) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;background:#e9e6e2;font-family:Arial,sans-serif}
  .bar{max-width:640px;margin:0 auto;padding:18px 20px 12px;background:#fff;border-bottom:1px solid #ddd}
  .s{font-size:20px;color:#202124;margin-bottom:10px}.f{font-size:13px;color:#5f6368}.f b{color:#202124}</style></head><body>
  <div class="bar"><div class="s">${esc(e.assunto)}</div><div class="f"><b>Camila Quinderé | ANSP</b> · para Mariana<br>📎 1 anexo · ${esc(e.arquivo)}</div></div>
  <iframe srcdoc="${esc(e.html)}" style="display:block;margin:0 auto;border:0;width:100%;max-width:640px;height:4000px"></iframe></body></html>`;
}

const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [nome, extra] of [['email-sem-compra', { oferta: true }], ['email-comprador', { comprou: true }], ['email-sem-aceite', {}]]) {
  const e = montarEmail({ ...M, ...extra });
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
