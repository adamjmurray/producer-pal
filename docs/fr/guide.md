---
title: Premiers pas
description:
  Premiers pas avec Producer Pal, le serveur MCP pour Ableton et la production
  musicale avec l'IA. Guide rapide pour installer et connecter votre IA.
sourceHash: "986ddc0fab0c16f4"
---

# Premiers pas {#getting-started}

Producer Pal est un serveur MCP pour Ableton, une [API REST](/guide/rest-api) et
une [Agent Skill](/guide/skills) portable. Trois façons d'accéder au même
périphérique Max for Live.

## Installation {#installation}

Pour des instructions d'installation détaillées selon votre plateforme d'IA,
consultez le [guide d'installation](/installation).

Trois façons d'obtenir une IA :

- **[Votre abonnement IA](/installation#option-1-use-your-subscription)** - Vous
  payez déjà pour Claude, ChatGPT, Gemini ou Mistral ? Utilisez son application
  de bureau ou son
  [agent de code en ligne de commande](/installation#command-line). L'usage est
  décompté des limites de votre forfait
- **[Clés API à l'usage](/installation#option-2-use-api-keys)** - Essayez
  presque n'importe quel modèle d'IA dans l'interface de chat intégrée, via un
  routeur IA comme OpenRouter ou votre propre clé API
- **[Un modèle local](/installation#option-3-use-a-local-model)** - Gratuit et
  hors ligne avec Unsloth, Ollama ou Bionic / LM Studio, sur un ordinateur
  puissant

Aucune IA nécessaire pour ceux-ci :

- **[Agent Skill](/guide/skills)** - Déposez un dossier dans Claude Code, Codex
  CLI ou Antigravity CLI, sans configuration MCP
- **[REST API](/guide/rest-api)** - Pilotez Live par scripts simplement via HTTP,
  sans IA

Vous avez déjà un client compatible MCP ? Connectez-vous avec `npx producer-pal`
([configuration](/installation/other-mcp), [référence CLI](/guide/npx-cli))

## Démarrage rapide {#quick-start}

Après l'installation :

1. Ouvrez Ableton Live avec votre projet
2. Chargez le périphérique Max for Live Producer Pal sur une piste MIDI
   ([télécharger la dernière version](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd))
3. Installez le [Remote Script](/guide/remote-script) : cliquez sur **Finish
   installation…** dans le périphérique pour ouvrir l'onglet Installation de
   l'interface de chat, cliquez sur **Install**, redémarrez Live, puis réglez
   une **Surface de contrôle** sur **Producer Pal** dans **Réglages → Link,
   Tempo & MIDI**. C'est recommandé pour tout le monde. Cela ajoute l'automation
   de clip, les fonctions annuler et rétablir, et le chargement de plug-ins.
4. Connectez-vous à Producer Pal dans votre interface d'IA
5. Dites « connecte-toi à ableton »
6. Essayez une commande simple :
   - « Qu'y a-t-il dans mon projet ? »
   - « Crée une nouvelle piste MIDI appelée Basse »
   - « Passe le tempo à 108 BPM »

Vous utilisez plutôt l'[Agent Skill](/guide/skills) ? Sa procédure de démarrage se charge 
des étapes 4 et 5.. Vous utilisez directement l'[API REST](/guide/rest-api) ? La connexion 
n'est pas automatique : si un modèle est impliqué, appelez d'abord 
`ppal-connect`, qui renvoie les skills et le [contexte](/guide/context). Un simple script 
peut appeler les autres outils directement.

## Interface utilisateur {#user-interface}

- [Interface du périphérique](/guide/device) - Les onglets et réglages du
  périphérique Max for Live
- [Interface de chat](/guide/chat-ui) - L'interface de chat intégrée, dans le
  navigateur web
- [Contexte et mémoire](/guide/context) - Renseignez l'IA sur votre projet et
  vos préférences, et voyez ce qu'elle retient de vous

## Étapes suivantes {#next-steps}

- Consultez les [exemples d'utilisation](/features/examples) pour des exemples
  détaillés et des astuces
- Parcourez la [liste des fonctionnalités](/features) pour voir tout ce que
  Producer Pal sait faire
- Réduisez le coût de chaque conversation avec
  [Optimiser le coût et le contexte](/guide/optimizing)
- Regardez les [vidéos de démonstration](/#demos) et les
  [tutoriels vidéo](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- Découvrez ce qui arrive dans la [feuille de route](/roadmap)

## Besoin d'aide ? {#need-help}

- Rendez-vous sur la [page Support](/support) pour de l'aide, signaler des bugs,
  et plus encore
