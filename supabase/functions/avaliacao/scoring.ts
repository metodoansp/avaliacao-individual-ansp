// Mesmas regras do index.html aprovado (função compute e showResult), recalculadas no servidor.
import { D, headlines, keys, names, Q } from "./data.ts";

// deno-lint-ignore no-explicit-any
export type Answers = Record<string, any>;

export function validateAnswers(A: Answers): string | null {
  for (const q of Q) {
    const a = A[q.key];
    if (q.kind === "anchor") continue;
    if (q.kind === "contest") {
      if (typeof a !== "string" || !a.trim() || a.length > 200) return q.key;
      continue;
    }
    if (q.kind === "text") {
      if (q.min === 0 && (a === undefined || a === "")) continue;
      if (typeof a !== "string" || a.trim().length < q.min || a.length > 2000) return q.key;
      continue;
    }
    if (q.kind === "multi") {
      if (!Array.isArray(a) || !a.length || a.length > q.opts.length) return q.key;
      if (new Set(a).size !== a.length) return q.key;
      if (!a.every((j: unknown) => Number.isInteger(j) && (j as number) >= 0 && (j as number) < q.opts.length)) return q.key;
      continue;
    }
    if (!Number.isInteger(a) || a < 0 || a >= q.opts.length) return q.key;
  }
  return null;
}

export function compute(A: Answers) {
  const points = (k: string) => Q.find((x) => x.key === k).points[A[k]];
  const selected = (k: string) => k + "_" + "ABCDE"[A[k]];
  const v = keys.map(points);
  const total = v.reduce((a: number, b: number) => a + b, 0);
  const order = keys.map((_k, j) => j).filter((j) => v[j] < 20).sort((a, b) => v[a] - v[b] || a - b).slice(0, 3);
  const h = Q.find((x) => x.key === "HOR").opts[A.HOR].toLowerCase();
  let x: string;
  if (A.FUT === 3 && total < 50) x = `Você disse que acha que passa do jeito que está. Pelas suas respostas, a sua preparação está em ${total} de 100, e eu prefiro te mostrar isso agora do que você descobrir no resultado da prova.`;
  else if ([1, 2].includes(A.HIS) && [0, 1].includes(A.QUE)) x = "Você já fez prova e não conquistou a vaga, e hoje ainda não mede os seus acertos. Sem saber onde os pontos foram perdidos, fica mais difícil corrigir a estratégia.";
  else if (A.TEM === 3 && total < 50) x = `Você estuda há mais de dois anos e a sua preparação está em ${total} de 100. Esse tempo mostra sua vontade. O que ainda falta é método para o esforço virar ponto na prova.`;
  else if (A.HOR >= 2 && A.DOR === 0) x = `Você tem ${h} por dia. Quando o tempo existe e o resultado não vem, vale investigar o jeito de usar esse tempo.`;
  else if (A.HOR <= 1 && A.PLA <= 1) x = `Você tem ${h} por dia e ainda não tem um plano que caiba nisso. Com pouco tempo, cada hora precisa ir para o que mais importa na sua prova.`;
  else if (A.MAT === 0 && A.BAN === 0) x = "Hoje você estuda por conteúdo gratuito e ainda não conhece a sua banca. É importante verificar se o que está estudando corresponde ao que vai cair.";
  else if (A.DOR === 3) x = "Você disse que faz tudo sem apoio. Estudar para concurso sem saber se está no caminho certo pode ser pesado.";
  else if (A.TEM === 0) x = "Você está começando, e isso conta a seu favor. Quem começa do jeito certo não precisa desaprender hábitos lá na frente.";
  else if (total >= 75) x = "A sua base já é boa. Daqui para frente, vale trabalhar os ajustes finos e acompanhar os resultados.";
  else x = `As suas respostas mostram ${order.length} pontos prioritários de atenção. Todos podem ser trabalhados com método.`;
  const readiness = ["HOR", "INV", "DIS", "MOM"].reduce((s, k) => s + points(k), 0);
  const zone = total < 50 ? "Preparação sem direcionamento" : total < 75 ? "Base incompleta" : "Ajuste fino";
  const items = order.map((j) => D[selected(keys[j])]);
  const offerTitle = items.length ? headlines[order[0]] : "Sua base está forte. Agora refine sua estratégia.";
  const route = [
    ...(A.TEM === 0 || A.CON === "Ainda não decidi" ? ["Parte 1 — A base da preparação"] : []),
    ...(items.length ? items.map((d) => d[3]) : ["Cinco capítulos e plano de evolução de 30 dias"]),
  ];
  const habitos = Object.fromEntries(names.map((n, j) => [n, v[j]]));
  return { v, total, order, x, readiness, zone, items, offerTitle, route, habitos };
}

export function feedbackText(A: Answers, first: string, code: string, c: ReturnType<typeof compute>) {
  return `${first}, sua avaliação ${code}\nConcurso: ${A.CON}\nIPE: ${c.total}/100 — ${c.zone}\n${c.x}\n` +
    c.items.map((d) => `${d[0]}: ${d[2]}`).join("\n") + `\nSeu sonho: ${A.SON}`;
}

export const letter = (j: number) => "ABCDE"[j];
