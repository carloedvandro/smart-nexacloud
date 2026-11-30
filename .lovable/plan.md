# Correções restantes do monitoramento

## Problemas confirmados
- **Contatos:** a numeração criada pela migração pode refletir a posição física dos registros antigos, não a ordem do arquivo importado. As três listagens usam essa numeração; datas empatadas e identificadores aleatórios não permitem reconstruir com segurança a ordem original.
- **Disparos:** um texto enviado com sucesso pode esconder falhas nos anexos. O banco registra o item inteiro como enviado e apaga o erro. Não existe progresso persistente por anexo para retomar sem repetir arquivos já entregues.

## O que será feito
1. Consultar os contatos antigos e identificar lotes com ordem comprovável. Recuperar a ordem por dados confiáveis de importação; quando não existirem, solicitar o arquivo original antes de reorganizar esses lotes. Não presumir que nomes ou identificadores aleatórios representam a ordem original.
2. Registrar explicitamente a posição de cada novo contato no lote importado e manter a mesma ordem na paginação, seleção de campanha e exportação, sem mudar contatos de proprietário ou bloco.
3. Adicionar progresso persistente dos anexos e texto em cada envio, associado à versão da mensagem. Enviar arquivos antes do texto e marcar **Enviado** somente depois de todos os itens obrigatórios terem sido entregues.
4. Em falhas, preservar o que já foi entregue, registrar o motivo e retomar apenas o que falta. Tratar números sem WhatsApp sem pausar campanhas; diferenciar rejeição antes do primeiro envio de falha após entrega parcial.
5. Testar paginação com datas empatadas, importação em blocos, falhas de link/anexo/texto, retomada sem duplicação e rejeição parcial do destinatário. Aplicar e confirmar as alterações no Lovable Cloud separadamente do envio do código.

## Preservação
- Não modificar envios já concluídos, campanhas encerradas, permissões, limites, configurações ou dados de exemplo.
- Não alterar o atendimento da Ana nem o rodízio.
- Os problemas de reinício de mídia e resposta duplicada já receberam correções separadas nesta revisão.

## Conferência dos caminhos afetados
- **Regra de mídia:** tentar recuperar uma figurinha não deve interromper áudio ou vídeo já carregado. Foram lidos o chat, seus dois leitores de áudio/vídeo, a galeria de favoritos, a função de links e os geradores de links de armazenamento/proxy. A busca do chat trocava os links; foi corrigida e testada. Favoritos não têm repetição a cada 45 segundos. O teste no navegador confirmou áudio em reprodução com o mesmo link; não foi feito teste em uma conversa real da APSP.
- **Regra de consultores:** uma mensagem recebida não deve causar duas respostas por passar pelo recebimento imediato e pela fila. Foram lidos os dois webhooks, a ingestão, a identificação/resposta do consultor e o worker da fila. A ingestão agora apenas identifica o consultor na etapa imediata e deixa a resposta e downloads de mídia para a fila; os testes exercitam as duas etapas sem envio real.
- **Regra de contatos:** paginação, seleção para campanha e CSV devem manter a ordem de cadastro/importação. Foram lidas as três consultas, a importação e as migrações de blocos/numeração; todas as três consultas dependem do mesmo número histórico sem garantia de ordem. A recuperação depende do plano acima.
- **Regra de Disparos:** só registrar sucesso quando texto e anexos obrigatórios forem enviados, sem repetir os já entregues. Foram lidos o worker, a finalização e reserva da fila no SQL e a duplicação de campanhas. Não há progresso persistente por arquivo; a alteração coordenada depende do plano acima. Nenhum envio real foi realizado e nenhum registro concluído foi alterado.

## Detalhes técnicos
- Migração aditiva para posição de importação e progresso de envio; índices e acesso multiempresa conforme as regras existentes.
- Coordenar `broadcast.functions.ts`, `worker.server.ts`, `broadcast_claim_next`, `broadcast_finalize` e os caminhos de retomada/reinício para manter idempotência por versão de conteúdo/anexo.
- Sem renumerar registros históricos sem uma fonte comprovável e sem marcar uma entrega parcial como sucesso.