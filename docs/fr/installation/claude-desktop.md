---
description:
  "Connectez Claude Desktop à Ableton Live. Téléchargez et installez l'extension
  Producer Pal : Claude peut installer le périphérique Max for Live pour vous."
sourceHash: "4c69265bf4e2ac60"
---

# Installation dans Claude Desktop {#claude-desktop-installation}

L'application Claude Desktop d'Anthropic est un moyen simple d'utiliser Producer
Pal avec un compte Claude.

<!--@include: ../_partials/plan-usage-note.md-->

## Configuration requise {#requirements}

<div class="download-band download-band-compact download-band-dual">
  <p class="download-subtitle">Téléchargez l'extension, puis suivez les étapes ci-dessous. Claude peut installer le périphérique pour vous.</p>
  <div class="download-actions">
    <a class="download-btn download-btn-primary" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
      <span class="download-btn-label">Extension Claude Desktop</span>
      <span class="download-btn-sub">Producer_Pal.mcpb (pour Claude Desktop)</span>
    </a>
    <a class="download-btn" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
      <span class="download-btn-label">Périphérique Max for Live (facultatif)</span>
      <span class="download-btn-sub">Producer_Pal.amxd (pour l'installer vous-même)</span>
    </a>
  </div>
</div>

<!--@include: ../_partials/live-version.md-->

- [Claude Desktop](https://claude.ai/download) (nécessite un compte Anthropic)

## Étapes d'installation {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Télécharger l'extension Claude Desktop {#_1-download-the-claude-desktop-extension}

Téléchargez
[l'extension Claude Desktop de Producer Pal (`Producer_Pal.mcpb`)](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### 2. Installer l'extension dans Claude Desktop {#_2-install-the-extension-in-claude-desktop}

Allez dans Claude Desktop → Settings → Desktop app, faites défiler jusqu'à
**Extensions**, puis cliquez sur « Manage » :

![Extensions dans les réglages de Claude Desktop](/img/claude-desktop-extensions-setting.png)

Faites ensuite glisser `Producer_Pal.mcpb` dans l'écran Extensions :

![Installer dans Claude Desktop](/img/install-in-claude.png)

### 3. Terminer l'installation {#_3-complete-the-installation}

N'oubliez pas de cliquer sur « Install » pour terminer l'installation dans
Claude Desktop :

![Installer dans Claude Desktop, partie 2](/img/install-in-claude-2.png)

**À propos de l'avertissement de sécurité :** Anthropic affiche cet
avertissement pour toutes les extensions, par mesure de sécurité générale.
Producer Pal est open source et vous pouvez examiner tout son code sur
[GitHub](https://github.com/adamjmurray/producer-pal) avant de l'installer.

Les autres modes de connexion évitent cet avertissement, mais ne sont pas plus
sûrs, car Producer Pal exécute le même logiciel dans Live dans tous les cas.
Cette extension apporte aussi des facilités : elle peut répondre quand Live
n'est pas lancé, installer pour vous le [Remote Script](/guide/remote-script) et
le périphérique Max for Live, et ajouter le périphérique à un Set Live qui ne
l'a pas.

### 4. Vérifier l'installation {#_4-verify-installation}

Producer Pal apparaît maintenant dans l'écran Extensions :

![Producer Pal installé dans Claude Desktop](/img/claude-desktop-extension-installed.png)

Dans une conversation, Producer Pal doit apparaître dans le menu « + », sous «
Plugins » (vérifiez qu'il est activé quand vous commencez une conversation) :

![Producer Pal dans le menu Plugins de Claude](/img/tools-in-claude.png)

### 5. Commencer à utiliser Producer Pal {#_5-start-using-producer-pal}

Avec Live ouvert, commencez une conversation par « connecte-toi à Ableton ».
Autorisez les outils de Producer Pal quand Claude essaie de les utiliser :

![Autoriser les outils de Producer Pal](/img/producer-pal-permission.png)

::: tip Éviter les demandes d'autorisation

Au lieu d'approuver les outils un par un, vous pouvez :

- Aller dans Settings → Desktop app → Extensions, cliquer sur « Configure » à
  côté de Producer Pal, et régler **Tool permissions** sur « Always allow » :

  ![Autorisations des outils de Producer Pal](/img/claude-desktop-tool-permissions.png)

- Ou passer la conversation en mode **Auto**. Claude ne demande plus
  d'autorisation pour la plupart des outils (comme ceux en lecture seule), mais
  peut encore le faire pour certains.

:::

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Commencer une conversation avec Producer Pal](/img/screenshot.png)

<!--@include: ../_partials/check-it-works.md-->

## Paramètres avancés {#advanced-settings}

L'extension propose quelques paramètres facultatifs en haut de son écran «
Configure » (**Claude Desktop → Settings → Desktop app → Extensions → Producer
Pal → Configure**). La plupart des gens n'ont jamais besoin d'y toucher : les
valeurs par défaut sont recommandées.

![Paramètres de l'extension Producer Pal](/img/claude-desktop-extension-settings.png)

- **Ableton device URL** : l'adresse du périphérique Max for Live (par défaut
  `http://127.0.0.1:3350`). Ne la modifiez que si vous avez changé le port du
  périphérique ou si vous vous connectez par le réseau.
- **MIDI notation** : la façon dont Producer Pal lit et écrit les notes des
  clips. Trois valeurs sont valides : `barbeat` (recommandée pour Claude Sonnet,
  Opus et Fable), `stark` (va bien avec **Small model mode**) ou `midi-json` (va
  bien avec **JSON output**). Laissez vide, ou saisissez autre chose, pour
  suivre le réglage actuel du périphérique (`barbeat` par défaut).
- **Small model mode** : simplifie les outils et les instructions pour les
  modèles plus petits. Peut améliorer les résultats avec **Claude Haiku** ;
  déconseillé sinon, car Claude Sonnet, Opus et Fable gèrent l'ensemble complet
  des outils. Ne l'activez qu'une fois le périphérique dans votre Set Live : il
  masque l'outil qui configure Producer Pal.
- **Direct Live API** : active l'outil avancé
  [`ppal-live-api`](/features/tools#ppal-live-api) pour un accès direct au
  [Live Object Model](https://docs.cycling74.com/apiref/lom/). Une solution de
  secours pour un contrôle sur mesure et le débogage quand les outils standard
  ne suffisent pas, déconseillée par défaut.
- **JSON output** : renvoie les résultats des outils en JSON au lieu du format
  compact par défaut. Déconseillé en usage normal (cela augmente l'utilisation
  de tokens), mais utile quand vous voulez que Claude exécute du code sur les
  résultats.
- **Tools** / **Disable tools** : restreignent les [outils](/features#toolset)
  que voit Claude Desktop. Des noms d'outils séparés par des virgules
  (`read-clip` ou `ppal-read-clip`) et/ou des groupes : `core`, `session`,
  `actions`, `live-set`, `track`, `scene`, `clip`, `device`, `advanced`,
  `read-only`. Retirer un outil retire aussi les [skills](/features#skills) qui
  l'enseignent, donc chaque conversation est plus légère. `ppal-connect` est
  toujours conservé.

::: info Ces paramètres sont propres à l'extension

Ils s'appliquent à Claude Desktop et à rien d'autre :
l'[interface de chat](/guide/chat-ui) et tout autre client MCP connecté gardent
leurs propres paramètres.

Cela vaut dans les deux sens pour les trois cases à cocher : **Small model
mode**, **Direct Live API** et **JSON output** sont désactivés ici, sauf si vous
les activez ici. Les activer dans l'onglet Setup du périphérique ne change pas
ce que voit Claude Desktop. **MIDI notation**, **Tools** et **Disable tools**
sont différents : laissez l'un d'eux vide et l'extension suit le périphérique.

:::

## Dépannage {#troubleshooting}

Si cela ne fonctionne pas, consultez le
[guide de dépannage](/support/troubleshooting).
