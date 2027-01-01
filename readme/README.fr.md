<h1 align="center"><a href="https://producer-pal.org/fr/"><sub><img src="../assets/image/producer-pal-logo-animated.svg" height="40"/></sub> Producer Pal™</a></h1>

<!-- languages -->
<p align="center"><a href="../README.md">English</a> · <a href="./README.de.md">Deutsch</a> · <a href="./README.es.md">Español</a> · <b>Français</b> · <a href="./README.it.md">Italiano</a> · <a href="./README.ja.md">日本語</a></p>
<!-- /languages -->

**Contrôlez Ableton Live avec des mots**

Producer Pal est un **serveur MCP pour Ableton** qui apporte **l'IA à Ableton
Live**. Il fonctionne avec Claude, Gemini, ChatGPT, Ollama et d'autres. C'est
aussi une **API REST ouverte pour Ableton Live** : l'IA est facultative, donc
des scripts, des agents de code et vos propres outils peuvent lire et modifier
un Set Live simplement via HTTP.

<p align="center"><b>📖 <a href="https://producer-pal.org/fr/">producer-pal.org</a></b></p>

<a href="https://producer-pal.org/fr/"><img src="../assets/image/screenshot.png" alt="Capture d'écran de Producer Pal" width="1000"></a>

## Installation en une étape

Ajoutez Producer Pal à votre application d'IA, ouvrez Ableton Live et dites **«
connecte-toi à Ableton »**. L'IA s'occupe du reste.

### Claude Desktop

Téléchargez
[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### Application de bureau ChatGPT

Téléchargez
[producer-pal-codex.zip](https://producer-pal.org/downloads/producer-pal-codex.zip)
et
[importez-le en mode Codex](https://producer-pal.org/fr/installation/chatgpt-app)

### Claude Code

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

### Codex CLI

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

### Toute autre application MCP

Utilisez ceci comme commande du serveur MCP :

```bash
npx -y producer-pal@latest
```

### Pas d'application d'IA ?

Téléchargez
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
et déposez-le sur une piste MIDI. Il intègre une interface de chat qui
fonctionne avec des clés API et des modèles locaux.

### Pas d'IA du tout ?

Téléchargez
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
et déposez-le sur une piste MIDI. Ensuite, tout ce qui peut envoyer une requête
HTTP peut lire et modifier votre Set Live avec
l'[API REST](https://producer-pal.org/guide/rest-api) :

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

### Configuration requise

Nécessite [Ableton Live 12.3+](https://www.ableton.com/live/) avec
[Max for Live](https://www.ableton.com/live/max-for-live/). Live 12.4 ou
ultérieur est recommandé : quelques fonctions ne marchent pas sous 12.3. Les
commandes nécessitent [Node.js 20+](https://nodejs.org/en/download) ; ChatGPT et
Codex nécessitent la version 22+.

Producer Pal est gratuit. L'IA ne l'est pas, sauf si vous utilisez un modèle
local : votre fournisseur d'IA facture l'utilisation, y compris les erreurs et
les résultats que vous ne gardez pas. Les résultats varient selon le modèle et
la tâche, et ne sont pas garantis. Voir
[Coûts et résultats de l'IA](https://producer-pal.org/fr/support#ai-costs-and-results).

**→ [Guide d'installation](https://producer-pal.org/fr/installation)** pour
Antigravity, Mistral Vibe et toutes les autres options

## Démos

- [Ableton Live Project Management with Producer Pal](https://www.youtube.com/watch?v=_pB3qESiIhw)
- [Producer Pal Walk-through with Claude Desktop](https://www.youtube.com/watch?v=IB19LqTZQDU&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX&t=202s)

## Vision

Producer Pal existe pour aider les gens à faire de la musique, plutôt que
d'utiliser l'IA pour faire la musique à leur place. Il fonctionne avec n'importe
quel fournisseur d'IA, dans le cloud ou en local, ou sans IA du tout, et il est
open source.

**→ [Lire la Vision complète](https://producer-pal.org/fr/vision)**

## Ressources

- [Documentation](https://producer-pal.org/fr/)
- [API REST](https://producer-pal.org/guide/rest-api) &
  [Étendre Producer Pal](https://producer-pal.org/extending)
- [Tutoriels vidéo](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- [Dernières versions](https://github.com/adamjmurray/producer-pal/releases)
- [Communauté Discord](https://discord.gg/rmU3DSzgwH)
- [Retours et support](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Discussions](https://github.com/adamjmurray/producer-pal/discussions)
- [Issues](https://github.com/adamjmurray/producer-pal/issues)

## Contribuer

Mettez une étoile ⭐️ au dépôt pour aider d'autres personnes à découvrir Producer
Pal !

Vous voulez contribuer ? Consultez [CONTRIBUTING.md](../CONTRIBUTING.md). La
compilation depuis les sources et les autres détails techniques se trouvent dans
[DEVELOPERS.md](../DEVELOPERS.md).

Les pages en allemand, espagnol, français, italien et japonais sont traduites
automatiquement. Si l'une d'elles vous semble incorrecte, consultez
[Améliorer une traduction](https://producer-pal.org/fr/support/translations).

### Contributeurs

Créé par Adam Murray ([@adamjmurray](https://github.com/adamjmurray)).

Merci à toutes les personnes qui ont contribué à Producer Pal :

- Jeferson Araujo ([@jepharaujo](https://github.com/jepharaujo))
- Diego ([@DailyDisco](https://github.com/DailyDisco))
- [@egemenkaraokhiroba](https://github.com/egemenkaraokhiroba)
- Ilan Gitter ([@gitteri](https://github.com/gitteri))
- Eike Haß ([@eike-hass](https://github.com/eike-hass))
- Taylor Haun ([@taylorhaun](https://github.com/taylorhaun))
- Guido Macchi (contributeur externe)
- Roman ([@romanr](https://github.com/romanr))
- Bart Saunders ([@Trabz2020](https://github.com/Trabz2020))
- Serhii ([@joyshmitz](https://github.com/joyshmitz))
- [@sytham](https://github.com/sytham)
- Thomas Winckell ([@thomaswinckell](https://github.com/thomaswinckell))
- Dominik Zeman
  ([@dominikzeman56-cloud](https://github.com/dominikzeman56-cloud))

## Open source

Producer Pal est un logiciel open source sous [licence MIT](../LICENSE). Cela
signifie :

- Gratuit (pas d'abonnement, de paywall ni de fonctions « premium »)
- Le code source est public et le développement se fait sur GitHub
- Vous pouvez le forker, le modifier et le redistribuer, y compris dans des
  projets commerciaux, à condition de conserver la mention de licence
- Le nom Producer Pal est une marque, donc un fork doit porter son propre nom
  (voir [TRADEMARK.md](../TRADEMARK.md))

<!-- sourceHash: ffcfd4f2db549598 -->
