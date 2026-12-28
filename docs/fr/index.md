---
layout: home
title: "Producer Pal : Ableton MCP, production musicale avec l'IA"
titleTemplate: false
description:
  Le serveur MCP ouvert pour Ableton et son API REST. Utilisez n'importe quelle
  IA avec Ableton Live (Claude, Gemini, ChatGPT, Ollama), ou scriptez Live sans
  aucune IA. Gratuit et open source.

hero:
  name: Producer Pal™
  text: Contrôlez Ableton Live avec des mots
  tagline:
    Le serveur MCP ouvert pour Ableton et son API REST. Utilisez n'importe
    quelle IA (Claude, Gemini, ChatGPT, Ollama), ou scriptez Live sans aucune
    IA. Gratuit et open source.
  image:
    src: /producer-pal-logo-animated.svg
    alt: Producer Pal
  actions:
    - theme: brand
      text: Installer
      link: "#install"
    - theme: alt
      text: Guide de l'utilisateur
      link: /guide

features:
  - title: Dites simplement ce que vous voulez
    details: >
      Gérez les pistes, éditez les clips MIDI et audio, ajustez instruments et
      effets, et construisez des arrangements. Expédiez les tâches d'édition
      fastidieuses en quelques secondes et explorez rapidement vos idées.
    link: /features
    linkText: Voir toutes les fonctionnalités

  - title: Votre propre IA, ou aucune
    details: >
      Utilisez une IA dans le cloud (Claude, Gemini, ChatGPT), optez pour des
      modèles locaux, gratuits et privés (Unsloth, Ollama, Bionic), ou
      passez-vous complètement d'IA et scriptez Live via l'API REST ouverte.
      Aucune dépendance.
    link: /installation
    linkText: Guide d'installation

  - title: Open source et gratuit pour toujours
    details: >
      Fondé sur un savoir partagé, et repartagé avec nous tous. Pas
      d'abonnement, pas de paywall, pas d'offre premium. Sous licence MIT et
      développé de façon entièrement ouverte.
    link: https://github.com/adamjmurray/producer-pal
    linkText: Voir sur GitHub
sourceHash: "f430a37c5540b47b"
---

<div class="quick-install">
<h2 class="quick-install-title" id="install">Installer en une étape</h2>
<p class="quick-install-subtitle">Ajoutez Producer Pal à votre application d'IA, ouvrez Ableton Live et dites <strong>« connecte-toi à Ableton »</strong>. L'IA s'occupe du reste.</p>
<p class="quick-install-cost">Producer Pal est gratuit. L'IA ne l'est pas, sauf si vous utilisez un modèle local : votre fournisseur d'IA facture l'utilisation, y compris les erreurs et les résultats que vous ne gardez pas.</p>
<div class="quick-install-grid">
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Code</h3>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/claude-code">Guide Claude
Code</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Codex CLI</h3>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/codex-cli">Guide Codex CLI</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Desktop</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
<span class="quick-install-download-label">Télécharger l'extension</span>
<span class="quick-install-download-sub">Producer_Pal.mcpb</span>
</a>
<a class="quick-install-more" href="/installation/claude-desktop">Guide Claude Desktop</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Toute autre application MCP</h3>

```bash
npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/other-mcp">Utilisez-la comme
commande du serveur MCP</a>
</div>
</div>
<div class="quick-install-device">
<div class="quick-install-device-text">
<h3 class="quick-install-name">Pas d'application d'IA ? Utilisez le chat intégré</h3>
<p>Téléchargez le périphérique Max for Live et déposez-le sur une piste MIDI. Il fonctionne avec des clés API et des modèles locaux.</p>
<p><a class="quick-install-more" href="/installation/chat-ui">Guide du chat intégré</a></p>
</div>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
<span class="quick-install-download-label">Télécharger le périphérique</span>
<span class="quick-install-download-sub">Producer_Pal.amxd · v{{ $frontmatter.version }}</span>
</a>
</div>
<div class="quick-install-card quick-install-api">
<h3 class="quick-install-name">Aucune IA ? Scriptez Live avec l'API REST</h3>
<p class="quick-install-api-text"><a href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">Téléchargez le périphérique</a> et déposez-le sur une piste MIDI. Ensuite, tout ce qui peut envoyer une requête HTTP peut lire et modifier votre Set Live.</p>

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

<a class="quick-install-more" href="/guide/rest-api">Guide de l'API REST</a>
</div>
<p class="quick-install-footnote">Nécessite Ableton Live 12.3+ avec Max for Live. Les commandes nécessitent Node.js 20+. ChatGPT, Antigravity, Mistral Vibe et toutes les autres options sont dans le <a href="/installation">Guide d'installation</a>.</p>
<p class="quick-install-footnote">Les résultats varient selon le modèle et la tâche et ne sont pas garantis. Voir <a href="/support#ai-costs-and-results">Coûts et résultats de l'IA</a>.</p>
</div>

## Démos {#demos}

<div class="demo-grid">
  <div>
    <p class="demo-video-label">Ableton Live Project Management with Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_pB3qESiIhw?si=6vrojGs5YENHtHDS"
        title="Ableton Live Project Management with Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Claude Desktop vs Ableton Live in 2026</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_p6Qll5Mqcs"
        title="Claude Desktop vs Ableton Live in 2026"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Transforming MIDI with AI in Ableton via Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/2T_w5Roe6jY"
        title="Transforming MIDI with AI in Ableton via Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Talking to Ableton Live with AI (via OpenAI Realtime 2)</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/iz2dyftiSFU"
        title="Talking to Ableton Live with AI (via OpenAI Realtime 2)"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
</div>

**Autres vidéos utiles :**

- [How to setup Producer Pal with Gemini](https://www.youtube.com/watch?v=A_NXOtnR57M&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  ([guide écrit](/installation/api-keys#gemini)). _Remarque : l'utilisation
  gratuite montrée ici est désormais très limitée._
- [How to setup Producer Pal with Gemini CLI](https://www.youtube.com/watch?v=jd3wTdDqd4Y&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  (pour les utilisateurs de la ligne de commande). _Remarque : Gemini CLI est
  désormais [Antigravity CLI](/installation/antigravity-cli), et l'utilisation
  gratuite montrée ici est désormais très limitée._

## À propos de Producer Pal {#about-producer-pal}

Producer Pal est un serveur **MCP** (Model Context Protocol) **pour Ableton**
fourni sous forme de périphérique Max for Live, et un moyen d'utiliser l'**IA
pour Ableton Live** sans quitter Live. Connectez un assistant IA, dites ce que
vous voulez en langage courant, et il effectue de vraies modifications dans
votre Set Live : création de pistes, écriture de clips MIDI et audio, réglage
des instruments et effets, construction d'arrangements.

Il fonctionne avec toute IA compatible MCP : Claude, Gemini, ChatGPT, Mistral,
et des modèles locaux via Unsloth, Ollama ou Bionic / LM Studio. L'IA est
facultative. Le même périphérique expose une [API REST](/guide/rest-api)
ouverte, donc tout ce qui peut envoyer une requête HTTP (scripts, agents de
code, vos propres outils) peut lire et modifier un Set Live sans aucune IA. Il
existe aussi une [Agent Skill](/guide/skills) portable pour Claude Code, Codex
CLI, Antigravity CLI et tout autre environnement compatible SKILL.md.

Il va au-delà de ce qu'un seul périphérique Max for Live peut faire. Un
[Remote Script](/guide/remote-script) Python (une surface de contrôle Live)
ajoute l'automation des clips, l'annulation, et le chargement de plug-ins et de
presets. De petits périphériques compagnons offrent un
[contrôle complet des plug-ins tiers](/guide/plugins), ajoutent
l'[expression par note (MPE)](/guide/automation#mpe), et écoutent une piste pour
mesurer son niveau, son image stéréo et son spectre afin de donner des conseils
de mixage.

Producer Pal est gratuit, open source (MIT) et développé de façon ouverte. Il
est régulièrement mis à jour pour prendre en charge les nouvelles
fonctionnalités d'Ableton Live.

## Assistance {#support}

Rejoignez la [communauté Discord](https://discord.gg/rmU3DSzgwH) pour poser des
questions, partager des astuces et échanger avec d'autres utilisateurs. Pour les
rapports de bugs, le dépannage et plus encore, consultez la
[page d'assistance](/support).
