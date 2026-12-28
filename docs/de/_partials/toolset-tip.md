---
sourceHash: "b2c62449f3c7d26e"
---

`--tools` behält nur, was du aufführst; `--disable-tools` entfernt, was du
aufführst. Beide akzeptieren Tool-Namen (`read-clip` oder `ppal-read-clip`) und
Gruppennamen: `core`, `session`, `actions`, `live-set`, `track`, `scene`,
`clip`, `device`, `advanced` und `read-only`. Führe
`npx producer-pal@latest --list-tools` aus, um die Gruppen und die Tools
auszugeben, die das laufende Gerät gerade anbietet.

Wenn du ein Tool zurückhältst, fällt auch der Teil der
[Producer Pal Skills](/features#skills) weg, der es erklärt. So zahlst du in
jeder Unterhaltung weder für das Schema des Tools _noch_ für seine Anleitung.
`--tools read-only` kürzt den Skills-Text um mehr als die Hälfte.

Beide Flags gelten nur für diesen Client: Die [Chat-Oberfläche](/guide/chat-ui)
und deine anderen MCP-Clients behalten ihre eigenen Tools. `ppal-connect` bleibt
immer erhalten, denn darüber verbindet sich die KI und erhält die Skills.

Ein Haken bei `--tools`: Es behält, was du aufführst, indem es alles andere
zurückhält, und „alles andere“ ist die Tool-Liste, die diese Kopie von
`npx producer-pal` kennt. Ein Tool, das in einer neueren Version von Producer
Pal dazukommt, bleibt also aktiviert, bis du aktualisierst. `--disable-tools`
nennt Tools direkt und kann daher auch in einer älteren Kopie ein neueres Tool
zurückhalten; nur die Namen seiner _Gruppen_ sind auf die oben genannten
beschränkt.
