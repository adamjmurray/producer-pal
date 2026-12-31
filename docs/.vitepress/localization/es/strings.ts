// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "../locale-strings.ts";

// Machine-written. Needs a native speaker's review.
export const SPANISH: LocaleStrings = {
  label: "Español",
  lang: "es",
  ogLocale: "es_ES",
  languageLabel: "Idioma",
  extraMenuLabel: "Más opciones",
  siteTitle: "Producer Pal — Ableton MCP para producción musical con IA",
  titleTemplate:
    ":title | Producer Pal — Ableton MCP para producción musical con IA",
  description:
    "El servidor MCP abierto para Ableton: IA para Ableton Live, al día con las últimas funciones de Live. Funciona con Claude, Gemini, ChatGPT y modelos locales.",
  keywords:
    "Ableton MCP, IA para Ableton, Ableton Live IA, producción musical con IA, servidor MCP Max for Live, Claude Ableton, Gemini Ableton, ChatGPT Ableton, Ableton REST API",
  heroAnimation: {
    label:
      "Animación: unos prompts escritos añaden un EQ a cada pista, copian un clip por todo el arreglo, añaden un sintetizador con automatización del filtro y luego crean clips con notas en Ableton Live",
    mixPrompt: [
      "pon un EQ en cada pista, con paso alto en todas",
      "menos en batería y bajo",
    ],
    copyPrompt: [
      "copia el clip de sinte en todas partes menos en el",
      "build-up y el breakdown, añade un filtro con LFO lento",
    ],
    serumPrompt: ["añade una pista con Serum y automatiza el filtro"],
    writePrompts: [
      ["haz un beat four-on-the-floor"],
      ["añade una línea de bajo en la menor"],
      ["ahora unos acordes suaves"],
      ["a ver cómo suena"],
    ],
  },
  languageNote:
    "Ya puedes chatear con Producer Pal en español: la IA te entiende y responde en español. El dispositivo y la interfaz de chat, por ahora, solo están en inglés.",
  languageSuggestion: "Esta página también está disponible en español.",
  closeLanguageSuggestion: "Cerrar",
  translationNote: "Esta página se tradujo automáticamente.",
  translationNoteLink: "¿Has visto un error? Ayuda a mejorarla.",
  editPage: "Editar esta página",
  englishOnly: "Solo disponible en inglés",
  downloadMarkdown: "Descargar como Markdown",
  playVideo: "Reproducir vídeo: :title",
  navLabels: {
    // Top nav and section titles
    Installation: "Instalación",
    Vision: "Visión",
    Support: "Soporte",
    Roadmap: "Hoja de ruta",
    Guide: "Guía",
    Features: "Funciones",
    Integrations: "Integraciones",
    "How It Works": "Cómo funciona",
    // Installation
    "Use Your AI Subscription": "Usa tu suscripción de IA",
    "Desktop Apps": "Apps de escritorio",
    "CLI Coding Agents": "Agentes de programación de línea de comandos",
    "Use API Keys": "Usa claves de API",
    "AI Routers": "Routers de IA",
    "Provider API Keys": "Claves de API de proveedores",
    "Use a Local Model": "Usa un modelo local",
    "Built-in Chat UI": "Interfaz de chat integrada",
    "Other Options": "Otras opciones",
    "Other MCP Clients": "Otros clientes MCP",
    "Remote Access": "Acceso remoto",
    "Choose by Provider": "Elegir por proveedor",
    "Multi / AI Routers": "Varios / Routers de IA",
    Upgrading: "Actualizar",
    // Guide and integrations
    "Device Interface": "Interfaz del dispositivo",
    "Chat UI": "Interfaz de chat",
    "Clip Automation": "Automatización de clips",
    "Full Plug-in Control": "Control total de plug-ins",
    "Context & Memory": "Contexto y memoria",
    "Customizing Skills": "Personalizar Skills",
    "Optimizing Cost & Context": "Optimizar coste y contexto",
    "Tool Timeouts": "Tiempos de espera de tools",
    Extending: "Ampliar",
    "Migration Guide": "Guía de migración",
    // Features and how it works
    "Tool Reference": "Referencia de tools",
    "Usage Examples": "Ejemplos de uso",
    "MIDI Notation": "Notación MIDI",
    Limitations: "Limitaciones",
    "Running Inside Live": "Dentro de Live",
    "JSON Over Patch Cables": "JSON por cables de patch",
    "More Than a Wrapper": "Más que un wrapper",
    "Why Not an Extension": "Por qué no una extensión",
    // Support
    Troubleshooting: "Solución de problemas",
    "Known Issues": "Problemas conocidos",
    Translations: "Traducciones",
  },
  theme: {
    outline: { label: "En esta página" },
    docFooter: { prev: "Página anterior", next: "Página siguiente" },
    darkModeSwitchLabel: "Apariencia",
    lightModeSwitchTitle: "Cambiar al tema claro",
    darkModeSwitchTitle: "Cambiar al tema oscuro",
    sidebarMenuLabel: "Menú",
    returnToTopLabel: "Volver arriba",
    langMenuLabel: "Cambiar idioma",
    skipToContentLabel: "Saltar al contenido",
    notFound: {
      title: "Página no encontrada",
      quote: "Esta página no existe o se ha movido.",
      linkText: "Ir al inicio",
      linkLabel: "Ir al inicio",
    },
    footer: {
      message: "Publicado bajo la licencia MIT.",
      copyright:
        '© <a href="https://adammurray.link">Adam Murray</a> y colaboradores de Producer Pal',
    },
  },
  search: {
    button: { buttonText: "Buscar", buttonAriaLabel: "Buscar" },
    modal: {
      displayDetails: "Mostrar lista detallada",
      resetButtonTitle: "Borrar búsqueda",
      backButtonTitle: "Cerrar búsqueda",
      // The Spanish index holds only translated pages.
      noResultsText: "Sin resultados en las páginas en español para",
      footer: {
        selectText: "seleccionar",
        selectKeyAriaLabel: "Intro",
        navigateText: "navegar",
        navigateUpKeyAriaLabel: "Flecha arriba",
        navigateDownKeyAriaLabel: "Flecha abajo",
        closeText: "cerrar",
        closeKeyAriaLabel: "Escape",
      },
    },
  },
};
