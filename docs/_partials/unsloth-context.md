Unsloth's **Auto** context fits the model into the memory you have free, which
is right for most setups. Producer Pal needs 16k (16000) in small model mode, or
48k or more without it on a powerful computer. If Auto gives less (the meter at
the top right of Unsloth's chat shows it, like `1.6k / 13.1k`), click the gear
(**Load settings**) next to the model in the model picker:

<img src="/img/unsloth-model-load-settings.png" alt="Load settings for a model in Unsloth's model picker" width="450"/>

Set **Context** and click **Load model**. Setting it higher than Auto can make
the model much slower if your computer runs short of memory:

<img src="/img/unsloth-16k-context.png" alt="Context set to 16000 in Unsloth's run settings" width="400"/>
