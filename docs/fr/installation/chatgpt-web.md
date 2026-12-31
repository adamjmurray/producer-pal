---
description:
  Utilisez ChatGPT dans votre navigateur web avec Ableton Live. Ajoutez Producer
  Pal sur chatgpt.com via un tunnel web, qui expose Live sur l'Internet public.
sourceHash: "98eb364938ba7719"
---

# Application web ChatGPT {#chatgpt-web-app}

Utilisez Producer Pal dans votre navigateur web sur
[chatgpt.com](https://chatgpt.com/), l'application web ChatGPT d'OpenAI.

<!--@include: ../_partials/plan-usage-note.md-->

<!--@include: ../_partials/web-chat-warning.md-->

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- [Compte ChatGPT](https://chatgpt.com) (un abonnement payant peut être
  nécessaire pour ajouter un serveur MCP personnalisé)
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

### 3. Ajouter un serveur MCP personnalisé {#_3-add-a-custom-mcp-server}

Allez dans [ChatGPT → Plugins](https://chatgpt.com/plugins) et choisissez Add →
Add custom MCP server :

![Ajout d'un serveur MCP personnalisé dans les Plugins de ChatGPT](/img/chatgpt-setup.png)

Remplissez le formulaire et choisissez « Create as a plugin » :

- Name : ce que vous voulez (par ex. `Producer Pal`)
- Server URL : l'URL de votre tunnel + `/mcp` (par ex.
  `https://abc-xyz.trycloudflare.com/mcp`)
- Pas d'authentification
- Cochez « I understand and want to continue »

![Formulaire de serveur MCP personnalisé dans ChatGPT](/img/chatgpt-setup2.png)

### 4. Connecter le plugin {#_4-connect-the-plugin}

Connectez le nouveau plugin quand cela vous est demandé :

![Connexion du plugin Producer Pal dans ChatGPT](/img/chatgpt-connect.png)

### 5. Sélectionner le plugin dans une conversation {#_5-select-the-plugin-in-a-conversation}

Dans chaque conversation où vous voulez utiliser Producer Pal, sélectionnez le
plugin dans le menu + :

![Sélection du plugin Producer Pal dans ChatGPT](/img/chatgpt-enable-tools.png)

### 6. Commencer à utiliser Producer Pal {#_6-start-using-producer-pal}

Commencez la conversation par « connecte-toi à Ableton » :

![ChatGPT connecté avec succès à Producer Pal](/img/chatgpt-success.png)

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
