# Integrações — mapa do projeto Lovable atual e proposta para produção

Levantamento feito em 16/12/2026, somente leitura, no projeto Lovable "Ansp Readiness Compass"
(publicado, commit `e25da52`). Nada foi alterado no Lovable nem na produção.

## O que existe hoje no Lovable

| Integração | Situação no Lovable | Onde |
|---|---|---|
| Supabase | **Ativo.** Tabelas `avaliacoes`, `leads`, `rate_limits` com RLS e acesso só pelo `service_role` (sem policies públicas). Token de acesso por avaliação (hash SHA-256), limite por IP (30/h) e por WhatsApp (3/h), IP guardado só como hash com sal. | `drizzle/migrations/0000…`, `0001…`, `src/lib/assessment-persistence.server.ts` |
| Google Sheets | **Ativo.** Escreve colunas A até AX da aba "Página1" via gateway de conectores do Lovable; grava na criação, em MAT/HOR/MOT, na conclusão e no aceite de WhatsApp. Falhas marcam `sheet_ok=false`. | `assessment-persistence.server.ts`, `src/lib/sheet-row.ts` |
| Parâmetros UTM | **Ativo.** `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` e `ig` capturados e gravados (máx. 500 caracteres). | `assessment-validation.ts` |
| Meta Pixel | **Preparado, desligado.** `PIXEL_ID` vazio. Evento `Lead` com `eventID` = código da avaliação; respeita Global Privacy Control e não dispara sem consentimento onde é exigido. | `src/lib/pixel.ts`, `src/lib/config.ts` |
| WhatsApp | **Parcial.** Só registra o pedido (`whatsapp_pedido`, `whatsapp_pedido_em`, `fila_status='aguardando'`, `numero_envio`). Nenhuma mensagem é enviada pelo Lovable. | migração `0001…`, `acceptWhatsAppStore` |
| n8n | **Não encontrado no código.** A fila `fila_status` parece pensada para um envio externo (ex.: n8n), mas não há chamada. | — |
| ManyChat | **Não encontrado no código.** | — |
| Painel de Leads | **Só a tabela `leads`** (origem `AVALIACAO_PREPARACAO`, nome, e-mail, WhatsApp, Instagram, concurso, IPE, rota). Não há tela de painel no projeto. | migração `0000…` |
| Tutory | **Não encontrado no código.** | — |
| Checkout R$ 14,90 | **Não existe no Lovable.** No HTML novo o botão só mostra aviso de prévia. | — |
| Política de privacidade | Rota `/privacidade` no Lovable. | `src/routes/privacidade.tsx` |
| Consentimento | Grava `consentimento=true` e `consentimento_em`; servidor só aceita `consentimento: true`. Ainda **não grava versão do termo nem finalidade**. | `startAssessmentStore`, `validateStepFields` |

Observações importantes:
- O projeto Lovable usa um modelo de perguntas/pontuação próprio (`src/lib/scoring.ts`, códigos de resposta por pergunta). O HTML novo tem regras próprias aprovadas. Na migração, o servidor deve recalcular com **as regras do HTML novo**, não com as do Lovable.
- O HTML novo pede nome, e-mail, WhatsApp e Instagram; o Lovable também separa carreira/UF. O campo de concurso do HTML é texto livre.

## Proposta de backend seguro (para aprovar antes de implementar)

GitHub Pages fica só como frontend. Os dados vão para uma API no servidor; nenhuma chave no HTML.

1. **API** — Supabase Edge Functions (ou as server functions já existentes no Lovable, expostas com CORS restrito ao domínio do GitHub Pages / domínio final):
   - `POST /start` — contato + consentimento + UTMs → cria avaliação, devolve `id` e `token`.
   - `POST /step` — grava resposta da etapa (opcional, para abandono).
   - `POST /finalize` — respostas completas → **recalcula no servidor** IPE, prioridades e rota com as regras do HTML aprovado, grava em `avaliacoes` e `leads`, sincroniza a planilha.
   - `POST /whatsapp` — aceite de envio pelo WhatsApp → `fila_status='aguardando'` para o n8n.
2. **Consentimento (produção)** — novas colunas: `termo_versao`, `finalidade_devolutiva` (obrigatória), `finalidade_contato_comercial` (opcional, caixa separada e desmarcada), `consentimento_em` (hora do servidor), `consentimento_ip_hash`. O servidor recusa `/start` sem o aceite obrigatório e sem a versão vigente do termo. Link para a política de privacidade ao lado do aceite.
3. **Segredos** — chaves do Supabase (service role), Google Sheets, n8n, ManyChat e checkout ficam só como secrets do servidor. Frontend usa no máximo a chave pública (publishable) se for necessária.
4. **WhatsApp / n8n / ManyChat** — n8n lê a fila (`fila_status='aguardando'`) ou recebe webhook assinado; ManyChat recebe só quem aceitou contato comercial.
5. **Meta Pixel** — só após consentimento; evento `Lead` com `eventID` = código da avaliação (deduplicação com a API de Conversões, se usada).
6. **Checkout** — um único link do Bizus de Ouro (R$ 14,90) para todos os perfis, com UTMs repassados.
7. **Painel de Leads / Tutory** — a definir: falta a especificação de onde está o painel e de qual dado vai para a Tutory.

## Pendências antes da produção
- Documento original de especificação da Avaliação ANSP (não recebido nesta etapa).
- Link oficial do checkout do Bizus de Ouro.
- URL da política de privacidade da ANSP a usar no novo domínio, e texto/versão do termo.
- Como hoje funcionam ManyChat, n8n, Painel de Leads e Tutory (não estão no código do Lovable).
- ID do Meta Pixel.
- Domínio final e aprovação da Camila para produção.
