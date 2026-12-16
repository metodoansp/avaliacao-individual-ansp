# Avaliação Individual ANSP — versão de teste

Frontend estático da nova Avaliação Individual ANSP, publicado no GitHub Pages **apenas para teste**.
Use somente dados fictícios: os dados agora são gravados no backend de teste.

- Backend: Supabase (projeto `avaliacao-individual-ansp`, São Paulo, plano gratuito), função `avaliacao` em `supabase/functions/avaliacao`.
  Ações `start` (contato + consentimento validado no servidor), `finalize` (respostas; IPE, prioridades e cruzamentos recalculados no servidor com as mesmas regras do HTML) e `whatsapp` (pedido de envio, fila para o n8n).
  A função aceita apenas a origem `https://metodoansp.github.io` e não exige chave no frontend. Tabelas com RLS, sem acesso público.
- `privacidade.html` — política de privacidade (versão do termo 2026-12-16-v1).

- `index.html` — versão aprovada, copiada sem alterações (design, fotografia, copy, 17 perguntas, pontuação, gráfico em teia, IPE, cruzamentos, devolutivas, prioridades e oferta do Bizus de Ouro por R$ 14,90).
- `docs/INTEGRACOES.md` — mapa das integrações do projeto Lovable atual e proposta de backend seguro para a produção.
- `.nojekyll` — serve os arquivos como estão.

## Consentimento (LGPD) nesta versão
- Aceite da devolutiva obrigatório e aceite comercial separado e opcional, ambos desmarcados por padrão (inclusive no botão "Preencher dados de teste").
- Botão **Continuar** desabilitado até o aceite ser marcado.
- Validação repetida ao avançar.
- Não há campo de CPF.

## GitHub Pages
Settings > Pages > Deploy from a branch > `main` / `(root)`.

## Regras
- Nenhuma chave de API, token ou credencial neste repositório. GitHub Pages não executa backend.
- Não publicar em produção sem aprovação da Camila.
- Não retirar os avisos de demonstração até a integração e os testes estarem completos.
