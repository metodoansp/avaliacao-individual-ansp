// Dia 1 (ponto crítico + ação gratuita + protocolo), Dia 3 (sonho) e Dia 7 (último lembrete, sem falsa escassez).
import path from 'node:path';
import { lerBlocos, montarCarta } from '../carta.mjs';

const dir = path.dirname(new URL(import.meta.url).pathname);
export const TEXTOS = lerBlocos(path.join(dir, 'textos.txt'));
export const ETAPAS = { d1: 'D1', d3: 'D3', d7: 'D7' };

/** Se a etapa vale para este lead (Dia 1 precisa de ponto de atenção; Dia 3 precisa do sonho). */
export function etapaSeAplica(etapa, c, sonho) {
  if (etapa === 'd1') return c.items.length > 0;
  if (etapa === 'd3') return String(sonho || '').trim().length > 0;
  return true;
}

/** d = { etapa, primeiro, c (calcular), sonho, data, links, imgs } */
export function montarEtapa(d) {
  const n = TEXTOS[ETAPAS[d.etapa]];
  if (!n) throw new Error(`etapa desconhecida: ${d.etapa}`);
  const p = d.c.items[0];
  const vars = {
    primeiro_nome: d.primeiro, sonho: String(d.sonho || '').trim(),
    ponto_critico: p?.[0] ?? '', acao_gratuita: p?.[2] ?? '', protocolo: p?.[3] ?? '',
  };
  return { ...montarCarta(n, { vars, data: d.data, links: d.links, imgs: d.imgs, temPonto: !!p, rodape: d.rodape }), narrativa: ETAPAS[d.etapa] };
}
