---
description:
  Contrôlez Ableton Live depuis un téléphone ou un autre ordinateur. Activez le
  Remote Control de Producer Pal sur votre réseau, ou utilisez un tunnel web
  pour les sites de chat.
sourceHash: "2d439c6349f54da4"
---

# Accès à distance {#remote-access}

Accédez à Producer Pal ailleurs que depuis l'ordinateur de Live : un autre
ordinateur de votre réseau, ou un site de chat (claude.ai, ChatGPT, Mistral
Vibe) via un tunnel web.

## Réseaux locaux {#local-networks}

Pour un studio, une salle de cours ou un concert sur un réseau local, vous
n'avez pas besoin de tunnel. Par défaut, seul l'ordinateur de Live peut se
connecter. Pour laisser entrer des téléphones et d'autres ordinateurs, activez
**Remote Control** dans l'[onglet Setup](/guide/device#setup-tab) du
périphérique. Ce réglage est enregistré pour cet ordinateur, pas dans vos Sets
Live. Il prend effet immédiatement, et les connexions ouvertes sont coupées un
instant. Vous pouvez aussi l'activer dans l'interface de chat, sous Settings →
Installation → Remote Control. Cela fonctionne depuis l'interface de chat
ouverte sur `localhost` sur l'ordinateur de Live. Les autres téléphones et
ordinateurs de votre réseau, les tunnels web et les autres sites web ne peuvent
pas l'activer.

::: warning Pas de mot de passe

Avec ce réglage activé, n'importe qui sur le même réseau peut contrôler Ableton
Live. Producer Pal n'a pas de mot de passe : ne l'activez donc que sur un réseau
de confiance, et désactivez-le quand vous avez terminé. Changer le port (par
défaut : 3350) rend une découverte accidentelle moins probable, mais ce n'est
pas un vrai contrôle d'accès.

Un client connecté peut aussi activer
l'[audio des samples](/features/tools#sample-audio) et recevoir les fichiers
audio utilisés dans votre Set Live.

:::

**Passage à la 2.6 :** auparavant, les autres téléphones et ordinateurs
pouvaient se connecter sans ce réglage. Désormais, ils ne le peuvent plus tant
que vous ne l'avez pas activé.

Mettez à jour le `:3350` dans les réglages de connexion de votre IA si vous
changez le port dans le périphérique Max for Live Producer Pal.

### Chatter depuis un téléphone ou un autre ordinateur {#chat-from-a-phone-or-another-computer}

1. Activez **Remote Control** dans l'onglet Setup du périphérique.
2. Connectez le téléphone ou l'autre ordinateur au même réseau Wi-Fi que
   l'ordinateur de Live.
3. Trouvez l'adresse IP de l'ordinateur de Live. Sur Mac : Réglages Système →
   Wi-Fi → Détails → TCP/IP. Sur Windows : Paramètres → Réseau et Internet →
   Wi-Fi → votre réseau.
4. Dans le navigateur web du téléphone, ouvrez `http://<that address>:3350`, par
   exemple `http://192.168.1.20:3350`.
5. Configurez l'IA dans les réglages du chat. Chaque navigateur web garde ses
   propres réglages : collez donc à nouveau votre clé API.

Certaines choses ne fonctionnent que sur l'ordinateur de Live : le mode vocal,
et la modification des réglages du périphérique lui-même. Dans les réglages de
l'interface de chat sur un autre appareil, **small model mode** et **notation**
ne s'appliquent qu'à ce navigateur web, et **Live API** et **Send sample audio
to MCP clients** affichent leurs réglages mais ne peuvent être modifiés que sur
l'ordinateur de Live.

Une [IA locale](./local-ai) qui tourne sur l'ordinateur de Live fonctionne aussi
depuis un téléphone : laissez l'URL d'Unsloth, d'Ollama ou de Bionic à sa valeur
par défaut (`http://localhost:8888`, `http://localhost:11434` ou
`http://localhost:1234`), et Producer Pal transmet le chat à l'ordinateur de
Live. Une URL personnalisée est appelée directement depuis le téléphone. Tant
que Remote Control ou un tunnel web est actif, quiconque peut atteindre Producer
Pal peut aussi utiliser votre IA locale de cette façon, et charger et décharger
des modèles Bionic / LM Studio (jamais en télécharger ni en supprimer).

### Clés API en HTTP non chiffré {#api-keys-over-plain-http}

L'interface de chat garde votre clé API dans le navigateur web, chiffrée. La clé
d'un fournisseur en ligne va directement de votre navigateur web au fournisseur,
sans passer par un serveur Producer Pal. (Le mode vocal, qui ne fonctionne que
sur l'ordinateur de Live, envoie la clé à Producer Pal sur cet ordinateur pour
obtenir un jeton de courte durée auprès du fournisseur.)

La clé d'une IA locale sur l'ordinateur de Live, comme celle d'Unsloth, est un
cas à part : depuis un téléphone ou un autre ordinateur, elle passe par Producer
Pal pour atteindre le serveur du modèle, via la même connexion non chiffrée
décrite plus bas.

Le chiffrement tient votre clé à l'écart du stockage en clair du navigateur web,
si bien qu'un programme qui fouille vos fichiers à la recherche de clés API ne
la trouvera pas. C'est mieux que de garder les clés dans un fichier texte en
clair, comme le font beaucoup d'outils. Cela n'arrête pas une attaque qui vise
délibérément l'interface de chat : la clé de déchiffrement se trouve dans le
même navigateur web, et n'importe quel script exécuté dans la page peut
l'utiliser.

Sur un téléphone ou un autre ordinateur, l'adresse commence par `http://`, donc
la connexion à l'interface de chat n'est pas chiffrée. Votre clé reste stockée
chiffrée, mais n'importe qui sur ce réseau pourrait modifier la page. Sur un
réseau de confiance, à la maison ou au studio, c'est généralement sans problème.
Un [tunnel web](#web-tunnels) offre une connexion chiffrée et c'est la meilleure
façon d'utiliser l'interface de chat depuis un autre ordinateur.

## Chat web {#web-chat}

Utilisez Producer Pal depuis le site de chat d'un fournisseur. Les sites web ne
peuvent pas atteindre Live sur votre ordinateur, donc chacun nécessite d'abord
un [tunnel web](#web-tunnels).

<!--@include: ../_partials/web-chat-warning.md-->

| Application web                    | Fournisseur | Coût                                   |
| ---------------------------------- | ----------- | -------------------------------------- |
| [Claude](./claude-web)             | Anthropic   | Compte Claude (abonnement recommandé)  |
| [ChatGPT](./chatgpt-web)           | OpenAI      | Abonnement (pour les réglages avancés) |
| [Mistral Vibe](./mistral-vibe-web) | Mistral     | Compte Mistral                         |

L'IA est la même que dans les applications de bureau. La contrepartie, c'est le
tunnel : plus de configuration, et Live est accessible à quiconque a le lien.

## Tunnels web {#web-tunnels}

Un tunnel donne à votre Producer Pal une adresse web publique. Un tunnel qui
tourne sur l'ordinateur de Live et pointe vers `localhost` fonctionne avec
**Remote Control** désactivé. Un tunnel qui tourne dans WSL2, Docker ou une
machine virtuelle, ou qui pointe vers l'adresse réseau de l'ordinateur,
nécessite que ce réglage soit activé.

L'interface de chat fonctionne à travers les tunnels ci-dessous. Sur votre
propre domaine (un tunnel Cloudflare nommé, un domaine ngrok personnalisé), la
connexion de claude.ai, ChatGPT ou Mistral Vibe fonctionne, mais l'interface de
chat et l'API REST pas encore.

::: danger Avertissement de sécurité

Producer Pal n'a pas d'authentification. Quiconque a l'URL de votre tunnel peut
contrôler Ableton Live. Gardez l'URL secrète et ne la partagez qu'avec des
collaborateurs de confiance. Si quelqu'un la découvre, redémarrez votre tunnel
pour obtenir une nouvelle URL.

Un client connecté peut aussi activer
l'[audio des samples](/features/tools#sample-audio) et recevoir les fichiers
audio utilisés dans votre Set Live.

:::

### Cloudflare Quick Tunnels (recommandé) {#cloudflare-quick-tunnels-recommended}

- Aucun compte nécessaire pour commencer
- Domaines aléatoires, pour pouvoir redémarrer si l'un d'eux fuite
- Installation : `brew install cloudflared` (macOS) ou
  [consultez le site pour les instructions d'installation](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- Lancement : `cloudflared tunnel --url http://localhost:3350`

### Pinggy {#pinggy}

- Aucune installation nécessaire sur macOS
- Lancement : `ssh -R 80:localhost:3350 a.pinggy.io`
- Offre gratuite limitée à 60 minutes,
  [consultez le site pour en savoir plus](https://pinggy.io/)

### ngrok {#ngrok}

::: warning Domaine permanent

ngrok attribue à l'inscription un domaine permanent unique à tous les comptes
gratuits, qui ne peut pas être changé s'il fuite. C'est pourquoi il n'est
recommandé que pour les clients payants de ngrok.

:::

- Installation : `brew install ngrok` (macOS) ou
  [consultez le site pour les instructions d'installation](https://ngrok.com)
- Lancement : `ngrok http http://localhost:3350`
