---
sourceHash: "3821e029e63cb774"
---

- **Stell die Kontextlänge** in den Einstellungen des Modells ein. So viel kann
  die KI auf einmal im Kopf behalten. Mehr braucht mehr Speicher und läuft
  langsamer:
  - **Small model mode**, für ältere oder weniger leistungsstarke Computer:
    **16k (16000)**. Das Verbinden braucht etwa 6k mit dem fokussierten
    Werkzeugsatz oder 10k mit allen Werkzeugen, und jede Anfrage etwa 3k bis 5k
    mehr. Beginne alle paar Anfragen einen neuen Chat. 12k ist das Minimum, mit
    dem es funktioniert.
  - **Ohne Small model mode**, für einen leistungsstarken Computer: **48k oder
    mehr**. Allein das Verbinden braucht etwa 31k.
- **Bionic / LM Studio: Stell Context Overflow auf Stop at Limit**, wenn du in
  der Chat-Oberfläche von Producer Pal chattest. Standardmäßig verwirft ein
  voller Kontext stillschweigend die Mitte der Unterhaltung, manchmal auch deine
  letzte Anfrage, und die KI verliert den Faden oder fängt von vorn an. Mit Stop
  at Limit bekommst du stattdessen eine Fehlermeldung: Klick auf 🗜 neben der
  Fehlermeldung, um die Unterhaltung zu verdichten und weiterzumachen, oder
  erhöhe die Kontextlänge und versuch es noch einmal. Das wird pro Modell
  eingestellt:
  - **Bionic**: Settings &rarr; Library, zeig auf das Modell, klick auf sein
    Zahnrad und schau unter **Generation** nach.
  - **LM Studio**: Library, wähle das Modell aus, dann den Tab **Inference**.
- **Halte es einfach:** Beginne mit einem leeren Live-Set und kurzem Material,
  etwa MIDI-Clips von 4 Takten oder weniger. Kleine Modelle werden angewiesen,
  zu löschen und neu anzufangen, statt Änderungen vorzunehmen (außer einfachen
  Ergänzungen).
- **Wenn etwas schiefgeht, geh zurück.** Lösche die letzten Nachrichten oder
  bearbeite deine letzte Nachricht und versuche es noch einmal, statt zu
  versuchen, die KI zu korrigieren.
- **Schließ Apps, die du nicht brauchst**, damit das Modell mehr von deinem
  Computer bekommt.
