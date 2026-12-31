// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "../locale-strings.ts";

// Machine-written. Needs a native speaker's review.
export const FRENCH: LocaleStrings = {
  label: "Français",
  lang: "fr",
  ogLocale: "fr_FR",
  languageLabel: "Langue",
  extraMenuLabel: "Plus d'options",
  siteTitle: "Producer Pal — Ableton MCP pour la production musicale avec l'IA",
  titleTemplate:
    ":title | Producer Pal — Ableton MCP pour la production musicale avec l'IA",
  description:
    "Le serveur MCP ouvert pour Ableton : l'IA pour Ableton Live, à jour avec les dernières fonctions de Live. Fonctionne avec Claude, Gemini, ChatGPT et les modèles locaux.",
  keywords:
    "Ableton MCP, IA pour Ableton, Ableton Live IA, production musicale avec l'IA, serveur MCP Max for Live, Claude Ableton, Gemini Ableton, ChatGPT Ableton, Ableton REST API",
  heroAnimation: {
    label:
      "Animation : des prompts saisis ajoutent un EQ à chaque piste, copient un clip dans tout l'arrangement, ajoutent un synthé avec une automation de filtre, puis créent des clips de notes dans Ableton Live",
    mixPrompt: [
      "mets un EQ sur chaque piste, passe-haut partout",
      "sauf batterie et basse",
    ],
    copyPrompt: [
      "copie le clip de synthé partout sauf dans le build-up",
      "et le breakdown, ajoute un filtre avec un LFO lent",
    ],
    serumPrompt: ["ajoute une piste avec Serum et automatise le filtre"],
    writePrompts: [
      ["fais un beat four-on-the-floor"],
      ["ajoute une ligne de basse en la mineur"],
      ["maintenant des accords doux"],
      ["fais-moi écouter ça"],
    ],
  },
  languageNote:
    "Vous pouvez déjà discuter avec Producer Pal en français : l'IA vous comprend et répond en français. Le périphérique et l'interface de chat, eux, n'existent pour l'instant qu'en anglais.",
  languageSuggestion: "Cette page existe aussi en français.",
  closeLanguageSuggestion: "Fermer",
  translationNote: "Cette page a été traduite automatiquement.",
  translationNoteLink: "Une erreur ? Aidez-nous à l'améliorer.",
  editPage: "Modifier cette page",
  englishOnly: "Disponible uniquement en anglais",
  downloadMarkdown: "Télécharger en Markdown",
  playVideo: "Lire la vidéo : :title",
  navLabels: {
    // Top nav and section titles
    Guide: "Guide",
    Features: "Fonctions",
    Integrations: "Intégrations",
    "How It Works": "Comment ça marche",
    // Installation
    "Use Your AI Subscription": "Utiliser votre abonnement IA",
    "Desktop Apps": "Applications de bureau",
    "CLI Coding Agents": "Agents de code en ligne de commande",
    "Use API Keys": "Utiliser des clés API",
    "AI Routers": "Routeurs IA",
    "Provider API Keys": "Clés API des fournisseurs",
    "Use a Local Model": "Utiliser un modèle local",
    "Built-in Chat UI": "Interface de chat intégrée",
    "Other Options": "Autres options",
    "Other MCP Clients": "Autres clients MCP",
    "Remote Access": "Accès à distance",
    "Choose by Provider": "Choisir par fournisseur",
    "Multi / AI Routers": "Plusieurs / Routeurs IA",
    Upgrading: "Mise à jour",
    // Guide and integrations
    "Device Interface": "Interface du périphérique",
    "Chat UI": "Interface de chat",
    "Clip Automation": "Automation de clip",
    "Full Plug-in Control": "Contrôle complet des plug-ins",
    "Context & Memory": "Contexte et mémoire",
    "Customizing Skills": "Personnaliser les Skills",
    "Optimizing Cost & Context": "Optimiser coût et contexte",
    "Tool Timeouts": "Délais des tools",
    Extending: "Étendre",
    "Migration Guide": "Guide de migration",
    // Features and how it works
    "Tool Reference": "Référence des tools",
    "Usage Examples": "Exemples d'utilisation",
    "MIDI Notation": "Notation MIDI",
    Limitations: "Limites",
    "Running Inside Live": "Au cœur de Live",
    "JSON Over Patch Cables": "Du JSON par câbles de patch",
    "More Than a Wrapper": "Plus qu'un wrapper",
    "Why Not an Extension": "Pourquoi pas une extension",
    // Support
    Troubleshooting: "Dépannage",
    "Known Issues": "Problèmes connus",
    Translations: "Traductions",
  },
  theme: {
    outline: { label: "Sur cette page" },
    docFooter: { prev: "Page précédente", next: "Page suivante" },
    darkModeSwitchLabel: "Apparence",
    lightModeSwitchTitle: "Passer au thème clair",
    darkModeSwitchTitle: "Passer au thème sombre",
    sidebarMenuLabel: "Menu",
    returnToTopLabel: "Haut de page",
    langMenuLabel: "Changer de langue",
    skipToContentLabel: "Aller au contenu",
    notFound: {
      title: "Page introuvable",
      quote: "Cette page n'existe pas ou a été déplacée.",
      linkText: "Retour à l'accueil",
      linkLabel: "Retour à l'accueil",
    },
    footer: {
      message: "Publié sous licence MIT.",
      copyright:
        '© <a href="https://adammurray.link">Adam Murray</a> et les contributeurs de Producer Pal',
    },
  },
  search: {
    button: { buttonText: "Rechercher", buttonAriaLabel: "Rechercher" },
    modal: {
      displayDetails: "Afficher la liste détaillée",
      resetButtonTitle: "Effacer la recherche",
      backButtonTitle: "Fermer la recherche",
      // The French index holds only translated pages.
      noResultsText: "Aucun résultat dans les pages en français pour",
      footer: {
        selectText: "sélectionner",
        selectKeyAriaLabel: "Entrée",
        navigateText: "naviguer",
        navigateUpKeyAriaLabel: "Flèche haut",
        navigateDownKeyAriaLabel: "Flèche bas",
        closeText: "fermer",
        closeKeyAriaLabel: "Échap",
      },
    },
  },
};
