---
title: So funktioniert Producer Pal
description:
  Wie Producer Pal einen Node.js-Server und die Steuerung per Live API in einem
  einzigen Max-for-Live-Gerät ausführt und was es der Live API hinzufügt.
sourceHash: "3fb5a7832bd44b86"
---

# So funktioniert Producer Pal {#how-it-works}

Von außen ist Producer Pal ein einziges Gerät, das du auf eine Spur ziehst.
Darunter laufen ein **vollständiger Node.js-Server** und die **Echtzeitsteuerung
von Ableton Live** gemeinsam in diesem einen Max-for-Live-Gerät.

- **[Running Inside Ableton Live](/how-it-works/running-inside-live)**: das
  große Ganze. Eine moderne Node.js-Laufzeitumgebung und Lives vollständige API,
  vereint in einem Gerät, und warum ein KI-Musikassistent beides braucht.

- **[Die Brücke: JSON über Patchkabel](/how-it-works/the-bridge)**: wie der
  Node.js-Server und die Live-API-Engine miteinander kommunizieren,
  einschließlich der Aufteilung übergroßer Nachrichten in Teilstücke und wie
  Warnungen auf dem Rückweg erfasst werden.

- **[Mehr als ein Live-API-Wrapper](/how-it-works/more-than-a-wrapper)**: die
  Verfeinerungen, die der KI eine brauchbare Schnittstelle geben, und die
  Workarounds, die Fähigkeiten ergänzen, die die Live API gar nicht bietet,
  darunter eine Eigenschaft, die Live nie dokumentiert hat.

- **[Warum keine Ableton-Extension?](/how-it-works/why-not-an-extension)**: wie
  sich das mit Abletons Extensions SDK vergleicht und was Producer Pal heute
  kann, was eine Extension nicht kann.
