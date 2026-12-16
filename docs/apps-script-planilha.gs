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

/**
 * Compras do Bizus de Ouro (a cada 10 minutos).
 * Lê a planilha "Vendas ANSP" (alimentada pelo Make com Tutory, Hotmart e Hubla) e manda ao servidor da avaliação
 * só as linhas do Bizus de Ouro dos últimos 60 dias: data, produto, status e e-mail. Quem comprou sai das ofertas.
 * Para ligar: rode uma vez a função instalarGatilhoVendas (menu Executar) e autorize.
 */
const VENDAS_PLANILHA = '1sxPsqI8t7Zx0Yfxv0u0ytk7iL7YlIlNTCBLmYEXOblw';
const ENTREGA_URL = 'https://aaqkaxvqqlbyfodwlyht.supabase.co/functions/v1/entrega';

function enviarVendasBizus() {
  const aba = SpreadsheetApp.openById(VENDAS_PLANILHA).getSheetByName('Vendas');
  const linhas = aba.getDataRange().getDisplayValues();
  const cab = linhas.shift().map((c) => String(c).trim());
  const col = (n) => cab.indexOf(n);
  const [iData, iProd, iStatus, iEmail] = ['data_venda', 'produto', 'status', 'email_cliente'].map(col);
  const limite = Date.now() - 60 * 86400000;
  const vendas = linhas
    .filter((l) => /bizus de ouro/i.test(l[iProd]) && l[iEmail])
    .map((l) => ({ data: l[iData], produto: l[iProd], status: l[iStatus], email: String(l[iEmail]).trim().toLowerCase() }))
    .filter((v) => {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v.data);
      return !m || new Date(+m[3], +m[2] - 1, +m[1]).getTime() >= limite;
    });
  if (!vendas.length) return;
  const segredo = PropertiesService.getScriptProperties().getProperty('SEGREDO');
  const r = UrlFetchApp.fetch(ENTREGA_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ action: 'vendas', secret: segredo, vendas }),
  });
  console.log(r.getResponseCode() + ' ' + r.getContentText());
}

function instalarGatilhoVendas() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'enviarVendasBizus').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('enviarVendasBizus').timeBased().everyMinutes(10).create();
  enviarVendasBizus();
}
