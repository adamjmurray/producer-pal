// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "../locale-strings.ts";

// Machine-written. Needs a native speaker's review.
export const ITALIAN: LocaleStrings = {
  label: "Italiano",
  lang: "it",
  ogLocale: "it_IT",
  languageLabel: "Lingua",
  extraMenuLabel: "Altre opzioni",
  siteTitle: "Producer Pal — Ableton MCP per la produzione musicale con l'AI",
  titleTemplate:
    ":title | Producer Pal — Ableton MCP per la produzione musicale con l'AI",
  description:
    "Il server MCP aperto per Ableton: l'AI per Ableton Live, al passo con le ultime funzioni di Live. Funziona con Claude, Gemini, ChatGPT e modelli locali.",
  keywords:
    "Ableton MCP, AI per Ableton, Ableton Live AI, produzione musicale con l'AI, server MCP Max for Live, Claude Ableton, Gemini Ableton, ChatGPT Ableton, Ableton REST API",
  heroAnimation: {
    label:
      "Animazione: dei prompt digitati aggiungono un EQ a ogni traccia, copiano una clip in tutto l'arrangiamento, aggiungono un synth con l'automazione del filtro e poi creano clip di note in Ableton Live",
    mixPrompt: [
      "metti un EQ su tutte le tracce, con un passa-alto",
      "ovunque tranne batteria e basso",
    ],
    copyPrompt: [
      "copia la clip del synth ovunque tranne nel build-up",
      "e nel breakdown, aggiungi un filtro con un LFO lento",
    ],
    serumPrompt: ["aggiungi una traccia con Serum e automatizza il filtro"],
    writePrompts: [
      ["fai un beat con la cassa in quattro"],
      ["aggiungi una linea di basso in la minore"],
      ["ora degli accordi morbidi"],
      ["fammi sentire"],
    ],
  },
  languageNote:
    "Puoi già chattare con Producer Pal in italiano: l'AI ti capisce e risponde in italiano. Il dispositivo e l'interfaccia di chat, per ora, sono solo in inglese.",
  languageSuggestion: "Questa pagina è disponibile anche in italiano.",
  closeLanguageSuggestion: "Chiudi",
  translationNote: "Questa pagina è stata tradotta automaticamente.",
  translationNoteLink: "Hai trovato un errore? Aiutaci a migliorarla.",
  editPage: "Modifica questa pagina",
  englishOnly: "Disponibile solo in inglese",
  downloadMarkdown: "Scarica in Markdown",
  playVideo: "Riproduci il video: :title",
  navLabels: {
    // Top nav and section titles
    Installation: "Installazione",
    Vision: "Visione",
    Support: "Supporto",
    Guide: "Guida",
    Features: "Funzioni",
    Integrations: "Integrazioni",
    "How It Works": "Come funziona",
    // Installation
    "Use Your AI Subscription": "Usa il tuo abbonamento AI",
    "Desktop Apps": "App desktop",
    "CLI Coding Agents": "Agenti di programmazione da riga di comando",
    "Use API Keys": "Usa le chiavi API",
    "AI Routers": "Router AI",
    "Provider API Keys": "Chiavi API dei provider",
    "Use a Local Model": "Usa un modello locale",
    "Built-in Chat UI": "Interfaccia di chat integrata",
    "Other Options": "Altre opzioni",
    "Other MCP Clients": "Altri client MCP",
    "Remote Access": "Accesso remoto",
    "Choose by Provider": "Scegli in base al provider",
    "Multi / AI Routers": "Vari / Router AI",
    Upgrading: "Aggiornamento",
    // Guide and integrations
    "Device Interface": "Interfaccia del dispositivo",
    "Chat UI": "Interfaccia di chat",
    "Clip Automation": "Automazione delle clip",
    "Full Plug-in Control": "Controllo completo dei plug-in",
    "Context & Memory": "Contesto e memoria",
    "Customizing Skills": "Personalizzare le skill",
    "Optimizing Cost & Context": "Ottimizzare costi e contesto",
    "Tool Timeouts": "Timeout dei tool",
    Extending: "Estendere",
    "Migration Guide": "Guida alla migrazione",
    // Features and how it works
    "Tool Reference": "Riferimento dei tool",
    "Usage Examples": "Esempi di utilizzo",
    "MIDI Notation": "Notazione MIDI",
    Limitations: "Limitazioni",
    "Running Inside Live": "Dentro Live",
    "JSON Over Patch Cables": "JSON sui cavi di patch",
    "More Than a Wrapper": "Più di un wrapper",
    "Why Not an Extension": "Perché non un'estensione",
    // Support
    Troubleshooting: "Risoluzione dei problemi",
    "Known Issues": "Problemi noti",
    Translations: "Traduzioni",
  },
  theme: {
    outline: { label: "In questa pagina" },
    docFooter: { prev: "Pagina precedente", next: "Pagina successiva" },
    darkModeSwitchLabel: "Aspetto",
    lightModeSwitchTitle: "Passa al tema chiaro",
    darkModeSwitchTitle: "Passa al tema scuro",
    sidebarMenuLabel: "Menu",
    returnToTopLabel: "Torna su",
    langMenuLabel: "Cambia lingua",
    skipToContentLabel: "Vai al contenuto",
    notFound: {
      title: "Pagina non trovata",
      quote: "Questa pagina non esiste o è stata spostata.",
      linkText: "Vai alla home",
      linkLabel: "Vai alla home",
    },
    footer: {
      message: "Pubblicato con licenza MIT.",
      copyright:
        '© <a href="https://adammurray.link">Adam Murray</a> e i collaboratori di Producer Pal',
    },
  },
  search: {
    button: { buttonText: "Cerca", buttonAriaLabel: "Cerca" },
    modal: {
      displayDetails: "Mostra elenco dettagliato",
      resetButtonTitle: "Cancella la ricerca",
      backButtonTitle: "Chiudi la ricerca",
      // The Italian index holds only translated pages.
      noResultsText: "Nessun risultato nelle pagine in italiano per",
      footer: {
        selectText: "seleziona",
        selectKeyAriaLabel: "Invio",
        navigateText: "naviga",
        navigateUpKeyAriaLabel: "Freccia su",
        navigateDownKeyAriaLabel: "Freccia giù",
        closeText: "chiudi",
        closeKeyAriaLabel: "Esc",
      },
    },
  },
};
