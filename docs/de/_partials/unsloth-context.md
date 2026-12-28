---
sourceHash: "3a3a47535b1f3a10"
---

Der **Auto**-Kontext von Unsloth passt das Modell an deinen freien Speicher an,
und das ist für die meisten Setups richtig. Producer Pal braucht 16k (16000) im
Small Model Mode, oder ohne ihn 48k oder mehr auf einem leistungsstarken
Computer. Wenn Auto weniger ergibt (die Anzeige oben rechts in Unsloths Chat
zeigt es, etwa `1.6k / 13.1k`), klicke im Modellauswahlmenü auf das Zahnrad
(**Load settings**) neben dem Modell:

<img src="/img/unsloth-model-load-settings.png" alt="Load settings für ein Modell im Modellauswahlmenü von Unsloth" width="450"/>

Stelle **Context** ein und klicke auf **Load model**. Ein höherer Wert als Auto
kann das Modell stark verlangsamen, wenn deinem Computer der Speicher ausgeht:

<img src="/img/unsloth-16k-context.png" alt="Context auf 16000 in den Ausführungseinstellungen von Unsloth" width="400"/>
