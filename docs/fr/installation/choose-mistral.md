---
description:
  Utilisez Mistral AI avec Ableton Live grâce à Producer Pal. Comparez
  l'interface de chat intégrée, l'application de bureau Mistral Vibe, Mistral
  Vibe CLI et Mistral Vibe Web.
sourceHash: "29726a343fbd6b38"
---

# Utiliser Mistral avec Producer Pal {#using-mistral-with-producer-pal}

Les modèles de Mistral AI fonctionnent avec Producer Pal via l'interface de chat
intégrée, l'application de bureau Mistral Vibe, Mistral Vibe CLI ou Mistral Vibe
sur le web.

## Options {#options}

| Option                                           | Idéal pour                        | Compromis                                                                                     |
| ------------------------------------------------ | --------------------------------- | --------------------------------------------------------------------------------------------- |
| [Interface de chat intégrée](./api-keys#mistral) | La plupart des utilisateurs       | Nécessite une clé API, intégration native.                                                    |
| [Mistral Vibe](./mistral-vibe)                   | Amateurs d'applications de bureau | Onglet Code uniquement. Les serveurs MCP s'ajoutent en modifiant un fichier de configuration. |
| [Mistral Vibe CLI](./mistral-vibe-cli)           | Développeurs                      | Agent en ligne de commande open source, dans le terminal.                                     |
| [Mistral Vibe Web](./mistral-vibe-web)           | Navigateur web uniquement         | Déconseillé : nécessite un [tunnel web](./remote-access#web-tunnels) public.                  |

## Recommandation {#recommendation}

L'**interface de chat intégrée** avec une clé API Mistral est la solution la
plus simple. **Mistral Vibe** convient à quiconque a un abonnement Mistral et
veut une application de bureau, et **Mistral Vibe CLI** est mieux adapté aux
développeurs qui préfèrent travailler dans le terminal. **Mistral Vibe Web**
fonctionne aussi, mais nécessite un tunnel web, ce qui expose Live sur
l'internet public.
