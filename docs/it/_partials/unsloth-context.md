---
sourceHash: "d3d762bc08080ece"
---

Il contesto **Auto** di Unsloth adatta il modello alla memoria libera che hai, e
per la maggior parte delle configurazioni va bene così. Producer Pal ha bisogno
di 16k (16000) in small model mode, oppure di 48k o più senza questa modalità,
su un computer potente. Se Auto ti dà meno (lo indica il contatore in alto a
destra nella chat di Unsloth, ad esempio `1.6k / 13.1k`), clicca
sull'ingranaggio (**Load settings**) accanto al modello nel selettore dei
modelli:

<img src="/img/unsloth-model-load-settings.png" alt="Load settings per un modello nel selettore dei modelli di Unsloth" width="450"/>

Imposta **Context** e clicca su **Load model**. Impostarlo più alto di Auto può
rendere il modello molto più lento se il tuo computer resta a corto di memoria:

<img src="/img/unsloth-16k-context.png" alt="Context impostato su 16000 nelle impostazioni di esecuzione di Unsloth" width="400"/>
