---
description:
  "Mettez Producer Pal à la dernière version : périphérique Max for Live et
  Remote Script, à la main ou via votre IA. Résolvez les problèmes de mise à
  jour."
outline: [2, 3]
sourceHash: "d7316412d967b143"
---

# Mettre à jour Producer Pal {#upgrading-producer-pal}

La dernière version est
v{{ $frontmatter.version }} ([quoi de neuf ?](https://github.com/adamjmurray/producer-pal/releases/latest)).

Vérifiez la version affichée sur votre périphérique, puis choisissez une
section.

## Mettre à jour à la main {#update-by-hand}

Suivez cette section si vous êtes en 2.4 ou avant, si vous utilisez l'interface
de chat, une application web, la REST API ou l'Agent Skill, ou si la section
suivante ne correspond pas à votre configuration. Votre IA ne peut pas mettre à
jour un périphérique 2.4 : faites-le donc à la main. Cela prend quelques
minutes.

1. Téléchargez le nouveau
   [Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd).
2. Enregistrez-le à la place de l'ancienne
   copie. <!--@include: ../_partials/save-device.md-->

3. Live demande s'il faut remplacer l'ancien. Cliquez sur **OK** :

<img src="/img/upgrade-amxd-in-user-library.png" alt="Live demandant s'il faut remplacer le Producer_Pal.amxd existant" width="450"/>

4. Rouvrez votre Set Live et vérifiez que le périphérique affiche
   v{{ $frontmatter.version }}.
5. Sur le périphérique, cliquez sur **Finish installation…** (ou sur **Open Chat
   UI**, puis **Settings → Installation**). Cliquez sur **Install** (ou
   **Update**) à côté de Control Surface remote script. Si **Max for Live
   device** affiche **Install the companion devices**, cliquez aussi dessus :
   les périphériques compagnons (comme les
   [périphériques d'encapsulation de plug-ins](/guide/plugins)) s'installent
   séparément du Remote Script.
6. <!--@include: ../_partials/control-surface.md-->
   Si vous aviez déjà configuré le Remote Script, Live garde en mémoire votre
   choix de Surface de contrôle : il suffit de redémarrer.
7. **Claude Desktop uniquement :** allez dans Settings → Desktop app →
   Extensions, cliquez sur le menu `...` de Producer Pal et choisissez
   **Uninstall**. Ouvrez ensuite le nouveau
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
   (voir [Installation dans Claude Desktop](./claude-desktop)).
8. Redémarrez votre application d'IA et démarrez une nouvelle conversation.

Les applications configurées avec `npx -y producer-pal@latest` (Claude Code,
Codex, Antigravity CLI et d'autres) se mettent à jour d'elles-mêmes, tout comme
le chat intégré.

## Laisser votre IA faire la mise à jour {#let-your-ai-update-it}

Pour la version 2.5 ou ultérieure, avec `npx producer-pal` ou l'extension Claude
Desktop (pas en mode petit modèle), et avec le
[Remote Script](/guide/remote-script) en marche.

1. Mettez à jour la connexion. Claude Desktop : désinstallez l'ancienne
   extension (Settings → Desktop app → Extensions, menu `...`, **Uninstall**) et
   ouvrez le nouveau
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb).
   `npx -y producer-pal@latest` : rien à faire. Redémarrez ensuite votre
   application d'IA et démarrez une nouvelle conversation.
2. Demandez à l'IA de **mettre à jour Producer Pal et son Remote Script**.
3. Redémarrez Live. Votre réglage de Surface de contrôle est conservé. L'IA peut
   vous demander de redémarrer en cours de route ; faites-le, puis laissez-la
   continuer.

## Situations moins courantes {#less-common-situations}

La plupart des gens peuvent passer cette section. Chaque partie ne compte que si
elle décrit votre configuration.

### Périphérique enregistré hors de la Bibliothèque utilisateur {#device-saved-outside-the-user-library}

Désormais, installez-le dans le dossier Max MIDI Effect comme indiqué plus haut.
Certaines fonctions l'y cherchent, comme un agent de code qui ajoute Producer
Pal à un Set Live, et d'autres suivront. Vos Sets existants utilisent toujours
l'ancienne copie : dans chacun, supprimez le périphérique Producer Pal et
ajoutez-le à nouveau depuis le dossier Max MIDI Effect.

### Projets enregistrés avec « Collect All and Save » {#projects-saved-with-collect-all-and-save}

Si **Files from User Library** était réglé sur **Yes**, le projet garde sa
propre copie du périphérique, que la mise à jour n'atteint donc pas. Dans chacun
de ces projets, supprimez le périphérique Producer Pal et ajoutez-le à nouveau
depuis le dossier Max MIDI Effect.

<img src="/img/collect-all-and-save.png" alt="La fenêtre Collect All and Save de Live avec Files from User Library réglé sur Yes" width="450"/>

### Mise à jour depuis une version antérieure à 2.1.0 {#upgrading-from-a-version-before-2-1-0}

Copiez le contexte de votre projet (le texte de l'onglet Context du
périphérique) en lieu sûr avant de remplacer le périphérique, puis collez-le
dans le nouveau. Depuis la 2.1.0, le contexte du projet est sauvegardé dans le
dossier de votre projet Live et est conservé automatiquement
([à une exception près](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices)).

### Utilisation de `npx producer-pal` sans `@latest` {#using-npx-producer-pal-without-latest}

Remplacez-le par `npx -y producer-pal@latest` pour toujours récupérer la version
actuelle. Voir
[`npx` exécute une ancienne version](/support/troubleshooting#npx-is-running-an-old-version).

### Appeler Producer Pal depuis vos propres scripts {#calling-producer-pal-from-your-own-scripts}

Via [MCP](/guide/npx-cli), la [REST API](/guide/rest-api) ou un
[agent skill](/guide/skills), les formats d'entrée et de sortie peuvent changer
légèrement à chaque version. Consultez le [guide de migration](/guide/migration)
pour voir ce qui a changé depuis votre version.

## Si quelque chose ne fonctionne pas {#if-something-s-not-working}

- Vérifiez que vous avez remplacé le fichier `.amxd`, et non ajouté une deuxième
  copie
- Essayez de supprimer le périphérique Producer Pal de votre Set et de l'ajouter
  à nouveau depuis le dossier Max MIDI Effect
- Claude Desktop : vérifiez que vous avez d'abord désinstallé l'ancienne
  extension
- Le Remote Script indique qu'il n'est pas à jour : **Settings → Installation →
  Update**, puis redémarrez Live
- **Finish installation…** s'affiche toujours après la mise à jour du Remote
  Script : **Settings → Installation → Install the companion devices**
- Redémarrez complètement votre application d'IA et démarrez une nouvelle
  conversation

Consultez le [guide de dépannage](/support/troubleshooting) pour plus d'aide.

## Historique des versions {#version-history}

Consultez
l'[historique complet des versions](https://github.com/adamjmurray/producer-pal/releases)
sur GitHub.
