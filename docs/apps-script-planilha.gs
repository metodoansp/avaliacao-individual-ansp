/**
 * Cópia de segurança das avaliações na planilha Google (custo zero).
 * Recebe do Supabase cada avaliação nova ou atualizada e grava uma linha por código (AV-XXXX).
 *
 * Como instalar (na conta Google da ANSP):
 * 1. Crie uma planilha nova "Avaliação Individual ANSP — backup" > Extensões > Apps Script.
 * 2. Cole este arquivo, salve.
 * 3. Configurações do projeto > Propriedades do script > adicione SEGREDO com uma senha longa aleatória.
 * 4. Implantar > Nova implantação > Tipo: App da Web > Executar como: Eu > Quem pode acessar: Qualquer pessoa.
 * 5. Copie a URL do App da Web.
 * 6. No Supabase (projeto avaliacao-individual-ansp) > Edge Functions > Secrets, crie:
 *    SHEETS_WEBHOOK_URL = a URL do passo 5
 *    SHEETS_WEBHOOK_SECRET = a mesma senha do passo 3
 * Nenhuma dessas informações vai para o GitHub.
 */
const COLUNAS = [
  'codigo', 'criado_em', 'atualizado_em', 'ambiente', 'etapa', 'concluiu',
  'nome_completo', 'email', 'whatsapp', 'instagram', 'sem_instagram',
  'consentimento_devolutiva', 'consentimento_em', 'termo_versao', 'finalidade_devolutiva',
  'consentimento_comercial', 'consentimento_comercial_em', 'finalidade_comercial',
  'ig', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
  'concurso', 'TEM', 'MAT', 'PLA', 'BAN', 'QUE', 'REV', 'HOR', 'HIS', 'DOR', 'FUT', 'INV', 'DIS', 'MOM', 'MOT',
  'sonho', 'quem_vence', 'ipe', 'habitos', 'faixa_ipe', 'prioridades', 'cruzamento', 'prontidao', 'rota',
  'oferta_titulo', 'devolutiva_texto', 'tempo_total_seg',
  'whatsapp_pedido', 'whatsapp_pedido_em', 'fila_status', 'devolutiva_enviada_em', 'numero_envio',
  // Funil novo: PDF por e-mail, cliques na oferta e compra
  'pdf_status', 'pdf_solicitado_em', 'pdf_enviado_em', 'email_oferta',
  'cliques_oferta_pagina', 'primeiro_clique_pagina_em', 'cliques_oferta_email', 'primeiro_clique_email_em',
  'comprou', 'comprou_em',
];

function celula(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) v = v.join(' | ');
  else if (typeof v === 'object') v = JSON.stringify(v);
  else if (typeof v === 'boolean') return v ? 'sim' : 'não';
  v = String(v);
  return /^[=+\-@]/.test(v) ? "'" + v : v; // evita fórmulas injetadas
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    const segredo = PropertiesService.getScriptProperties().getProperty('SEGREDO');
    if (!segredo || body.secret !== segredo) return ContentService.createTextOutput('negado');
    const row = body.row || {};
    const aba = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (aba.getLastRow() === 0) aba.appendRow(COLUNAS);
    const valores = COLUNAS.map((c) => celula(row[c]));
    const codigos = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues().map((r) => r[0]) : [];
    const pos = codigos.indexOf(row.codigo);
    if (pos >= 0) aba.getRange(pos + 2, 1, 1, valores.length).setValues([valores]);
    else aba.appendRow(valores);
    return ContentService.createTextOutput('ok');
  } finally {
    lock.releaseLock();
  }
}
