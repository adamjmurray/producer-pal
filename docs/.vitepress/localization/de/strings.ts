// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "../locale-strings.ts";

// Machine-written. Needs a native speaker's review.
export const GERMAN: LocaleStrings = {
  label: "Deutsch",
  lang: "de",
  ogLocale: "de_DE",
  languageLabel: "Sprache",
  extraMenuLabel: "Weitere Optionen",
  siteTitle: "Producer Pal — Ableton MCP für Musikproduktion mit KI",
  titleTemplate:
    ":title | Producer Pal — Ableton MCP für Musikproduktion mit KI",
  description:
    "Der offene Ableton-MCP-Server: KI für Ableton Live, passend zu den neuesten Live-Funktionen. Funktioniert mit Claude, Gemini, ChatGPT und lokalen Modellen.",
  keywords:
    "Ableton MCP, KI für Ableton, Ableton Live KI, Musikproduktion mit KI, KI-Musikproduktion, Max for Live MCP-Server, Claude Ableton, Gemini Ableton, ChatGPT Ableton, Ableton REST API",
  heroAnimation: {
    label:
      "Animation: Eingetippte Prompts setzen einen EQ auf jede Spur, kopieren einen Clip durchs ganze Arrangement, fügen einen Synthesizer mit Filter-Automation hinzu und schreiben dann Clips mit Noten in Ableton Live",
    mixPrompt: ["EQ auf jede Spur, Hochpass auf alles", "außer Drums und Bass"],
    copyPrompt: [
      "kopier den Synth-Clip überallhin, außer in Build-up",
      "und Breakdown, dazu einen Filter mit langsamem LFO",
    ],
    serumPrompt: ["leg eine Spur mit Serum an und automatisier den Filter"],
    writePrompts: [
      ["mach einen Four-on-the-Floor-Beat"],
      ["dazu eine Bassline in a-Moll"],
      ["jetzt ein paar weiche Akkorde"],
      ["lass mal hören"],
    ],
  },
  languageNote:
    "Du kannst mit Producer Pal schon jetzt auf Deutsch chatten: Die KI versteht dich und antwortet auf Deutsch. Das Gerät und die Chat-Oberfläche selbst gibt es bisher nur auf Englisch.",
  languageSuggestion: "Diese Seite gibt es auch auf Deutsch.",
  closeLanguageSuggestion: "Schließen",
  translationNote: "Diese Seite wurde maschinell übersetzt.",
  translationNoteLink:
    "Fehler entdeckt? Hilf mit, die Übersetzung zu verbessern.",
  editPage: "Diese Seite bearbeiten",
  englishOnly: "Nur auf Englisch verfügbar",
  downloadMarkdown: "Als Markdown herunterladen",
  playVideo: "Video abspielen: :title",
  navLabels: {
    // Top nav and section titles
    Guide: "Anleitung",
    Features: "Funktionen",
    Integrations: "Integrationen",
    "How It Works": "So funktioniert es",
    // Installation
    "Use Your AI Subscription": "Dein KI-Abo nutzen",
    "Desktop Apps": "Desktop-Apps",
    "CLI Coding Agents": "Coding-Agents für die Kommandozeile",
    "Use API Keys": "API-Schlüssel nutzen",
    "AI Routers": "KI-Router",
    "Provider API Keys": "API-Schlüssel der Anbieter",
    "Use a Local Model": "Lokales Modell nutzen",
    "Built-in Chat UI": "Integrierte Chat-Oberfläche",
    "Other Options": "Weitere Optionen",
    "Other MCP Clients": "Andere MCP-Clients",
    "Remote Access": "Fernzugriff",
    "Choose by Provider": "Nach Anbieter auswählen",
    "Multi / AI Routers": "Mehrere / KI-Router",
    Upgrading: "Aktualisieren",
    // Guide and integrations
    "Device Interface": "Geräteoberfläche",
    "Chat UI": "Chat-Oberfläche",
    "Clip Automation": "Clip-Automation",
    "Full Plug-in Control": "Volle Plug-in-Steuerung",
    "Context & Memory": "Kontext & Gedächtnis",
    "Customizing Skills": "Skills anpassen",
    "Optimizing Cost & Context": "Kosten & Kontext optimieren",
    "Tool Timeouts": "Tool-Zeitlimits",
    Extending: "Erweitern",
    "Migration Guide": "Migrationsanleitung",
    // Features and how it works
    "Tool Reference": "Tool-Referenz",
    "Usage Examples": "Anwendungsbeispiele",
    "MIDI Notation": "MIDI-Notation",
    Limitations: "Einschränkungen",
    "Running Inside Live": "Direkt in Live",
    "JSON Over Patch Cables": "JSON über Patchkabel",
    "More Than a Wrapper": "Mehr als ein Wrapper",
    "Why Not an Extension": "Warum keine Extension",
    // Support
    Troubleshooting: "Fehlerbehebung",
    "Known Issues": "Bekannte Probleme",
    Translations: "Übersetzungen",
  },
  theme: {
    outline: { label: "Auf dieser Seite" },
    docFooter: { prev: "Vorherige Seite", next: "Nächste Seite" },
    darkModeSwitchLabel: "Darstellung",
    lightModeSwitchTitle: "Zum hellen Design wechseln",
    darkModeSwitchTitle: "Zum dunklen Design wechseln",
    sidebarMenuLabel: "Menü",
    returnToTopLabel: "Nach oben",
    langMenuLabel: "Sprache ändern",
    skipToContentLabel: "Zum Inhalt springen",
    notFound: {
      title: "Seite nicht gefunden",
      quote: "Diese Seite gibt es nicht, oder sie ist umgezogen.",
      linkText: "Zur Startseite",
      linkLabel: "Zur Startseite",
    },
    footer: {
      message: "Veröffentlicht unter der MIT-Lizenz.",
      copyright:
        '© <a href="https://adammurray.link">Adam Murray</a> und Mitwirkende an Producer Pal',
    },
  },
  search: {
    button: { buttonText: "Suchen", buttonAriaLabel: "Suchen" },
    modal: {
      displayDetails: "Ausführliche Liste anzeigen",
      resetButtonTitle: "Suche zurücksetzen",
      backButtonTitle: "Suche schließen",
      // The German index holds only translated pages.
      noResultsText: "Keine Treffer auf den deutschen Seiten für",
      footer: {
        selectText: "auswählen",
        selectKeyAriaLabel: "Eingabetaste",
        navigateText: "navigieren",
        navigateUpKeyAriaLabel: "Pfeil nach oben",
        navigateDownKeyAriaLabel: "Pfeil nach unten",
        closeText: "schließen",
        closeKeyAriaLabel: "Escape",
      },
    },
  },
};
