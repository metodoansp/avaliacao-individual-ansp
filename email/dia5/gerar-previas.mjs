// Gera as prévias do Dia 5 (HTML das 14 narrativas + imagens de algumas) para validação da Camila.
// Uso: node email/dia5/gerar-previas.mjs <pasta-saida> [CODIGO ...]   (precisa do playwright instalado)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { montarDia5, CODIGOS } from './montar.mjs';

const require = createRequire(path.join(process.cwd(), '/'));
const { chromium } = require('playwright');
const dir = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2] || 'previas-dia5';
const fotos = process.argv.slice(3).length ? process.argv.slice(3) : ['PLA_B', 'REV_A', 'AVANCADO'];
fs.mkdirSync(out, { recursive: true });
const avatar = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, '..', 'camila-avatar.jpg')).toString('base64');

const browser = await chromium.launch();
for (const codigo of CODIGOS) {
  const e = montarDia5({ primeiro: 'Mariana', codigo, data: '16/12/2026', links: { oferta: '#checkout', sair: '#sair' }, imgs: { avatar } });
  fs.writeFileSync(path.join(out, `dia5-${codigo}.html`), e.html);
  if (!fotos.includes(codigo)) continue;
  for (const [nome, vp] of [['celular', { width: 390, height: 800 }], ['computador', { width: 900, height: 800 }]]) {
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2 });
    await page.setContent(e.html, { waitUntil: 'load' });
    await page.screenshot({ path: path.join(out, `dia5-${codigo}-${nome}.png`), fullPage: true });
    await page.close();
  }
}
await browser.close();
console.log('prévias em', out);
