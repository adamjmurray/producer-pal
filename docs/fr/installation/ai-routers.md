---
description:
  Utilisez Claude, Gemini, GPT et d'autres dans Ableton Live avec un seul
  compte. Configurez OpenRouter ou Vercel AI Gateway dans l'interface de chat
  intégrée de Producer Pal.
sourceHash: "6215aa3a070ed06c"
---

# Routeurs IA {#ai-routers}

Un seul compte vous donne accès aux modèles d'IA de toutes les grandes
entreprises : Claude, Gemini, GPT et d'autres. Ajoutez du crédit, puis changez
de modèle quand vous voulez. Vous ne savez pas quel routeur choisir ? Prenez
OpenRouter.

Le routeur vous facture ce que vous utilisez (voir
[Coûts et résultats de l'IA](/support#ai-costs-and-results)). Beaucoup de
routeurs proposent aussi des modèles gratuits, mais leurs limites de débit sont
strictes : attendez-vous à de longues attentes entre les réponses, ce qui rend
Producer Pal lent à utiliser.

## Ce qu'il vous faut {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Installer le périphérique Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Obtenir une clé API {#_2-get-an-api-key}

Une clé API est un code, semblable à un mot de passe, qui permet à Producer Pal
d'utiliser votre compte. Choisissez un routeur :

### OpenRouter {#openrouter}

Un routeur IA avec des centaines de modèles de toutes les grandes entreprises
d'IA.

1. [Créez un compte OpenRouter](https://openrouter.ai) et
   [ajoutez des crédits](https://openrouter.ai/settings/credits).
2. [Obtenez une clé API OpenRouter](https://openrouter.ai/settings/keys)
3. Réglages à utiliser à l'étape 3 :
   - Provider : **OpenRouter**
   - Model : par ex. `anthropic/claude-sonnet-5.6`, `google/gemini-4-neon`

### Vercel AI Gateway {#vercel-ai-gateway}

Le routeur IA de Vercel : des centaines de modèles de toutes les grandes
entreprises d'IA, aux prix pratiqués par chaque entreprise.

1. [Créez un compte Vercel](https://vercel.com/signup).
2. [Ajoutez un moyen de paiement](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dadd-credit-card).
   La passerelle ne répond à aucune requête tant qu'aucune carte n'est
   enregistrée.
3. Ouvrez
   [Create API Key](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal%3Dtrue&title=AI+Gateway+API+Keys),
   saisissez un nom, puis cliquez sur **Create API Key**. Copiez la clé tout de
   suite : Vercel ne l'affichera plus.
4. Réglages à utiliser à l'étape 3 :
   - Provider : **Vercel AI Gateway**
   - Model : par ex. `anthropic/claude-sonnet-5.6`, `google/gemini-4-neon`

## 3. Connecter {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
