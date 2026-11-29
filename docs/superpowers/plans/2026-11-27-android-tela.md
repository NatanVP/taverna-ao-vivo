# Android 0.4.12 — chamada com tela apagada

**Objetivo:** proteger a chamada ativa no Android e respeitar silent na ponte de notificações.
**Arquitetura:** manter WebRTC na WebView; política explícita do renderer, locks no serviço e tipos antecipados com permissão. Nenhuma alteração em public/ ou produção.
**Especificação:** pedido do Natan nesta sessão e docs/funcionalidades/revisao-noturna/bugs-android-windows.md (A1, S1–S4).

### Task 1: Proteger chamada e silenciar notificações
Corrigir as lacunas confirmadas e instrumentar as hipóteses que dependem do aparelho.

**Files:**
- Modify: `android/roda.patch`
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt`
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaCallService.kt`
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaMessageNotifier.kt`
- Create: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaCallPolicy.kt`
- Test: `android/vendor/tailscale-android/android/src/test/java/com/tailscale/ipn/RodaCallPolicyTest.kt`
- Modify: `docs/ESTADO.md`
- Create: `docs/funcionalidades/revisao-noturna/android-tela-0.4.12.md`

- [x] **Step 1: Conferir base e investigar** — índice temporário com patch da main, diff zero; Graphify e leitura dirigida; pesquisa oficial.
- [x] **Step 2: Escrever e executar regressões** — tipos antecipados por permissão, silêncio estrito e fallback compatível.
- [x] **Step 3: Implementar proteção** — renderer/restauração, WifiLock/liberação, tipos e logs de tela; silent validado e aplicado.
- [x] **Step 4: Validar e revisar** — testDebugUnitTest, compileReleaseKotlin, npm test, patch em revisão limpa; revisão independente.
- [x] **Step 5: Registrar e commitar** — git commit -m "fix(android): protege chamada com tela apagada e respeita silent"
