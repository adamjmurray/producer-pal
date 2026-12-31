---
description:
  Réparez Producer Pal quand l'IA n'utilise pas ses outils, que la connexion
  échoue ou que chaque appel d'outil expire. Couvre aussi npx et le Remote
  Script.
sourceHash: "f4d37d295af889e2"
---

# Dépannage {#troubleshooting}

## L'IA n'utilise pas Producer Pal {#ai-won-t-use-producer-pal}

### Vérifiez votre configuration {#verify-your-setup}

- Le périphérique Max for Live Producer Pal tourne dans Ableton Live et affiche
  « Producer Pal Running »
- Les outils Producer Pal sont activés dans votre application d'IA (la plupart
  des applications permettent de voir les outils/extensions MCP disponibles)
- Si l'un des deux manquait, lancez une nouvelle conversation. Si cela ne
  fonctionne pas, redémarrez complètement votre application d'IA.

### Si l'IA affirme ne pas pouvoir interagir avec Ableton Live {#if-ai-claims-it-can-t-interact-with-ableton-live}

1. Demandez « quels outils as-tu ? »
2. Vérifiez qu'elle liste des outils Producer Pal comme `ppal-connect`
3. Dites « appelle ton outil ppal-connect »

Une fois ppal-connect appelé, Producer Pal devrait fonctionner. Si «
connecte-toi à Ableton » ne le déclenche pas, essayez :

- « connecte-toi à Ableton avec tes outils »
- « connecte-toi à Ableton avec ton outil ppal-connect »

Si les outils sont visibles mais que l'IA ne les appelle pas, vérifiez que vous
utilisez un modèle qui prend en charge l'appel d'outils. Beaucoup de modèles
locaux (dont certains dans Bionic) ne prennent pas en charge les outils.

## Problèmes de connexion {#connection-issues}

- Assurez-vous que le périphérique Producer Pal est chargé et tourne dans
  Ableton Live
- Vérifiez que le port 3350 n'est pas bloqué par un pare-feu
- La protection web d'un antivirus (par exemple Norton Safe Web) peut casser la
  connexion même sur le même ordinateur. Ajoutez une exception pour `127.0.0.1`
  dans l'antivirus. Si votre application d'IA se connecte avec une URL
  `localhost`, remplacez-la par `http://127.0.0.1:3350` pour que l'exception
  s'applique. Claude Desktop et `npx producer-pal` utilisent `127.0.0.1` par
  défaut depuis la v2.6.1.
- Vous vous connectez depuis un autre ordinateur ou un téléphone, une VM, WSL2
  ou Docker ? Activez **Remote Control** dans
  l'[onglet Setup](/guide/device#setup-tab) du périphérique. Cette option est
  désactivée par défaut.
- Pour les connexions à distance, vérifiez que votre
  [tunnel](/installation/remote-access#web-tunnels) est actif

## Chaque appel d'outil expire {#every-tool-call-times-out}

L'application d'IA se connecte et liste les outils, mais chaque appel échoue
avec « Tool call timed out » (ou, depuis la v2.7.0, « Producer Pal's device
isn't answering its server »), même dans un Set Live vide.

Producer Pal a besoin que l'audio de Live soit activé. Dans Réglages → Audio de
Live, réglez **Driver Type** sur autre chose que « No Audio » (sur macOS, «
CoreAudio »). Tout refonctionne immédiatement, sans avoir à recharger le
périphérique.

Depuis la v2.7.0, vous pouvez vérifier depuis un terminal :

```bash
curl -s http://127.0.0.1:3350/status
```

`"deviceAnswered": false` signifie que le serveur tourne mais ne parvient pas à
joindre le périphérique.

Si seules les grosses opérations manquent de temps, consultez
[Délais d'expiration des outils](/guide/timeouts).

## Serveur MCP introuvable {#mcp-server-not-found}

- Si vous utilisez npx : assurez-vous que Node.js 20+ est installé et accessible
  depuis votre terminal
- Essayez de lancer `npx -y producer-pal@latest` manuellement pour vérifier
  qu'il fonctionne (il n'affichera rien, mais il ne devrait ni renvoyer d'erreur
  ni s'arrêter avant que vous fassiez ctrl+c)

## `npx` exécute une ancienne version {#npx-is-running-an-old-version}

Si vous vous connectez avec `npx producer-pal` (utilisé par Codex, Claude Code
et la plupart des autres configurations CLI/MCP), votre agent de code peut
échouer avec une **erreur trompeuse**, souvent du genre « cannot connect to MCP
server », alors qu'Ableton Live et le périphérique Producer Pal tournent
correctement. Quand le périphérique a été mis à jour mais que le pont est encore
dans une ancienne version, les deux peuvent être incompatibles, et l'agent
signale un échec de connexion générique qui n'indique pas le vrai problème.

La cause est généralement **une ancienne copie de `producer-pal` déjà présente
sur votre machine**. Avant de télécharger quoi que ce soit, `npx` cherche une
commande `producer-pal` déjà installée et l'exécute à la place, sans vérifier la
version. Il en trouve une si :

- vous avez un jour lancé `npm install -g producer-pal`, ou
- vous lancez votre agent depuis un dossier de projet qui a son propre
  `producer-pal` dans `node_modules`.

**Solution : fixez `@latest` dans votre configuration MCP.**

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest"]
}
```

Avec une étiquette de version, `npx` ignore la copie déjà installée et interroge
npm à chaque fois. Redémarrez ensuite votre application d'IA.

Si vous avez une ancienne installation globale, vous pouvez aussi la supprimer
pour que plus rien ne masque `npx` :

```bash
npm uninstall -g producer-pal
```

::: tip Ne réglez pas ce problème avec `npm install -g producer-pal@latest`

Cela fonctionne aujourd'hui et casse à la prochaine version. Vous vous retrouvez
avec une ancienne copie globale qui masque `npx`, ce qui est justement le
problème de départ. Fixez plutôt `@latest` dans la configuration.

:::

## L'IA ignore des parties des Skills {#the-ai-misses-parts-of-the-skills}

La connexion charge les Skills de Producer Pal, environ 70 000 caractères.
Certaines applications coupent un résultat d'outil aussi long, ou l'enregistrent
dans un fichier et n'en montrent qu'une partie à l'IA. L'IA dit alors que le
résultat de la connexion a été tronqué, ou ignore des conseils pratiques qu'elle
devrait connaître, comme le workflow de mixage.

- **Unsloth :** passez **Settings** &rarr; **Chat** &rarr; **Tool output
  length** à 128 000.
- **Codex et l'application ChatGPT :** Producer Pal leur transmet les Skills en
  plusieurs résultats plus petits. Voir
  [plus bas](#codex-misses-parts-of-the-skills) si le problème persiste.
- **Mistral Vibe CLI :** il n'a pas de réglage pour cela, donc Producer Pal lui
  transmet les Skills en plusieurs résultats plus petits. La connexion prend
  quelques appels.
- **Google Antigravity :** il n'a pas de réglage pour cela. Producer Pal demande
  à l'IA de lire tout le résultat. Si elle ne le fait pas, dites-lui : « Lis
  tout le résultat de la connexion. »

## Codex ignore des parties des Skills {#codex-misses-parts-of-the-skills}

Dans Codex (la CLI, le mode Codex de l'application ChatGPT ou l'extension pour
IDE), l'IA dit que le résultat de la connexion a été tronqué, ou ignore des
conseils pratiques qu'elle devrait connaître, comme le workflow de mixage.

Codex coupe les longs résultats d'outils à environ 10 000 tokens. Producer Pal
2.7.0 et ultérieur transmet plutôt les Skills à Codex en plusieurs résultats
plus petits : la connexion prend donc quelques appels et ne nécessite aucun
réglage dans Codex. Si le problème persiste :

- Mettez à jour le périphérique Producer Pal dans Live vers la 2.7.0 ou
  ultérieure.
- Si votre configuration Codex lance Producer Pal avec `npx`, vérifiez qu'elle
  indique `producer-pal@latest`, puis redémarrez Codex et lancez une nouvelle
  conversation.

## Les outils n'apparaissent pas {#tools-not-appearing}

- Désactivez puis réactivez le périphérique Producer Pal dans Live
- Redémarrez votre interface d'IA
- Consultez la console Max pour y trouver des messages d'erreur (cliquez sur le
  menu à trois points en haut à droite du périphérique et choisissez « Open Max
  Window »)

## Certaines fonctionnalités nécessitent Live 12.4+ {#some-features-require-live-12-4}

Producer Pal fonctionne sur Live 12.3, mais certaines fonctionnalités
nécessitent **Live 12.4 ou ultérieur**. Elles reposent sur des capacités de la
version de Max fournie avec Live 12.4 et suivants.

<!--@include: ../_partials/live-version.md-->

Symptômes sur les versions plus anciennes de Live :

- L'IA indique qu'elle ne peut pas lire votre bibliothèque Live, ou ne peut pas
  faire l'une des choses listées ci-dessus, et dit qu'il vous faut Live 12.4 ou
  ultérieur.
- Sur les anciennes versions de Producer Pal, le périphérique peut ne pas
  démarrer, avec une erreur mentionnant `node:sqlite` dans la console Max.

Que faire :

- **Mettez à jour Ableton Live vers la 12.4 ou ultérieure** (recommandé).
- **Si vous utilisez une version autonome de Max** (par exemple pour développer
  avec Max) au lieu du Max fourni avec Live, assurez-vous qu'elle est à jour.
  Vous pouvez aussi désactiver l'option « Use Max Application » dans les
  préférences de Live pour que Live utilise son propre Max intégré.

La connexion à Ableton et les autres outils continuent de fonctionner sur la
12.3.

## Les fonctionnalités du Remote Script ne fonctionnent pas {#remote-script-features-not-working}

Si l'IA dit que l'automation, l'annulation ou le chargement de plug-ins
nécessitent le Remote Script, ou qu'il faut le mettre à jour, ouvrez **Settings
→ Installation** dans l'interface de chat (ou cliquez sur **Finish
installation…** sur le périphérique) et vérifiez le Remote Script :

- **Non installé :** cliquez sur **Install**, redémarrez Live et choisissez
  Producer Pal comme Surface de contrôle.
- **Installé mais inactif :** redémarrez Live et vérifiez que l'emplacement
  Surface de contrôle est réglé sur Producer Pal.
- **Mise à jour proposée :** un script obsolète est ignoré tant que vous ne
  l'avez pas mis à jour. Cliquez sur **Update**, puis redémarrez Live.

Consultez [Remote Script](/guide/remote-script#check-it-s-working) pour plus de
détails.

## Après une mise à jour {#after-upgrading}

Si Producer Pal ne fonctionne plus après l'installation d'une nouvelle version :

- **Utilisateurs de Claude Desktop :** assurez-vous d'avoir désinstallé
  l'ancienne extension avant d'installer la nouvelle
- **Tous les utilisateurs :** vérifiez que vous avez remplacé le périphérique
  `.amxd` (et l'extension `.mcpb` si elle fait partie de votre installation)
- **Utilisateurs du Remote Script :** mettez-le à jour dans **Settings →
  Installation**, puis redémarrez Live (voir
  [Remote Script](/guide/remote-script#updating))
- Essayez de supprimer puis de rajouter le périphérique Producer Pal dans
  Ableton Live
- Redémarrez complètement votre application d'IA
- Lancez une nouvelle conversation

## Besoin d'aide ? {#still-need-help}

Si ces étapes n'ont pas résolu votre problème, consultez la
[liste des tickets ouverts](https://github.com/adamjmurray/producer-pal/issues)
ou
[ouvrez un nouveau ticket](https://github.com/adamjmurray/producer-pal/issues/new/choose).
Vous pouvez aussi poser votre question dans
[GitHub Discussions](https://github.com/adamjmurray/producer-pal/discussions).
