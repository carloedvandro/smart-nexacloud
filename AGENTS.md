<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Verificação e publicação

- `npm run build` valida o bundle; execute também `npx tsc --noEmit` para verificar os tipos.
- `node --test push-notifications.test.cjs` testa a presença do navegador e o filtro de push com dependências simuladas, sem enviar notificações reais. Não substitui a aplicação/teste da migração em PostgreSQL nem o teste no iPhone.
- Neste projeto, o usuário precisou aplicar manualmente migrations recebidas via GitHub. Não afirmar que um push aplicou o SQL; confirmar a aplicação no Lovable Cloud separadamente.
- No iPhone, ativar os avisos dentro do app instalado em Configurações → Perfil → Avisos no celular. Instalar apenas o ícone não concede permissão de push.

## Mídia do WhatsApp

- Render WhatsApp animated-sticker ZIP payloads by extracting `animation/animation.json` and playing it with Lottie, because these files are not browser images.
- Media repair may delete the original object only after copying it to a different path; rewriting the same path and then removing it destroyed stored photos and stickers.
- Never mark an instance offline from media-download failures; MEGA returns "not logged in" there during brief reconnects.


## Status da instância MEGA

- Never mark an instance LOGGED_OUT from a single "Instance not logged in" response; confirm via the live status endpoint first, retry sends once, and revive to CONNECTED when an inbound message arrives — MEGA returns that error transiently while the number is still connected.
- Platform instance lists recover stale offline states through live MEGA confirmation; credential updates bypass prior status caches before recovery so saving a token never implies connectivity.

## Media and webhook processing
- Cache conversation media links per path for their 30-minute refresh window; retry only unresolved paths so recovery cannot restart valid players.
- Immediate webhook ingestion only stores plain text and identifies collaborators; the persistent worker owns collaborator replies and media downloads to avoid duplicate side effects.
- Run rule tests with the isolated Vitest config rather than the application Vite config so regression tests do not boot server plugins or send real messages.
- Consultant capacity notices use a self-scoped authenticated count and the same statuses and personal-limit precedence as queue_assign_next, so notices cannot expose other consultants' conversations or disagree with distribution.

- Mensagens que o WhatsApp entrega com atraso (vencidas para a Ana) entram no rodízio se ninguém respondeu, para o lead não ficar parado.
