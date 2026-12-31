---
description:
  Connectez n'importe quel client MCP à Ableton Live avec Producer Pal. Utilisez
  npx producer-pal, HTTP local ou un tunnel web. Exemple avec Cline inclus.
sourceHash: "fcc5d5be45efff7a"
---

# Autres clients MCP {#other-mcp-clients}

Producer Pal fonctionne avec n'importe quel LLM compatible avec le Model Context
Protocol (MCP).

Utilisez `npx producer-pal` pour vous connecter au serveur MCP de Producer Pal.
Ses options et variables d'environnement sont listées dans la
[référence de `npx producer-pal`](/guide/npx-cli).

## Prérequis {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- Une IA compatible avec [MCP](https://modelcontextprotocol.io)
- [Node.js 20+](https://nodejs.org/en/download), nécessaire uniquement pour une
  connexion via `npx producer-pal` (option A ci-dessous) ; inutile pour les
  options B et C

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configurez votre IA {#_1-configure-your-ai}

Configurez votre IA pour qu'elle se connecte à Producer Pal avec l'une des
[méthodes de connexion](#connection-methods) ci-dessous.

### 2. Commencez à utiliser Producer Pal {#_2-start-using-producer-pal}

Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton ».

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Méthodes de connexion {#connection-methods}

### Option A : MCP local via stdio avec npx (recommandée) {#option-a-local-mcp-via-stdio-with-npx-recommended}

Permet un ordre de démarrage libre et la reconnexion automatique. Configurez le
MCP de votre LLM pour utiliser :

```bash
npx -y producer-pal@latest
```

Cette option nécessite [Node.js 20+](https://nodejs.org/en/download).

::: details Vous utilisez un petit modèle ou un modèle local ?

Ajoutez l'option `--small-model-mode` pour activer le
[Small Model Mode](./bionic#_4-tune-it-for-your-model-recommended), qui
simplifie l'interface des outils pour les petits LLM. Elle ne s'applique qu'à ce
client et ne modifie pas le périphérique :

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--small-model-mode"]
}
```

:::

::: details Vous n'avez besoin que de certains outils ?

Ajoutez `--tools` pour ne garder que les outils voulus, ou `--disable-tools`
pour retirer ceux dont vous ne voulez pas :

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

::: details Avancé : activer la Direct Live API

Ajoutez l'option `--live-api` pour activer l'outil optionnel
[Direct Live API](/features/tools#ppal-live-api) (`ppal-live-api`) pour ce
client uniquement. Cela ne modifie ni l'onglet **Setup** du périphérique ni les
autres clients :

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--live-api"]
}
```

Déconseillé par défaut : les outils spécialisés sont réglés pour des résultats
fiables, alors que la Live API brute est de bas niveau et facile à mal utiliser.
Servez-vous-en pour un contrôle personnalisé, des intégrations ou du débogage
directement sur le [Live Object Model](https://docs.cycling74.com/apiref/lom/)
quand les outils standard ne suffisent pas. L'option ne fait qu'_activer_
l'outil ; elle ne désactive jamais un réglage que vous avez activé sur le
périphérique.

:::

::: details Avancé : laisser l'IA écouter vos samples

Si votre application transmet l'audio MCP à un modèle capable d'écouter, ajoutez
`--sample-audio`. L'IA peut alors demander le fichier source d'un clip audio.
Voir [Sample audio](/features/tools#sample-audio) pour les limites.

:::

### Option B : MCP local via HTTP {#option-b-local-mcp-via-http}

Le périphérique doit d'abord tourner dans Live (installez-le vous-même, voir
ci-dessus), sans reconnexion automatique. Utilisez l'URL :

```
http://localhost:3350/mcp
```

Un réglage supplémentaire est parfois nécessaire pour les connexions HTTP. Par
exemple, [Cline](https://cline.bot/) exige que `"type": "streamableHttp"` soit
configuré avec l'`url` (voir l'exemple ci-dessous).

Vous devrez peut-être redémarrer votre application d'IA ou rafraîchir les
serveurs MCP si vous avez oublié de lancer d'abord Ableton Live avec Producer
Pal.

### Option C : MCP distant via un tunnel HTTP {#option-c-remote-mcp-via-http-tunnel}

Le périphérique doit d'abord tourner dans Live (installez-le vous-même, voir
ci-dessus), sans reconnexion automatique. Pour les LLM hébergés dans le cloud ou
l'accès à distance :

1. Mettez en place un [tunnel web](./remote-access#web-tunnels) (par exemple
   Cloudflare ou Pinggy)
2. Configurez votre LLM avec l'URL publique + `/mcp`

## Exemple : configurer Cline {#example-configuring-cline}

[Cline](https://cline.bot/) est un plug-in d'IA pour IDE qui peut être configuré
pour utiliser Producer Pal dans son fichier de configuration
`cline_mcp_settings.json` :

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    },
    // OR use HTTP:
    "producer-pal-http": {
      "type": "streamableHttp",
      "url": "http://localhost:3350/mcp"
    }
  }
}
```

Une fois Producer Pal configuré, commencez une nouvelle conversation avec les
outils Producer Pal activés, dites « connecte-toi à Ableton » ou « connecte-toi
à Ableton avec tes outils Producer Pal », puis autorisez l'utilisation des
outils :

![Utiliser Producer Pal avec Cline](/img/cline-success.png)

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
