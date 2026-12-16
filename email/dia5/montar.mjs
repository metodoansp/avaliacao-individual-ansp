// Dia 5 — "Antes da Farda: histórias de quem aprendeu a passar".
// As 14 narrativas da Camila ficam em narrativas.txt, sem alteração. A narrativa é escolhida pelo primeiro código
// da lista ordenada de pontos de atenção; sem pontos de atenção, vai a narrativa do perfil avançado.
import path from 'node:path';
import { lerBlocos, montarCarta } from '../carta.mjs';

const dir = path.dirname(new URL(import.meta.url).pathname);
export const BIBLIOTECA = 'Antes da Farda — Histórias de quem aprendeu a passar';
export const CODIGOS = ['PLA_A', 'PLA_B', 'PLA_C', 'BAN_A', 'BAN_B', 'QUE_A', 'QUE_B', 'QUE_C', 'MAT_A', 'MAT_B', 'MAT_C', 'REV_A', 'REV_B', 'AVANCADO'];
export const NARRATIVAS = lerBlocos(path.join(dir, 'narrativas.txt'));
for (const c of CODIGOS) if (!NARRATIVAS[c]) throw new Error(`falta a narrativa ${c}`);

/** Primeiro código da lista ordenada de pontos de atenção (c = resultado de calcular()). */
export function codigoDia5(c, A) {
  if (!c.order?.length) return 'AVANCADO';
  const k = ['PLA', 'BAN', 'QUE', 'MAT', 'REV'][c.order[0]];
  const cod = `${k}_${'ABCDE'[A[k]]}`;
  return NARRATIVAS[cod] ? cod : 'AVANCADO';
}

/** d = { primeiro, codigo, data, links, imgs } */
export function montarDia5(d) {
  const n = NARRATIVAS[d.codigo];
  if (!n) throw new Error(`narrativa desconhecida: ${d.codigo}`);
  return { ...montarCarta(n, { vars: { primeiro_nome: d.primeiro }, data: d.data, links: d.links, imgs: d.imgs, rodape: d.rodape }), narrativa: d.codigo };
}
