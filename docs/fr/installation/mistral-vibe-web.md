---
description:
  Utilisez l'application web Mistral Vibe (anciennement Le Chat) avec Ableton
  Live. Ajoutez Producer Pal via un tunnel web, qui expose Live sur l'Internet
  public.
sourceHash: "d35d2ef1df9f99c5"
---

# Application web Mistral Vibe {#mistral-vibe-web-app}

Utilisez Producer Pal dans votre navigateur web sur
[chat.mistral.ai](https://chat.mistral.ai/), l'application web Mistral Vibe
(anciennement Le Chat).

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Compte Mistral](https://chat.mistral.ai) (droits d'administrateur nécessaires
  pour créer des connecteurs)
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

vous donnera une URL publique telle que `https://abc-xyz.trycloudflare.com` :

![Tunnel web Cloudflare](/img/cloudflare-tunnel.png)

### 3. Ajouter un connecteur MCP personnalisé {#_3-add-custom-mcp-connector}

1. Dans Vibe, ouvrez le panneau latéral et allez dans **Intelligence** →
   **Connectors**
2. Cliquez sur **+ Add Connector** et passez à l'onglet **Custom MCP Connector**
3. Remplissez les champs :
   - **Connector name** : `producer-pal` (sans espaces ni caractères spéciaux)
   - **Connection server** : l'URL de votre tunnel + `/mcp` (par ex.
     `https://abc-xyz.trycloudflare.com/mcp`)
   - **Authentication method** : No Authentication
4. Cliquez sur **Connect**

<img src="/img/le-chat-setup.png" alt="Configuration d'un connecteur MCP personnalisé dans Mistral Vibe" width="450"/>

### 4. Activer le connecteur {#_4-enable-the-connector}

Au début d'une nouvelle conversation, cliquez sur le bouton **+** et allez dans
**Connectors**. Vérifiez que **producer-pal** est coché :

![Activation du connecteur Producer Pal](/img/le-chat-enable-connector.png)

### 5. Commencer à utiliser Producer Pal {#_5-start-using-producer-pal}

Commencez une conversation par « connecte-toi à Ableton » :

![Mistral Vibe connecté avec succès à Producer Pal](/img/le-chat-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[Guide de dépannage](/support/troubleshooting).
