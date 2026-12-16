// Usa as regras de pontuação do próprio index.html aprovado (sem cópia) para montar os dados do relatório e do e-mail.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const h = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const s = h.slice(h.lastIndexOf('<script>') + 8, h.lastIndexOf('</script>')).replace(/report\('sampleReport'.*$/s, '');
const ctx = { document: {}, window: {}, navigator: {}, location: { search: '' }, sessionStorage: { getItem() { return null }, setItem() {} }, URLSearchParams };
vm.createContext(ctx);
vm.runInContext(s.replace(/\b(const|let) /g, 'var '), ctx);

const LETRAS = 'ABCDE';
const UNICAS = ['TEM', 'MAT', 'PLA', 'BAN', 'QUE', 'REV', 'HOR', 'HIS', 'DOR', 'FUT', 'INV', 'DIS', 'MOM'];

/** Converte a linha do banco (letras A–E) nas respostas do HTML (índices). */
export function respostasDaLinha(r) {
  const A = { CON: r.concurso || '', SON: r.sonho || '', JUN: r.quem_vence || '' };
  for (const k of UNICAS) {
    // Linhas vindas do Lovable guardam "TEM_C" no lugar de "C" (mesmas perguntas e pontuação).
    const i = LETRAS.indexOf(String(r[k] ?? '').replace(/^[A-Z]+_/, ''));
    if (i < 0) throw new Error(`resposta ${k} inválida`);
    A[k] = i;
  }
  const MOT_LOVABLE = { MOT_EST: 'A', MOT_LIC: 'B', MOT_JOR: 'C', MOT_FER: 'D', MOT_FAR: 'E' };
  A.MOT = (r.MOT || []).map(l => LETRAS.indexOf(MOT_LOVABLE[l] || l)).filter(i => i >= 0);
  return A;
}

export function calcular(A) {
  ctx.A = A;
  vm.runInContext('A=globalThis.A', ctx);
  const c = vm.runInContext('compute()', ctx);
  const D = ctx.D, keys = ctx.keys;
  const zone = c.total < 50 ? 'Preparação sem direcionamento' : c.total < 75 ? 'Base incompleta' : 'Ajuste fino';
  const detail = keys.map((k, j) => c.v[j] === 20 ? 'Hábito consolidado. Continue acompanhando os resultados e refinando a estratégia.' : D[k + '_' + LETRAS[A[k]]][1]);
  const items = c.order.map(j => D[keys[j] + '_' + LETRAS[A[keys[j]]]]);
  return { total: c.total, v: c.v, order: c.order, zone, highlight: c.x, items, detail };
}

export function dataBR(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
}
export function dataCurta(iso) {
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}
