---
title: Cómo funciona
description:
  Cómo Producer Pal ejecuta un servidor Node.js y controla la Live API dentro de
  un solo dispositivo Max for Live, y qué añade sobre la Live API.
sourceHash: "94accde7d1aa6e04"
---

# Cómo funciona {#how-it-works}

Desde fuera, Producer Pal es un solo dispositivo que colocas en una pista. Por
dentro, ejecuta un **servidor Node.js completo** y el **control en tiempo real
de Ableton Live** juntos, dentro de ese único dispositivo Max for Live.

- **[Funcionamiento dentro de Ableton Live](/how-it-works/running-inside-live)**:
  la visión general. Un entorno de ejecución Node.js moderno y la API completa
  de Live, fusionados en un solo dispositivo, y por qué un asistente musical con
  IA necesita ambos.

- **[El puente: JSON por cables de patch](/how-it-works/the-bridge)**: cómo se
  comunican el servidor Node.js y el motor de la Live API, incluido el sistema
  de fragmentación para mensajes demasiado grandes y cómo se capturan los avisos
  en el camino de vuelta.

- **[Más que un wrapper de la Live API](/how-it-works/more-than-a-wrapper)**:
  los ajustes que dan a la IA una interfaz manejable, y las soluciones
  alternativas que añaden capacidades que la Live API no ofrece en absoluto,
  incluida una propiedad que Live nunca documentó.

- **[¿Por qué no una extensión de Ableton?](/how-it-works/why-not-an-extension)**:
  cómo se compara con el Extensions SDK de Ableton, y qué puede hacer Producer
  Pal hoy que una extensión no puede.
