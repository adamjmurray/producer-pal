---
title: Guide d'installation
description:
  Comment installer Producer Pal, le serveur MCP pour Ableton qui apporte l'IA à
  Ableton Live. Guides pour Claude, Gemini, ChatGPT, Ollama et plus.
sourceHash: "58954ec6b2c44711"
---

# Guide d'installation {#installation-guide}

Producer Pal est un serveur MCP pour Ableton, gratuit et open source, qui
apporte l'IA à Ableton Live. Il fonctionne avec de nombreux fournisseurs d'IA :
utilisez celui que vous préférez.

::: tip Prérequis

**Prérequis :** [Ableton Live 12.3+](https://www.ableton.com/live/) avec
[Max for Live](https://www.ableton.com/live/max-for-live/). Live 12.4 ou
ultérieur est recommandé : certaines fonctions ne marchent pas sur les versions
plus anciennes de Live. Utilisez la version de Max fournie avec Live, ou
vérifiez que votre Max autonome est à jour.

:::

Vous passez d'une version précédente à la nouvelle ? Consultez le
[guide de mise à jour](./installation/upgrading).

## Étape 1 : Choisissez votre IA {#choose-how-you-want-to-use-it}

Producer Pal est gratuit. L'IA avec laquelle il communique ne l'est pas, sauf si
vous utilisez un modèle local : son fournisseur facture l'usage, y compris les
erreurs et les résultats que vous ne gardez pas. Les résultats varient selon le
modèle et la tâche, et ne sont pas garantis. Voir
[Coûts et résultats de l'IA](/support#ai-costs-and-results).

Il y a trois façons d'accéder à une IA :

| Option                                                    | Coût                                 | Idéal pour                                        | L'inconvénient                                                 |
| --------------------------------------------------------- | ------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------- |
| [1. Votre abonnement IA](#option-1-use-your-subscription) | Utilise les limites de votre forfait | Quiconque paie déjà pour une IA                   | Vous utilisez les modèles et l'application de cette entreprise |
| [2. Clés API payées à l'usage](#option-2-use-api-keys)    | Vous payez ce que vous utilisez      | Essayer beaucoup de modèles d'IA différents       | Coûte plus cher qu'un abonnement                               |
| [3. Un modèle local](#option-3-use-a-local-model)         | Gratuit                              | Confidentialité, usage hors ligne, contrôle total | Demande un ordinateur puissant ; plus lent, moins intelligent  |

Vous hésitez ? Si vous avez déjà un abonnement IA, utilisez-le.

### Option 1 : Utiliser votre abonnement IA {#option-1-use-your-subscription}

**Recommandé si vous payez déjà pour Claude, ChatGPT, Gemini ou Mistral.** Vous
ajoutez Producer Pal à l'application que vous avez déjà, et l'usage compte dans
les limites de votre forfait.

#### Applications de bureau {#desktop-apps}

La façon la plus simple : vous discutez, l'IA travaille dans Live. Claude
Desktop et l'application ChatGPT sont les plus faciles à configurer.

- **[Claude Desktop](./installation/claude-desktop)** : Anthropic. S'installe
  comme une extension.
- **[Application ChatGPT](./installation/chatgpt-app)** : OpenAI, avec Codex
  intégré. S'installe comme un plugin.
- **[Google Antigravity](./installation/antigravity)** : l'application d'agent
  de Google pour Gemini
- **[Mistral Vibe](./installation/mistral-vibe)** : Mistral

#### Agents de code en ligne de commande {#command-line}

La façon la plus puissante, si vous êtes à l'aise avec le terminal. Un agent de
code peut écrire des scripts qui enchaînent de longues séquences d'étapes
Producer Pal, et le combiner avec vos autres outils. Voir les
[skills compagnons](/guide/skills#companion-skills) pour des exemples.

- **[Claude Code](./installation/claude-code)** : Anthropic
- **[Codex CLI](./installation/codex-cli)** : OpenAI. Vous n'utilisez pas le
  terminal ? Utilisez l'[application ChatGPT](./installation/chatgpt-app).
- **[Antigravity CLI](./installation/antigravity-cli)** : Google
- **[Mistral Vibe CLI](./installation/mistral-vibe-cli)** : Mistral

Claude Code, Codex CLI et Antigravity CLI peuvent aussi utiliser
l'**[Agent Skill](/guide/skills)** portable au lieu de MCP : un seul dossier à
déposer dans le répertoire des skills de l'agent. (Utilisateurs de l'Agent Skill
: suivez le [Chemin B](#path-b-device-first) ci-dessous.)

### Option 2 : Utiliser des clés API payées à l'usage {#option-2-use-api-keys}

Pas d'abonnement, ou envie d'essayer d'autres modèles d'IA ? Obtenez une clé
API, ajoutez du crédit, et discutez dans la
[fenêtre de chat intégrée](/guide/chat-ui) de Producer Pal. Vous payez ce que
vous utilisez, ce qui coûte généralement plus cher qu'un abonnement.

- **[Routeurs IA](./installation/ai-routers)** (recommandé) : un seul compte,
  presque n'importe quel modèle d'IA de n'importe quelle entreprise. La
  meilleure façon d'expérimenter.
- **[Clés API des fournisseurs](./installation/api-keys)** : une clé obtenue
  directement auprès de Google, OpenAI, Anthropic ou Mistral.

### Option 3 : Utiliser un modèle local {#option-3-use-a-local-model}

Faites tourner l'IA sur votre propre ordinateur : gratuit, privé, hors ligne, et
sans les règles de personne d'autre. Mais il faut un ordinateur puissant, c'est
plus lent, et ça ne marche pas aussi bien que les options payantes.
[Vérifiez si votre ordinateur est assez puissant](./installation/choose-local).

- **[IA locale dans l'interface de chat intégrée](./installation/local-ai)** :
  Unsloth (recommandé), Ollama ou Bionic / LM Studio fait tourner le modèle, et
  vous discutez dans la fenêtre de chat de Producer Pal.
- **[Unsloth](./installation/unsloth)** ou
  **[Bionic / LM Studio](./installation/bionic)** : une application de bureau
  qui fait tourner le modèle et a sa propre fenêtre de chat.

### Autre chose ? {#something-else}

- **[Autres clients MCP](./installation/other-mcp)** : connectez n'importe
  quelle application compatible MCP avec
  [`npx producer-pal`](https://www.npmjs.com/package/producer-pal).
- **[API REST](/guide/rest-api)** : passez-vous de l'IA et pilotez Live depuis
  vos propres scripts. Seul le périphérique est nécessaire ; le Remote Script
  ajoute la fonction annuler et plus encore.
- **[Choisir par fournisseur](./installation/choose-by-provider)** : toutes les
  options pour une même entreprise d'IA sur une seule page.

## Étape 2 : Suivez votre chemin {#set-it-up}

Le guide que vous avez choisi contient toutes les étapes. Voici la vue
d'ensemble : l'installation suit l'un de deux chemins, selon votre application.

<div class="install-paths" role="group" aria-label="Les deux chemins d'installation">
  <div class="install-paths-pick">Choisissez votre IA</div>
  <div class="install-paths-split" aria-hidden="true"></div>
  <div class="install-paths-grid">
    <div class="install-path install-path-ai">
      <h3 class="install-path-title">Chemin A : l'IA s'occupe de l'installation</h3>
      <p class="install-path-apps">Claude Desktop, application ChatGPT, Google Antigravity, Mistral Vibe, Claude Code, Codex CLI, Antigravity CLI, Mistral Vibe CLI, Unsloth, Bionic / LM Studio, autres clients MCP</p>
      <ol class="install-path-steps">
        <li>Ajoutez Producer Pal à votre application</li>
        <li>Ouvrez Live et dites « connecte-toi à Ableton »</li>
        <li>Redémarrez Live et configurez la Surface de contrôle Producer Pal</li>
        <li>Dites à l'IA que c'est fait ; elle demande avant d'ajouter le périphérique</li>
      </ol>
    </div>
    <div class="install-path install-path-device">
      <h3 class="install-path-title">Chemin B : le périphérique d'abord</h3>
      <p class="install-path-apps">Interface de chat intégrée, l'Agent Skill, l'API REST, autres clients HTTP</p>
      <ol class="install-path-steps">
        <li>Téléchargez le périphérique</li>
        <li>Enregistrez-le dans votre Bibliothèque utilisateur</li>
        <li>Faites-le glisser sur une piste MIDI</li>
        <li>Cliquez sur « Finish installation… » et installez le Remote Script</li>
        <li>Redémarrez Live et configurez la Surface de contrôle Producer Pal</li>
        <li>Suivez le guide de votre application pour la connecter, puis dites « connecte-toi à Ableton »</li>
      </ol>
    </div>
  </div>
</div>

Les deux chemins se terminent par un seul réglage dans Live. Le Remote Script
occupe un emplacement de Surface de contrôle libre et aucun MIDI, donc vos
autres contrôleurs continuent de fonctionner. En
[mode petit modèle](/features#small-model-mode), utilisez le Chemin B.

### Chemin B : le périphérique d'abord {#path-b-device-first}

Pour l'Agent Skill, les applications web, l'API REST et les autres clients HTTP.

Vous utilisez l'interface de chat intégrée ? Passez cette section : les guides
[IA locale](./installation/local-ai), [Routeurs IA](./installation/ai-routers)
et [Clés API](./installation/api-keys) incluent ces étapes.

#### Installer le périphérique {#install-the-device}

1. Téléchargez le périphérique Max for Live :

<!--@include: ./_partials/download-device.md-->

2. <!--@include: ./_partials/save-device.md-->

3. <!--@include: ./_partials/add-device.md-->

#### Terminer l'installation {#finish-the-installation}

4. Sur le périphérique, cliquez sur **Finish installation…** (ou sur **Open Chat
   UI**, puis **Settings → Installation**). Cela ouvre cet onglet :

   <img src="/img/producer-pal-chat-settings-installation.png" alt="L'onglet Installation avec le périphérique dans la Bibliothèque utilisateur et le Remote Script pas encore installé" width="500"/>

5. Cliquez sur **Install** à côté de Control Surface remote script.
6. <!--@include: ./_partials/control-surface.md-->
7. Suivez le guide de votre application depuis l'Étape 1 pour la connecter, puis
   dites **« connecte-toi à Ableton »**.

Le Remote Script ajoute l'automation de clip, annuler et rétablir, et le
chargement de plug-ins et de périphériques Max for Live. La copie dans la
Bibliothèque utilisateur garde le périphérique à jour dans tous vos projets.
Détails, mise à jour et dépannage : [Remote Script](/guide/remote-script).

## Ressources supplémentaires {#additional-resources}

- **[Mise à jour](./installation/upgrading)** - Comment passer à une nouvelle
  version
- **[Autres options](./installation/advanced)** - Autres clients MCP, et accès à
  distance (le chat web via un tunnel web n'est pas recommandé)
- **[Dépannage](/support/troubleshooting)** - Problèmes courants et solutions
