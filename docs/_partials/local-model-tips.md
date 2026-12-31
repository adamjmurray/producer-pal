- **Set the context length** in the model's settings. This is how much the AI
  can keep in mind at once. Higher needs more memory and runs slower:
  - **Small model mode**, for older or less powerful computers: **16k (16000)**.
    Connecting uses about 6k with the focused toolset, or 10k with every tool,
    and each request about 3k to 5k more. Start a new chat every few requests.
    12k is the least that works.
  - **Without small model mode**, for a powerful computer: **48k or more**.
    Connecting alone uses about 31k.
- **Bionic / LM Studio: set Context Overflow to Stop at Limit** if you chat in
  Producer Pal's chat UI. By default, a full context quietly drops the middle of
  the conversation, sometimes your latest request too, and the AI loses track or
  starts over. With Stop at Limit you get an error instead: click 🗜 next to the
  error to compact the conversation and carry on, or raise the context length
  and retry. It's set per model:
  - **Bionic**: Settings &rarr; Library, point at the model, click its gear, and
    look under **Generation**.
  - **LM Studio**: Library, select the model, then the **Inference** tab.
- **Keep it simple:** start from an empty Live Set and short material, like MIDI
  clips of 4 bars or less. Small models are told to delete and start over rather
  than make edits (other than simple additions).
- **When it goes wrong, back up.** Delete the last messages or edit your last
  message and try again, instead of trying to correct the AI.
- **Close apps you don't need** so the model gets more of your computer.
