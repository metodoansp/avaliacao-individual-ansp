// Boas-vindas de quem comprou o Bizus de Ouro: BV0 (logo após a compra) e BV3 (3 dias depois). Sem oferta.
import path from 'node:path';
import { lerBlocos, montarCarta } from '../carta.mjs';

const dir = path.dirname(new URL(import.meta.url).pathname);
export const TEXTOS = lerBlocos(path.join(dir, 'textos.txt'));
export const ETAPAS_BV = { bv0: 'BV0', bv3: 'BV3' };

/** d = { etapa, primeiro, c (calcular), data, links: { oferta (acesso), abertura }, imgs } */
export function montarBoasVindas(d) {
  const n = TEXTOS[ETAPAS_BV[d.etapa]];
  if (!n) throw new Error(`etapa desconhecida: ${d.etapa}`);
  const itens = d.c.items;
  const vars = {
    primeiro_nome: d.primeiro,
    protocolo: itens[0]?.[3] ?? '',
    lista_protocolos: itens.map((x, i) => `${i + 1}º  ${x[3]}`).join('\n'),
  };
  const rodape = 'Você recebeu este e-mail porque adquiriu o Bizus de Ouro depois da sua Avaliação Individual ANSP.';
  return { ...montarCarta(n, { vars, data: d.data, links: { ...d.links, sair: null }, imgs: d.imgs, temPonto: itens.length > 0, rodape }), narrativa: ETAPAS_BV[d.etapa] };
}
