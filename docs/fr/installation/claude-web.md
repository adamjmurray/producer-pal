---
description:
  Utilisez Claude dans votre navigateur web avec Ableton Live. Ajoutez Producer
  Pal à claude.ai via un tunnel web, qui expose Live sur l'internet public.
sourceHash: "a807be2d20715311"
---

# Application web Claude {#claude-web-app}

Utilisez Producer Pal dans votre navigateur web sur
[claude.ai](https://claude.ai/), l'application web Claude d'Anthropic.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Compte Claude](https://claude.ai)
- [Tunnel web](./remote-access#web-tunnels) (par ex. Cloudflare ou Pinggy)

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/install-device.md-->

### 2. Configurer un tunnel web {#_2-set-up-a-web-tunnel}

Configurez [un tunnel web](./remote-access#web-tunnels) pour exposer votre
serveur Producer Pal local.

Par exemple :

```bash
cloudflared tunnel --url http://localhost:3350
```

vous donnera une URL publique comme `https://abc-xyz.trycloudflare.com` :

![Tunnel web Cloudflare](/img/cloudflare-tunnel.png)

### 3. Configurer l'application web Claude {#_3-configure-claude-web-app}

1. Allez dans
   [claude.ai settings → connectors](https://claude.ai/settings/connectors)
2. Ajoutez un connecteur personnalisé avec l'URL de votre tunnel + `/mcp`

   (par ex. `https://abc-xyz.trycloudflare.com/mcp`) :

   ![Configuration du connecteur web Claude](/img/claude-web-setup.png)

### 4. Vérifier l'installation {#_4-verify-installation}

Vous devriez voir les outils Producer Pal dans le menu « Connectors » de Claude
(vérifiez qu'il est activé quand vous commencez une conversation) :

![Outils Producer Pal dans l'application web Claude](/img/claude-web-tool-list.png)

### 5. Commencer à utiliser Producer Pal {#_5-start-using-producer-pal}

1. Commencez une conversation par « connecte-toi à Ableton »
2. Autorisez l'utilisation des outils Producer Pal quand Claude essaie de les
   utiliser :

![Demande d'autorisation d'outil dans l'application web Claude](/img/claude-web-permissions.png)

![Application web Claude connectée avec succès à Producer Pal](/img/claude-web-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
