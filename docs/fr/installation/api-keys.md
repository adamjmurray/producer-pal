---
description:
  Utilisez une clé API Gemini, OpenAI, Anthropic ou Mistral avec Ableton Live.
  Obtenez une clé, ajoutez-la à l'interface de chat intégrée de Producer Pal et
  payez à l'usage.
sourceHash: "6d6148ff49d7d556"
---

# Clés API {#api-keys}

Utilisez une clé fournie directement par une entreprise d'IA. Une clé API est un
code, semblable à un mot de passe, qui permet à Producer Pal d'utiliser votre
compte. L'entreprise vous facture ce que vous utilisez (voir
[Coûts et résultats de l'IA](/support#ai-costs-and-results)). Vous voulez les
modèles de toutes les entreprises dans un seul compte ?
[Utilisez plutôt un routeur IA](./ai-routers).

## Ce qu'il vous faut {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Installer le périphérique Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Obtenir une clé API {#_2-get-an-api-key}

Choisissez une entreprise :

### Gemini {#gemini}

L'usage gratuit que propose Google, quel qu'il soit, ne tiendra pas longtemps
dans une vraie session. Pour un usage régulier, passez par un
[routeur IA](./ai-routers) pour accéder à Gemini, ou utilisez
[Google Antigravity](./antigravity) avec un abonnement Google AI.

1. [Obtenez une clé API Gemini](https://aistudio.google.com/apikey)
   (connectez-vous avec votre compte Google, puis cliquez sur « Create API Key
   »)
2. Réglages à utiliser à l'étape 3 :
   - Provider : **Google**
   - Model : `gemini-4-neon`

### OpenAI {#openai}

Il vous faut un [compte développeur OpenAI](https://platform.openai.com)
approvisionné en crédit. Un abonnement ChatGPT ne couvre pas cet usage. Pour un
prix mensuel fixe, utilisez plutôt l'[application ChatGPT](./chatgpt-app) ou
l'[application web ChatGPT](./chatgpt-web).

1. [Obtenez une clé API OpenAI](https://platform.openai.com/api-keys)
2. Réglages à utiliser à l'étape 3 :
   - Provider : **OpenAI**
   - Model : par exemple `gpt-6.2-sol`

### Anthropic {#anthropic}

Les modèles Claude, en direct. Consultez
[Utiliser Claude avec Producer Pal](./choose-claude) pour les autres façons
d'utiliser Claude.

1. [Obtenez une clé API Anthropic](https://console.anthropic.com/settings/keys)
2. Réglages à utiliser à l'étape 3 :
   - Provider : **Anthropic**
   - Model : par exemple `claude-sonnet-5-5`

### Mistral {#mistral}

Des modèles d'IA conçus en France.

1. [Obtenez une clé API Mistral](https://console.mistral.ai/home?workspace_dialog=apiKeys)
2. Réglages à utiliser à l'étape 3 :
   - Provider : **Mistral**
   - Model : par exemple `mistral-5-flash`

### Autres services {#custom-providers}

Pour les utilisateurs avancés : tout service qui fonctionne comme celui
d'OpenAI. Trouvez l'adresse du service (« URL ») dans sa documentation. Réglages
à utiliser à l'étape 3 :

- Provider : **Custom (OpenAI-compatible)**
- URL : l'adresse du service, par exemple `https://api.groq.com/openai/v1` pour
  Groq
- Model : le nom du modèle, par exemple `llama-3.3-70b-versatile`

Un serveur de modèles sur cet ordinateur (une URL commençant par
`http://localhost` ou `http://127.0.0.1`) fonctionne aussi, même s'il empêche
les pages web de s'y connecter. Producer Pal transmet les requêtes, mais
seulement pour une interface de chat ouverte sur cet ordinateur.

## 3. Se connecter {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
