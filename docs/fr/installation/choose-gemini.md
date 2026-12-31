---
description:
  Utiliser Google Gemini avec Ableton Live et Producer Pal. Comparez l'interface
  de chat intégrée, Google Antigravity et Antigravity CLI. Conseils sur les
  modèles.
sourceHash: "5717409643c61f52"
---

# Utiliser Gemini avec Producer Pal {#using-gemini-with-producer-pal}

Les modèles Gemini de Google s'intègrent bien à Producer Pal, de plusieurs
façons.

## Options {#options}

| Option                                          | Idéal pour                        | Compromis                                                                                  |
| ----------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ |
| [Interface de chat intégrée](./api-keys#gemini) | Un premier essai rapide           | Installation facile. Un usage régulier demande une facturation ou un routeur IA.           |
| [Google Antigravity](./antigravity)             | Amateurs d'applications de bureau | L'application d'agent de Google. Les serveurs MCP s'ajoutent en modifiant un fichier JSON. |
| [Antigravity CLI](./antigravity-cli)            | Développeurs                      | Dans le terminal. Un abonnement Google AI augmente les limites de la CLI.                  |

Antigravity CLI peut aussi utiliser l'[Agent Skill](/guide/skills) portable au
lieu de MCP.

## Recommandation {#recommendation}

**L'interface de chat intégrée avec Gemini** est le moyen le plus rapide de
l'essayer. Obtenez une [clé API](https://aistudio.google.com/apikey) pour
commencer. L'usage gratuit que Google propose ne durera pas longtemps dans une
vraie session : pour un usage régulier, accédez plutôt à Gemini via un
[routeur IA](./ai-routers#openrouter).

## Notes sur les modèles {#model-notes}

- Gemini 4 Neon recommandé
- Pour un usage régulier :
  - [OpenRouter](./ai-routers#openrouter) avec Gemini : l'option payante la plus
    simple
  - [Google Antigravity](./antigravity) ou [Antigravity CLI](./antigravity-cli)
    avec un abonnement Google AI : des limites plus élevées sans configurer de
    facturation API
