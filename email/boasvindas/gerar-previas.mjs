// Prévias das boas-vindas (BV0, BV3) com dados fictícios (Mariana). Uso: node email/sequencia/gerar-previas.mjs <pasta-saida>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { montarBoasVindas } from './montar.mjs';
import { calcular } from '../../relatorio/dados.mjs';

const require = createRequire(path.join(process.cwd(), '/'));
const { chromium } = require('playwright');
const dir = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2] || 'previas-boasvindas';
fs.mkdirSync(out, { recursive: true });
const avatar = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, '..', 'camila-avatar.jpg')).toString('base64');
const A = { CON: 'Polícia Penal de Pernambuco', SON: '', JUN: '', TEM: 1, MAT: 0, PLA: 1, BAN: 0, QUE: 1, REV: 0, HOR: 1, HIS: 1, DOR: 1, FUT: 1, INV: 1, DIS: 1, MOM: 1, MOT: [0] };
const c = calcular(A);
const sonho = 'Dar uma vida mais tranquila para a minha mãe e ter estabilidade';

const browser = await chromium.launch();
for (const etapa of ['bv0', 'bv3']) {
  const e = montarBoasVindas({ etapa, primeiro: 'Mariana', c, data: '16/12/2026', links: { oferta: '#acesso' }, imgs: { avatar } });
  fs.writeFileSync(path.join(out, `${etapa}.html`), e.html);
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
  await page.setContent(e.html, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(out, `${etapa}-celular.png`), fullPage: true });
  await page.close();
}
await browser.close();
console.log('prévias em', out);
