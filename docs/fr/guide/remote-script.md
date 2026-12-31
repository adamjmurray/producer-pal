---
title: Remote Script
description:
  Installez, activez, mettez à jour et supprimez le Remote Script de Producer
  Pal, qui ajoute automation de clip, annulation et chargement de plug-ins à
  Ableton Live.
sourceHash: "94b504bddf95f3d0"
---

# Remote Script {#remote-script}

Le Remote Script est un petit script de surface de contrôle Ableton qui
s'exécute dans Live et fonctionne avec le périphérique Producer Pal.
Installez-le dans le cadre de l'installation standard. Il ajoute :

- **Automation de clip** : lire et écrire l'automation des clips (volume, pan,
  envois, paramètres de périphérique) avec
  [Update Clip](/features/tools#ppal-update-clip). L'automation des clips de
  l'Arrangement peut être écrite, mais pas relue. L'écrire nécessite Live 12.4
  ou une version ultérieure. Voir [Automation de clip](/guide/automation).
- **Annuler et rétablir** : chaque requête correspond à une seule étape
  d'annulation dans Live, donc Cmd+Z / Ctrl+Z annule uniquement cette requête
  ([quelques-unes en prennent deux](/support/known-issues#undo-redo-behavior)).
  L'IA peut aussi annuler et rétablir avec l'outil
  [Manage](/features/tools#ppal-manage). L'historique de Live inclut vos propres
  modifications, donc une annulation peut défaire quelque chose que vous avez
  fait.
- **Plug-ins et périphériques Max for Live** : charger des plug-ins VST/AU et
  des périphériques Max for Live par leur nom, par exemple « ajoute Pro-Q 4 à la
  piste de basse ». L'IA les trouve avec l'outil
  [Library](/features/tools#ppal-library). Sans le script,
  [Create Device](/features/tools#ppal-create-device) n'ajoute que les
  périphériques natifs de Live. Le
  [contrôle complet des plug-ins](/guide/plugins) en a aussi besoin. Quand un
  plug-in est installé dans plusieurs formats, son nom charge le VST3, puis
  l'AU, puis le VST2. Pour en obtenir un autre, donnez à l'IA son chemin dans le
  navigateur de Live, par exemple `Plug-Ins/AUv2/FabFilter/Pro-Q 4`.
- **Presets** : créer un périphérique ou un rack à partir d'un preset (`.adv` ou
  `.adg`), y compris les kits de batterie de vos Packs, ou appliquer un preset à
  un périphérique avec [Update Device](/features/tools#ppal-update-device). Un
  preset destiné à un autre périphérique, ou un rack, remplace le périphérique,
  et son automation est perdue.
- **Audio vers MIDI** : les commandes
  [Convert to New MIDI Track](https://www.ableton.com/en/manual/converting-audio-to-midi/)
  de Live. Chacune crée une nouvelle piste MIDI avec un instrument et un clip
  contenant les notes que Live détecte : **drums** reprend le rythme d'un audio
  percussif sans hauteur définie (grosse caisse, caisse claire et charleston
  vont dans un Drum Rack), **melody** les hauteurs d'un audio monophonique comme
  une voix ou un instrument seul, et **harmony** les hauteurs d'un audio
  polyphonique comme des accords ou un mix complet.
- **Plus de réglages de périphérique** : les plages de pitch-bend de Simpler, et
  les macros de rack qui sont assignées.
- **Ajouter Producer Pal à un nouveau Set** depuis un agent de code ou
  l'extension Claude Desktop. Cela nécessite aussi le périphérique dans votre
  Bibliothèque utilisateur (voir ci-dessous).

Il fonctionne sous macOS et Windows. Il écoute sur `http://127.0.0.1:3349`, ou
sur le prochain port libre (3351 à 3358) quand autre chose, comme un second
Live, l'utilise déjà. Producer Pal le trouve dans les deux cas.

## Installer depuis l'interface de chat {#install-from-the-chat-ui}

Cliquez sur **Finish installation…** dans l'onglet Main du périphérique. Ou
ouvrez l'[interface de chat](/guide/chat-ui) avec **Open Chat UI** et allez dans
**Settings → Installation**.

<img src="/img/producer-pal-chat-settings-remote-script-pre-install.png" alt="L'onglet Installation avant l'installation : le dossier de la Bibliothèque utilisateur, le périphérique pas encore dans la Bibliothèque utilisateur, et le Remote Script non installé" width="500"/>

1. **Confirmez le dossier de votre Bibliothèque utilisateur.** Producer Pal le
   lit dans la base de données du navigateur ou dans les réglages de Live, ou le
   trouve à l'emplacement par défaut. S'il est incorrect ou absent, collez le
   chemin vous-même : Live l'affiche dans **Réglages → Library → Location of
   User Library**.
   - macOS : `~/Music/Ableton/User Library`
   - Windows : `C:\Users\you\Documents\Ableton\User Library`
2. **Périphérique Max for Live :** cliquez sur **Copy** (ou **Update copy**)
   pour copier le périphérique Producer Pal dans
   `<User Library>/Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd`. Une
   seule copie à cet endroit sert à tous vos projets, et permet à un agent de
   code ou à l'extension Claude Desktop d'ajouter Producer Pal à un nouveau
   projet.
3. **Remote Script de surface de contrôle :** cliquez sur **Install** (ou
   **Update**). Le script est écrit dans
   `<User Library>/Remote Scripts/Producer_Pal`, en remplaçant toute copie plus
   ancienne.

### Remplacer le périphérique en cours par la copie de la Bibliothèque utilisateur {#swap-the-running-device-for-the-user-library-copy}

Votre Set Live garde en mémoire le fichier à partir duquel son périphérique a
été chargé, donc un périphérique chargé depuis Téléchargements reste lié à ce
fichier. Une fois que le Remote Script fonctionne et que la copie de la
Bibliothèque utilisateur est de la même version ou plus récente, cliquez sur
**Swap** sur la carte du périphérique Max for Live. La connexion à l'IA se coupe
un instant pendant que le nouveau périphérique démarre. **Enregistrez ensuite
votre Set Live** pour qu'il continue d'utiliser la copie de la Bibliothèque
utilisateur.

### Le rappel {#the-reminder}

L'onglet Main du périphérique affiche **Finish installation…** tant que la copie
de la Bibliothèque utilisateur est absente ou plus ancienne, que le Remote
Script est absent ou pas à jour, ou qu'un périphérique associé (comme un
[périphérique d'encapsulation de plug-in](/guide/plugins)) est absent ou pas à
jour. Il reste masqué tant que **Update available** est affiché. Pour le
désactiver, décochez **Warn when installation is incomplete** dans **Settings →
Installation**.

## Installer en demandant à l'IA {#install-by-asking-the-ai}

Si vous utilisez `npx producer-pal` ou l'extension Claude Desktop, demandez à
l'IA : « connecte-toi à Ableton ». Elle utilise l'outil
[Manage](/features/tools#ppal-manage) pour installer le script (elle trouve
votre Bibliothèque utilisateur, ou vous la demande) et vous indique les étapes
ci-dessous. Cela fonctionne avant que le périphérique soit lancé, et ce n'est
pas proposé en [mode petit modèle](/features#small-model-mode). Voir
[Claude Desktop](/installation/claude-desktop) pour l'installation complète.

## L'activer dans Live {#enable-it-in-live}

Un script qui vient d'être installé **ne fonctionne pas** encore :

<img src="/img/producer-pal-chat-settings-remote-script-post-install.png" alt="L'onglet Installation après l'installation, affichant Installed (not running) et les étapes Enable it in Live" width="500"/>

1. **Redémarrez Live.** Il ne recherche les Remote Scripts qu'au démarrage.
2. Allez dans **Réglages → Link, Tempo & MIDI**, et réglez un emplacement
   **Surface de contrôle** inutilisé sur **Producer Pal**. Laissez **Input** et
   **Output** sur **None**. Le script n'utilise pas le MIDI, donc vos autres
   surfaces de contrôle continuent de fonctionner.

<img src="/img/producer-pal-remote-script-control-surface-setup.png" alt="Les Réglages de Live, onglet Link, Tempo & MIDI, avec la Surface de contrôle 1 réglée sur Producer Pal, et Input et Output réglés sur None" width="500"/>

## Vérifier qu'il fonctionne {#check-it-s-working}

Après avoir redémarré Live, cliquez sur **Check again** (ou **Refresh**) dans
l'onglet Installation. Il affiche la version installée et indique si Live
l'exécute. « Running » signifie que Live l'a chargé et qu'il répond sur son port
:

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="L'onglet Installation avec le périphérique dans la Bibliothèque utilisateur et le Remote Script installé et en cours d'exécution dans Live" width="500"/>

S'il est indiqué comme installé mais pas en cours d'exécution, soit vous n'avez
pas redémarré Live, soit l'emplacement Surface de contrôle n'est pas réglé.

## Mise à jour {#updating}

Quand le script installé est plus ancien que celui de votre version de Producer
Pal, l'onglet propose **Update**. Cliquez dessus, puis redémarrez Live. Votre
réglage de Surface de contrôle est conservé.

Si le script installé est plus récent que votre périphérique Producer Pal,
l'onglet propose plutôt **Downgrade to match**.

Pas besoin d'ouvrir les réglages pour le remarquer. L'en-tête de l'interface de
chat affiche **(script update)** quand le script installé ne correspond pas à
votre version de Producer Pal, et **(restart Live)** quand Live exécute encore
une autre version que celle installée. Cliquez sur l'un ou l'autre pour ouvrir
l'onglet Installation. Le badge disparaît dès que Live exécute le script
installé.

## Désinstallation {#uninstalling}

Il n'y a pas encore de bouton de désinstallation, donc supprimez-le à la main :

1. Dans Live, remettez cet emplacement **Surface de contrôle** sur **None**.
2. Supprimez le dossier `Remote Scripts/Producer_Pal` de votre Bibliothèque
   utilisateur.
3. Redémarrez Live.

## Remarques {#notes}

- **Local uniquement.** Le script écoute sur `127.0.0.1`, donc rien en dehors de
  votre ordinateur ne peut l'atteindre. Il refuse aussi les requêtes provenant
  de pages web dans votre navigateur web.
- **La première liste de plug-ins est lente.** Live analyse vos dossiers de
  plug-ins la première fois qu'on la lui demande.
