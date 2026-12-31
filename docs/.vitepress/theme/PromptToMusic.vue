<script setup>
import { useData } from "vitepress";
import { computed } from "vue";

// The loop is timed to these. Translations are in localization/<lang>/strings.ts.
const ENGLISH = {
  label:
    "Animation: typed prompts add an EQ to every track, copy a clip across an arrangement, add a synth with filter automation, then write clips of notes in Ableton Live",
  mixPrompt: ["EQ every track, high-pass all but drums and bass"],
  copyPrompt: [
    "copy the synth clip everywhere except the build-up",
    "and breakdown, add a slow LFO filter",
  ],
  serumPrompt: ["add a new track with Serum and automate the filter"],
  writePrompts: [
    ["make a four on the floor beat"],
    ["add a bassline in A minor"],
    ["now some mellow chords"],
    ["let me hear it"],
  ],
};

// `lang` keys the drawing, so a language switch restarts the whole loop.
// Characters added to a running one would be out of step with the rest.
const { page, lang } = useData();
// Set in transformPageData, only on translated homepages.
const text = computed(() => page.value.heroAnimation ?? ENGLISH);

// Layout of the arrangement. A full-width clip is two bars of 16th-note steps.
const TOP = 92;
const GRID_X = 10;
const STEP = 15.65;
const CLIP_W = 32 * STEP;
const HEAD_X = GRID_X + CLIP_W + 6;
const CHAR_W = 10.2;
// Japanese characters are as wide as the 17px font size.
const WIDE_CHAR_W = 17;
const WIDE_CHAR = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uff60]/;
const TYPE_DELAY = 0.022;
const GAP = 8;
const SECTIONS = ["Intro", "Verse", "Build-up", "Drop", "Breakdown", "Outro"];
const SECTION_W = CLIP_W / SECTIONS.length;

const ORANGE = "#f5a623";
const CYAN = "#2bb7c9";
const PURPLE = "#a07cf0";
const GREEN = "#5fbf6b";
const BLUE = "#4a8fe0";

/**
 * Lists every nth 16th-note step of a two-bar clip.
 * @param n - Steps between hits
 * @param from - First step
 * @returns The steps
 */
function every(n, from = 0) {
  return Array.from(
    { length: Math.ceil((32 - from) / n) },
    (_, i) => from + i * n,
  );
}

/**
 * Builds a drum clip's notes from the steps each drum plays on.
 * @param kick - Kick steps
 * @param snare - Snare steps
 * @param hat - Hi-hat steps
 * @returns The notes, one lane per drum
 */
function drums(kick, snare, hat) {
  return [kick, snare, hat].flatMap((steps, drum) =>
    steps.map((step) => ({ step, len: 1, top: 74 - drum * 24, h: 14 })),
  );
}

/**
 * Builds a bass clip's notes.
 * @param line - One [step, length, pitch] per note
 * @returns The notes
 */
function bass(line) {
  return line.map(([step, len, pitch]) => ({
    step,
    len,
    top: 84 - pitch * 9,
    h: 8,
  }));
}

const drumNotes = drums(every(4), every(8, 4), every(4, 2));

const bassLine = [
  [0, 2, 0],
  [3, 1, 0],
  [4, 2, 3],
  [6, 2, 0],
  [8, 2, 5],
  [11, 1, 5],
  [12, 2, 4],
  [14, 2, 3],
  [16, 2, 0],
  [19, 1, 0],
  [20, 2, 3],
  [22, 2, 7],
  [24, 2, 5],
  [27, 1, 5],
  [28, 2, 4],
  [30, 2, 2],
];
const bassNotes = bass(bassLine);

const chordNotes = [
  [0, [2, 4, 6]],
  [8, [0, 2, 5]],
  [16, [1, 3, 5]],
  [24, [0, 3, 4]],
].flatMap(([step, pitches]) =>
  pitches.map((pitch) => ({ step, len: 8, top: 84 - pitch * 10, h: 8 })),
);

const arpNotes = [0, 3, 5, 7, 5, 3, 0, 3, 5, 7, 5, 3, 7, 5, 3, 0].map(
  (pitch, i) => ({ step: i * 2, len: 2, top: 84 - pitch * 9, h: 8 }),
);

// A stand-in audio waveform: thin bars centered on the clip.
const waveform = Array.from({ length: 62 }, (_, i) => {
  const h = 5 + 44 * Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.23 + 1));

  return { step: i / 2 + 0.25, len: 0.4, top: 58 - h / 2, h };
});

/**
 * Places a prompt's characters in the prompt bar. One longer than the English
 * types faster, to finish before the send button is pressed.
 * @param lines - The prompt, already split into lines
 * @param english - The English prompt's lines
 * @returns One entry per character, with its typing delay
 */
function prompt(lines, english) {
  const last = [...lines.join("")].length - 1;
  const englishLast = english.join("").length - 1;
  const delay = TYPE_DELAY * Math.min(1, englishLast / last);

  return lines
    .flatMap((line, l) => {
      let x = 24;

      return [...line].map((char) => {
        const placed = { char, x, y: 44 - (lines.length - 1) * 11 + l * 22 };

        x += WIDE_CHAR.test(char) ? WIDE_CHAR_W : CHAR_W;

        return placed;
      });
    })
    .map((c, i) => ({ ...c, delay: `${i * delay}s` }));
}

/**
 * Stacks tracks into rows and fits their notes to a clip.
 * @param rowH - Row height; notes are drawn for 100 and scaled to fit
 * @param clipW - Clip width; notes are drawn for a full-width clip
 * @param tracks - Tracks, top to bottom
 * @returns The tracks with a row position and notes relative to the clip
 */
function rows(rowH, clipW, tracks) {
  return tracks.map((track, index) => ({
    ...track,
    light: tint(track.color),
    y: TOP + 48 + index * (rowH + GAP),
    notes: fit(track.notes, rowH, clipW),
  }));
}

/**
 * Lightens a track color for a clip's body, the way Live does.
 * @param hex - The color, as #rrggbb
 * @returns The color mixed with white
 */
function tint(hex) {
  const mix = (i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.45 + 255 * 0.55);

  return `rgb(${mix(1)} ${mix(3)} ${mix(5)})`;
}

/**
 * Fits notes drawn for a full-width, 100-high clip to a clip of another size.
 * @param notes - The notes
 * @param rowH - Clip height
 * @param clipW - Clip width
 * @returns The notes, positioned relative to the clip
 */
function fit(notes, rowH, clipW) {
  const xScale = clipW / CLIP_W;

  return notes.map((note) => ({
    dx: (note.step * STEP + 2) * xScale,
    top: 16 + (note.top - 16) * (rowH / 100),
    w: Math.max((note.len * STEP - 4) * xScale, 2),
    h: note.h * (rowH / 100),
    delay: `${0.25 + note.step * 0.02}s`,
  }));
}

// Scene 1: a mixing chore across every track.
const mixPrompt = computed(() =>
  prompt(text.value.mixPrompt, ENGLISH.mixPrompt),
);
// The clips stop short to leave a column for each track's Channel EQ.
const MIX_STEPS = 24;
const MIX_CLIP_W = MIX_STEPS * STEP;
const EQ_SCALE = 73 / 228;
const EQ_X = GRID_X + CLIP_W - 300 * EQ_SCALE;
const mixTracks = rows(
  73,
  CLIP_W,
  [
    { name: "Drums", color: ORANGE, notes: drumNotes },
    { name: "Bass", color: CYAN, notes: bassNotes },
    { name: "Keys", color: PURPLE, notes: chordNotes, highPass: true },
    { name: "Vocals", color: GREEN, notes: waveform, highPass: true },
  ].map((track) => ({
    ...track,
    notes: track.notes.filter((note) => note.step + note.len <= MIX_STEPS),
  })),
);

// One Channel EQ per track, then a close-up that grows out of the Keys one.
const ZOOM = { x: 120, y: TOP + 62, scale: 1.26 };
const keysEq = { x: EQ_X + 48, y: mixTracks[2].y + 36 };
const channelEqs = [
  ...mixTracks.map((track, t) => ({
    key: track.name,
    transform: `translate(${EQ_X} ${track.y}) scale(${EQ_SCALE})`,
    highPass: track.highPass,
    stagger: `${t * 0.15}s`,
  })),
  {
    key: "zoom",
    zoom: true,
    transform: `translate(${ZOOM.x} ${ZOOM.y}) scale(${ZOOM.scale})`,
    // The Keys EQ's center, in the close-up's own coordinates.
    origin: `${(keysEq.x - ZOOM.x) / ZOOM.scale}px ${(keysEq.y - ZOOM.y) / ZOOM.scale}px`,
    highPass: true,
    stagger: "0s",
  },
];

// Scene 2: an arrangement chore. Each clip is [section, notes], plus its place
// in the copy order when the prompt adds it.
const copyPrompt = computed(() =>
  prompt(text.value.copyPrompt, ENGLISH.copyPrompt),
);
const snareRoll = [16, 18, 20, 22, 24, 25, 26, 27, 28, 29, 30, 31];
const voice = (from, to) =>
  waveform.filter((bar) => bar.step >= from && bar.step <= to);
const copyTracks = [
  {
    name: "Drums",
    color: ORANGE,
    clips: [
      [0, drums([], [], every(4, 2))],
      [1, drumNotes],
      [2, drums(every(4), snareRoll, [])],
      [3, drums(every(4), every(8, 4), every(2))],
      [4, drums([], [12, 28], every(4, 2))],
      [5, drums(every(4), [], every(4, 2))],
    ],
  },
  {
    name: "Bass",
    color: CYAN,
    clips: [
      [1, bassNotes],
      [
        3,
        bass(
          bassLine.map(([step, , pitch], i) => [
            step,
            1,
            (pitch + (i % 2) * 4) % 8,
          ]),
        ),
      ],
      [5, bass(bassLine.filter(([step]) => step < 16))],
    ],
  },
  {
    name: "Synth",
    color: PURPLE,
    filter: true,
    clips: [
      [0, arpNotes],
      [1, arpNotes, 0],
      [3, arpNotes, 1],
      [5, arpNotes, 2],
    ],
  },
  {
    name: "Vocals",
    color: GREEN,
    clips: [
      [1, voice(8, 30)],
      [3, voice(16, 31)],
      [4, voice(2, 22)],
    ],
  },
].map((track, index) => ({
  ...track,
  light: tint(track.color),
  y: TOP + 48 + index * (73 + GAP),
  clips: track.clips.map(([section, notes, copy]) => ({
    section,
    notes: fit(notes, 73, SECTION_W - 4),
    copy: copy != null,
    delay: copy == null ? undefined : `${copy * 0.3}s`,
  })),
}));

// Auto Filter lands on the Synth track's header, then a close-up grows out of
// it to fill the Set.
const FILTER_SMALL = { x: HEAD_X + 3, y: copyTracks[2].y + 18, scale: 0.24 };
const FILTER_ZOOM = { x: 20, y: TOP + 58, scale: 1.17 };
const autoFilters = [
  {
    key: "small",
    transform: `translate(${FILTER_SMALL.x} ${FILTER_SMALL.y}) scale(${FILTER_SMALL.scale})`,
  },
  {
    key: "zoom",
    zoom: true,
    transform: `translate(${FILTER_ZOOM.x} ${FILTER_ZOOM.y}) scale(${FILTER_ZOOM.scale})`,
    // The small device's center, in the close-up's own coordinates.
    origin: `${(FILTER_SMALL.x + 64 - FILTER_ZOOM.x) / FILTER_ZOOM.scale}px ${(FILTER_SMALL.y + 27 - FILTER_ZOOM.y) / FILTER_ZOOM.scale}px`,
  },
];
// `turn` is the pointer's angle in degrees, 0 at twelve o'clock; `lit` marks a
// knob Live draws with a colored value arc.
const filterKnobs = [
  {
    label: "Freq",
    value: "10.0 kHz",
    x: 72,
    y: 66,
    size: 1.5,
    turn: 110,
    lit: true,
  },
  { label: "Res", value: "0.0 %", x: 72, y: 189, turn: -135 },
  { label: "Amount", value: "40 %", x: 146, y: 189, turn: -30, lit: true },
  { label: "Rate", value: "0.20 Hz", x: 209, y: 189, turn: -115, lit: true },
  { label: "Envelope", value: "0.0 %", x: 402, y: 189, turn: 0 },
  { label: "Drive", value: "0.0 %", x: 487, y: 58, turn: -135 },
  { label: "Dry/Wet", value: "100 %", x: 487, y: 189, turn: 135, lit: true },
].map((knob) => ({ size: 1, ...knob }));
const filterBoxes = [
  { text: "12", x: 43, y: 130, w: 27 },
  { text: "24", x: 74, y: 130, w: 27, lit: true },
  { text: "Sine", x: 292, y: 159, w: 56 },
  { text: "0.0 %", x: 292, y: 180, w: 56 },
  { text: "Rate", x: 292, y: 201, w: 56 },
  { text: "SVF", x: 458, y: 90, w: 58 },
  { text: "Clip", x: 458, y: 111, w: 44 },
  { text: "Phase", x: 152, y: 131, w: 40, lit: true },
];

// Scene 3: a new track with a plug-in on it, and automation for its filter.
const serumPrompt = computed(() =>
  prompt(text.value.serumPrompt, ENGLISH.serumPrompt),
);
const serumTracks = rows(73, CLIP_W, [
  { name: "Drums", color: ORANGE, notes: drumNotes },
  { name: "Bass", color: CYAN, notes: bassNotes },
  { name: "Keys", color: PURPLE, notes: chordNotes },
  { name: "Serum", color: BLUE, notes: arpNotes, added: true },
]);
// The filter sweep, as [x, y] breakpoints over the new clip.
const sweep = [
  [0, 60],
  [110, 60],
  [235, 24],
  [320, 24],
  [410, 54],
  [CLIP_W, 30],
];
const sweepPath = `M${sweep.map((point) => point.join(",")).join(" L")}`;
const SERUM = { x: 30, y: TOP + 14, scale: 1 };
const serumOrigin = `${HEAD_X + 40 - SERUM.x}px ${serumTracks[3].y + 36 - SERUM.y}px`;
const serumTabs = ["OSC", "MIX", "FX", "MATRIX", "GLOBAL"];
const serumKnobs = [
  "PAN",
  "WT POS",
  "UNISON",
  "DETUNE",
  "LEVEL",
  "PAN",
  "WT POS",
  "UNISON",
  "DETUNE",
  "LEVEL",
  "CUTOFF",
  "RES",
  "DRIVE",
].map((label, i) => ({ label, x: 30 + i * 45, turn: ((i * 67) % 240) - 120 }));
const serumMods = [
  "ENV 1",
  "ENV 2",
  "ENV 3",
  "LFO 1",
  "LFO 2",
  "LFO 3",
  "VELO",
  "NOTE",
];
const serumBlackKeys = Array.from({ length: 35 }, (_, i) => i)
  .filter((i) => ![2, 6].includes(i % 7))
  .map((i) => 162 + i * 11.4);

// Scene 4: writing clips into an empty Set.
const writePrompts = computed(() =>
  text.value.writePrompts.map((lines, p) =>
    prompt(lines, ENGLISH.writePrompts[p]),
  ),
);
const writeTracks = rows(100, CLIP_W, [
  { name: "Drums", color: ORANGE, notes: drumNotes },
  { name: "Bass", color: CYAN, notes: bassNotes },
  { name: "Chords", color: PURPLE, notes: chordNotes },
]);

const beats = Array.from({ length: 9 }, (_, i) => GRID_X + i * 4 * STEP);
</script>

<template>
  <svg
    :key="lang"
    class="prompt-to-music"
    viewBox="0 0 660 472"
    role="img"
    :aria-label="text.label"
  >
    <rect class="panel bubble" x="1" y="1" width="658" height="78" rx="14" />
    <g class="send-button">
      <circle class="send" cx="622" cy="40" r="17" />
      <path class="send-arrow" d="M622,49 V32 M615,38 L622,31 L629,38" />
    </g>
    <rect class="panel" x="1" :y="TOP + 1" width="658" height="378" rx="14" />
    <g class="bars">
      <text class="small" :x="GRID_X + 4" :y="TOP + 32">1</text>
      <text class="small" :x="GRID_X + 16 * STEP + 4" :y="TOP + 32">2</text>
      <line
        v-for="(x, i) in beats"
        :key="x"
        :class="['beat', { bar: i % 4 === 0 }]"
        :x1="x"
        :x2="x"
        :y1="TOP + 40"
        :y2="TOP + 366"
      />
    </g>

    <g class="scene-1">
      <text class="prompt">
        <tspan
          v-for="(c, i) in mixPrompt"
          :key="i"
          class="type-mix"
          :x="c.x"
          :y="c.y"
          :style="{ animationDelay: c.delay }"
          >{{ c.char }}</tspan
        >
      </text>
      <g
        v-for="(track, t) in mixTracks"
        :key="track.name"
        :transform="`translate(0 ${track.y})`"
      >
        <rect class="lane" :x="GRID_X" :width="CLIP_W" height="73" />
        <g :transform="`translate(${HEAD_X} 0)`">
          <rect width="80" height="73" :fill="track.color" />
          <circle class="fold" cx="11" cy="12" r="5.5" />
          <path class="fold-arrow" d="M8,10.5 h6 l-3,4 z" />
          <text class="track-name" x="21" y="16">{{ track.name }}</text>
          <rect class="mixer" x="82" width="51" height="73" />
          <rect
            class="box number"
            x="86"
            y="5"
            width="20"
            height="13"
            rx="1.5"
          />
          <text class="box-text number" x="96" y="15">{{ t + 1 }}</text>
          <rect class="box" x="109" y="5" width="10" height="13" rx="1.5" />
          <text class="box-text" x="114" y="15">S</text>
          <rect class="box" x="121" y="5" width="10" height="13" rx="1.5" />
          <circle class="arm" cx="126" cy="11.5" r="2.5" />
        </g>
        <g :transform="`translate(${GRID_X} 0)`">
          <rect :width="MIX_CLIP_W" height="73" rx="2" :fill="track.light" />
          <rect :width="MIX_CLIP_W" height="13" rx="2" :fill="track.color" />
          <text class="clip-name" x="4" y="10">{{ track.name }}</text>
          <rect
            v-for="(note, i) in track.notes"
            :key="i"
            class="ink"
            :x="note.dx"
            :y="note.top"
            :width="note.w"
            :height="note.h"
            rx="1"
          />
        </g>
      </g>
      <!-- The pop and zoom animations set `transform`, so placement and scale
           sit on a group of their own. -->
      <g v-for="eq in channelEqs" :key="eq.key" :transform="eq.transform">
        <g
          :class="eq.zoom ? 'zoom' : 'device'"
          :style="{ '--stagger': eq.stagger, transformOrigin: eq.origin }"
        >
          <rect
            v-if="eq.zoom"
            class="live-shadow"
            x="-6"
            y="-4"
            width="312"
            height="240"
            rx="10"
          />
          <rect class="live-body" width="300" height="228" rx="6" />
          <path
            class="live-title"
            d="M0,22 V6 a6,6 0 0 1 6,-6 H294 a6,6 0 0 1 6,6 V22 Z"
          />
          <circle class="live-on" cx="13" cy="11" r="6.5" />
          <text class="live-name" x="28" y="16">Channel EQ</text>
          <rect
            class="live-display"
            x="6"
            y="28"
            width="288"
            height="118"
            rx="3"
          />
          <g class="live-grid">
            <line
              v-for="y in [38, 74, 110]"
              :key="y"
              x1="6"
              x2="294"
              :y1="y"
              :y2="y"
            />
            <line
              v-for="x in [72, 163, 254]"
              :key="x"
              :x1="x"
              :x2="x"
              y1="28"
              y2="120"
            />
            <line x1="6" x2="294" y1="120" y2="120" />
          </g>
          <g class="live-label screen">
            <text x="12" y="42">12</text>
            <text x="12" y="78">0</text>
            <text x="9" y="114">-12</text>
            <text x="72" y="116" text-anchor="middle">100</text>
            <text x="163" y="116" text-anchor="middle">1k</text>
            <text x="254" y="116" text-anchor="middle">10k</text>
          </g>
          <g class="curve big">
            <path :class="{ flat: eq.highPass }" d="M6,74 L294,74" />
            <path
              v-if="eq.highPass"
              class="cut"
              pathLength="1"
              d="M6,110 C40,92 70,74 120,74 L294,74"
            />
          </g>
          <rect
            :class="eq.highPass ? 'live-on' : 'live-off'"
            x="12"
            y="126"
            width="24"
            height="14"
            rx="2"
          />
          <path class="live-icon" d="M15,137 C19,131 25,129 33,129" />
          <text class="live-value" x="80" y="138">1.50 kHz</text>
          <line class="live-divider" x1="206" x2="206" y1="152" y2="214" />
          <g
            v-for="(knob, k) in ['Low', 'Mid', 'High', 'Output']"
            :key="knob"
            :transform="`translate(${k < 3 ? 48 + k * 57 : 250} 0)`"
          >
            <text class="live-label" y="164" text-anchor="middle">
              {{ knob }}
            </text>
            <path class="live-knob" d="M-9,199 A13,13 0 1 1 9,199" />
            <line class="live-pointer" y1="176" y2="189" />
            <text class="live-label" y="218" text-anchor="middle">0.0 dB</text>
          </g>
        </g>
      </g>
    </g>

    <g class="scene-2">
      <text class="prompt">
        <tspan
          v-for="(c, i) in copyPrompt"
          :key="i"
          class="type-copy"
          :x="c.x"
          :y="c.y"
          :style="{ animationDelay: c.delay }"
          >{{ c.char }}</tspan
        >
      </text>
      <g v-for="(name, s) in SECTIONS" :key="name">
        <text
          class="small section"
          :x="GRID_X + s * SECTION_W + 4"
          :y="TOP + 32"
        >
          {{ name }}
        </text>
        <line
          class="beat bar"
          :x1="GRID_X + s * SECTION_W"
          :x2="GRID_X + s * SECTION_W"
          :y1="TOP + 20"
          :y2="TOP + 366"
        />
      </g>
      <g
        v-for="(track, t) in copyTracks"
        :key="track.name"
        :transform="`translate(0 ${track.y})`"
      >
        <rect class="lane" :x="GRID_X" :width="CLIP_W" height="73" />
        <g :transform="`translate(${HEAD_X} 0)`">
          <rect width="80" height="73" :fill="track.color" />
          <circle class="fold" cx="11" cy="12" r="5.5" />
          <path class="fold-arrow" d="M8,10.5 h6 l-3,4 z" />
          <text class="track-name" x="21" y="16">{{ track.name }}</text>
          <rect class="mixer" x="82" width="51" height="73" />
          <rect
            class="box number"
            x="86"
            y="5"
            width="20"
            height="13"
            rx="1.5"
          />
          <text class="box-text number" x="96" y="15">{{ t + 1 }}</text>
          <rect class="box" x="109" y="5" width="10" height="13" rx="1.5" />
          <text class="box-text" x="114" y="15">S</text>
          <rect class="box" x="121" y="5" width="10" height="13" rx="1.5" />
          <circle class="arm" cx="126" cy="11.5" r="2.5" />
        </g>
        <g
          v-for="clip in track.clips"
          :key="clip.section"
          :transform="`translate(${GRID_X + clip.section * SECTION_W + 2} 0)`"
        >
          <!-- The pop animation sets `transform`, so it needs its own group. -->
          <g
            :class="{ copy: clip.copy, source: track.filter && !clip.copy }"
            :style="{ animationDelay: clip.delay }"
          >
            <rect
              class="clip-body"
              :width="SECTION_W - 4"
              height="73"
              rx="2"
              :fill="track.light"
            />
            <rect
              :width="SECTION_W - 4"
              height="13"
              rx="2"
              :fill="track.color"
            />
            <text class="clip-name" x="4" y="10">{{ track.name }}</text>
            <rect
              v-for="(note, i) in clip.notes"
              :key="i"
              class="ink"
              :x="note.dx"
              :y="note.top"
              :width="note.w"
              :height="note.h"
              rx="1"
            />
          </g>
        </g>
      </g>
      <!-- The pop and zoom animations set `transform`, so placement and scale
           sit on a group of their own. -->
      <g
        v-for="filter in autoFilters"
        :key="filter.key"
        :transform="filter.transform"
      >
        <g
          :class="filter.zoom ? 'zoom-filter' : 'device filter'"
          :style="{ transformOrigin: filter.origin }"
        >
          <rect
            v-if="filter.zoom"
            class="live-shadow"
            x="-8"
            y="-6"
            width="546"
            height="240"
            rx="10"
          />
          <rect class="live-body" width="530" height="225" rx="6" />
          <path
            class="live-title"
            d="M0,22 V6 a6,6 0 0 1 6,-6 H524 a6,6 0 0 1 6,6 V22 Z"
          />
          <circle class="live-on" cx="13" cy="11" r="6.5" />
          <text class="live-name" x="28" y="16">Auto Filter</text>
          <rect
            class="live-inset"
            x="8"
            y="26"
            width="26"
            height="192"
            rx="3"
          />
          <rect
            class="live-inset"
            x="38"
            y="26"
            width="68"
            height="192"
            rx="3"
          />
          <rect
            class="live-inset"
            x="108"
            y="153"
            width="244"
            height="65"
            rx="3"
          />
          <rect
            class="live-inset"
            x="355"
            y="153"
            width="93"
            height="65"
            rx="3"
          />
          <rect
            class="live-inset"
            x="452"
            y="26"
            width="70"
            height="192"
            rx="3"
          />
          <rect
            class="live-display"
            x="108"
            y="26"
            width="340"
            height="124"
            rx="3"
          />
          <g class="live-grid">
            <line
              v-for="x in [188, 300, 413]"
              :key="x"
              :x1="x"
              :x2="x"
              y1="26"
              y2="125"
            />
            <line x1="108" x2="448" y1="125" y2="125" />
          </g>
          <clipPath id="ptm-filter-display">
            <rect x="108" y="26" width="340" height="99" />
          </clipPath>
          <g clip-path="url(#ptm-filter-display)">
            <!-- The slow LFO: the cutoff drifts down and back. -->
            <g class="lfo">
              <g class="curve big">
                <path d="M-80,74 L330,74 C380,74 410,85 428,125 L440,150" />
              </g>
              <circle class="live-ring" cx="408" cy="112" r="6" />
            </g>
          </g>
          <text class="live-label screen strong" x="115" y="142">LFO</text>
          <text class="live-value" x="226" y="142">4.0°</text>
          <text class="live-label screen dim" x="290" y="142">0.0°</text>
          <text class="live-value" x="357" y="142">None</text>
          <text class="live-label screen dim" x="405" y="142">8</text>
          <text
            class="live-label side"
            transform="translate(25 200) rotate(-90)"
          >
            Sidechain
          </text>
          <rect
            class="live-box"
            x="43"
            y="111"
            width="58"
            height="13"
            rx="1.5"
          />
          <path class="live-icon light" d="M48,115 H62 C66,115 67,117 68,121" />
          <text class="live-label" x="246" y="170">Wave</text>
          <text class="live-label" x="246" y="191">Morph</text>
          <text class="live-label" x="246" y="212">Mode</text>
          <g v-for="box in filterBoxes" :key="`${box.x} ${box.y}`">
            <rect
              :class="box.lit ? 'live-on' : 'live-box'"
              :x="box.x"
              :y="box.y"
              :width="box.w"
              height="14"
              rx="1.5"
            />
            <text
              :class="['live-label', { dark: box.lit }]"
              :x="box.x + box.w / 2"
              :y="box.y + 11"
              text-anchor="middle"
            >
              {{ box.text }}
            </text>
          </g>
          <rect
            class="live-gain"
            x="458"
            y="131"
            width="58"
            height="14"
            rx="1.5"
          />
          <text class="live-label" x="487" y="142" text-anchor="middle">
            0.0 dB
          </text>
          <g
            v-for="knob in filterKnobs"
            :key="knob.label"
            :transform="`translate(${knob.x} ${knob.y})`"
          >
            <text
              class="live-label"
              :y="-13 * knob.size - 7"
              text-anchor="middle"
            >
              {{ knob.label }}
            </text>
            <g :transform="`scale(${knob.size})`">
              <path
                :class="['live-knob', { lit: knob.lit }]"
                d="M-9,9.4 A13,13 0 1 1 9,9.4"
              />
              <line
                class="live-pointer"
                y2="-12"
                :transform="`rotate(${knob.turn})`"
              />
            </g>
            <text
              class="live-label"
              :y="13 * knob.size + 12"
              text-anchor="middle"
            >
              {{ knob.value }}
            </text>
          </g>
        </g>
      </g>
    </g>

    <g class="scene-serum">
      <text class="prompt">
        <tspan
          v-for="(c, i) in serumPrompt"
          :key="i"
          class="type-serum"
          :x="c.x"
          :y="c.y"
          :style="{ animationDelay: c.delay }"
          >{{ c.char }}</tspan
        >
      </text>
      <g
        v-for="(track, t) in serumTracks"
        :key="track.name"
        :transform="`translate(0 ${track.y})`"
      >
        <rect class="lane" :x="GRID_X" :width="CLIP_W" height="73" />
        <g :class="{ 'new-track': track.added }">
          <g :transform="`translate(${HEAD_X} 0)`">
            <rect width="80" height="73" :fill="track.color" />
            <circle class="fold" cx="11" cy="12" r="5.5" />
            <path class="fold-arrow" d="M8,10.5 h6 l-3,4 z" />
            <text class="track-name" x="21" y="16">{{ track.name }}</text>
            <rect class="mixer" x="82" width="51" height="73" />
            <rect
              class="box number"
              x="86"
              y="5"
              width="20"
              height="13"
              rx="1.5"
            />
            <text class="box-text number" x="96" y="15">{{ t + 1 }}</text>
            <rect class="box" x="109" y="5" width="10" height="13" rx="1.5" />
            <text class="box-text" x="114" y="15">S</text>
            <rect class="box" x="121" y="5" width="10" height="13" rx="1.5" />
            <circle class="arm" cx="126" cy="11.5" r="2.5" />
          </g>
          <g
            :class="{ 'new-clip': track.added }"
            :transform="`translate(${GRID_X} 0)`"
          >
            <rect :width="CLIP_W" height="73" rx="2" :fill="track.light" />
            <rect :width="CLIP_W" height="13" rx="2" :fill="track.color" />
            <text class="clip-name" x="4" y="10">{{ track.name }}</text>
            <rect
              v-for="(note, i) in track.notes"
              :key="i"
              class="ink"
              :x="note.dx"
              :y="note.top"
              :width="note.w"
              :height="note.h"
              rx="1"
            />
          </g>
          <g v-if="track.added" :transform="`translate(${GRID_X} 0)`">
            <path class="auto-line" pathLength="1" :d="sweepPath" />
            <circle
              v-for="([x, y], i) in sweep"
              :key="i"
              class="auto-point"
              :cx="x"
              :cy="y"
              r="3.5"
              :style="{ animationDelay: `${(x / CLIP_W) * 1.4}s` }"
            />
          </g>
        </g>
      </g>
      <g :transform="`translate(${SERUM.x} ${SERUM.y}) scale(${SERUM.scale})`">
        <g class="zoom-serum" :style="{ transformOrigin: serumOrigin }">
          <rect
            class="live-shadow"
            x="-8"
            y="-6"
            width="616"
            height="366"
            rx="12"
          />
          <rect class="serum-frame" width="600" height="350" rx="8" />
          <rect class="serum-dark" x="1" y="14" width="598" height="46" />
          <text class="serum-text logo" x="14" y="44">SERUM 2</text>
          <g v-for="(tab, i) in serumTabs" :key="tab">
            <rect
              v-if="i === 0"
              class="serum-strip"
              x="112"
              y="16"
              width="36"
              height="42"
            />
            <circle v-if="i === 0" class="serum-led" cx="130" cy="26" r="2" />
            <text
              class="serum-text"
              :x="130 + i * 46"
              y="50"
              text-anchor="middle"
            >
              {{ tab }}
            </text>
          </g>
          <rect
            class="serum-frame"
            x="350"
            y="22"
            width="180"
            height="14"
            rx="2"
          />
          <text class="serum-text blue" x="358" y="32">- Init -</text>
          <circle class="serum-knob" cx="566" cy="37" r="11" />
          <line class="serum-knob-mark" x1="566" y1="37" x2="566" y2="28" />
          <g
            v-for="(osc, i) in ['OSC A', 'OSC B', 'FILTER 1']"
            :key="osc"
            :transform="`translate(${8 + i * 196} 64)`"
          >
            <rect class="serum-strip" width="192" height="13" />
            <text class="serum-text" x="8" y="10">{{ osc }}</text>
            <rect class="serum-screen" y="14" width="192" height="72" />
            <path
              v-if="i < 2"
              :class="['serum-wave', { off: i === 1 }]"
              d="M2,84 L2,68 L100,22 L100,80 L190,56 L190,84 Z"
            />
            <path
              v-else
              class="serum-mod"
              d="M2,84 L2,40 H118 C146,40 160,52 176,84 Z"
            />
          </g>
          <rect class="serum-controls" x="1" y="152" width="598" height="70" />
          <g
            v-for="knob in serumKnobs"
            :key="knob.x"
            :transform="`translate(${knob.x} 180)`"
          >
            <circle class="serum-knob" r="10" />
            <line
              class="serum-knob-mark"
              y2="-8"
              :transform="`rotate(${knob.turn})`"
            />
            <text class="serum-text ink" y="24" text-anchor="middle">
              {{ knob.label }}
            </text>
          </g>
          <rect class="serum-dark" x="1" y="224" width="598" height="98" />
          <g v-for="(mod, i) in serumMods" :key="mod">
            <rect
              class="serum-strip"
              :x="8 + i * 74"
              y="226"
              width="72"
              height="13"
            />
            <text class="serum-text" :x="14 + i * 74" y="236">{{ mod }}</text>
          </g>
          <path class="serum-mod" d="M10,318 V250 H70 V318 Z" />
          <path class="serum-mod" d="M300,318 L446,248 L592,318 Z" />
          <rect class="serum-keys" x="150" y="326" width="410" height="20" />
          <rect
            v-for="x in serumBlackKeys"
            :key="x"
            class="serum-knob"
            :x="x"
            y="326"
            width="5"
            height="12"
          />
        </g>
      </g>
    </g>

    <g class="scene-3">
      <text v-for="(chars, p) in writePrompts" :key="p" class="prompt">
        <tspan
          v-for="(c, i) in chars"
          :key="i"
          :class="`type-${p + 1}`"
          :x="c.x"
          :y="c.y"
          :style="{ animationDelay: c.delay }"
          >{{ c.char }}</tspan
        >
      </text>
      <g
        v-for="(track, t) in writeTracks"
        :key="track.name"
        :transform="`translate(0 ${track.y})`"
      >
        <rect class="lane" :x="GRID_X" :width="CLIP_W" height="100" />
        <g :transform="`translate(${HEAD_X} 0)`">
          <rect width="80" height="100" :fill="track.color" />
          <circle class="fold" cx="11" cy="12" r="5.5" />
          <path class="fold-arrow" d="M8,10.5 h6 l-3,4 z" />
          <text class="track-name" x="21" y="16">{{ track.name }}</text>
          <rect class="mixer" x="82" width="51" height="100" />
          <rect
            class="box number"
            x="86"
            y="5"
            width="20"
            height="13"
            rx="1.5"
          />
          <text class="box-text number" x="96" y="15">{{ t + 1 }}</text>
          <rect class="box" x="109" y="5" width="10" height="13" rx="1.5" />
          <text class="box-text" x="114" y="15">S</text>
          <rect class="box" x="121" y="5" width="10" height="13" rx="1.5" />
          <circle class="arm" cx="126" cy="11.5" r="2.5" />
        </g>
        <g :transform="`translate(${GRID_X} 0)`">
          <g :class="`clip-${t + 1}`">
            <rect :width="CLIP_W" height="100" rx="2" :fill="track.light" />
            <rect :width="CLIP_W" height="13" rx="2" :fill="track.color" />
            <text class="clip-name" x="4" y="10">{{ track.name }}</text>
          </g>
          <rect
            v-for="(note, i) in track.notes"
            :key="i"
            :class="`ink note note-${t + 1}`"
            :x="note.dx"
            :y="note.top"
            :width="note.w"
            :height="note.h"
            rx="1"
            :style="{ animationDelay: note.delay }"
          />
        </g>
      </g>
      <line
        class="playhead"
        :x1="GRID_X"
        :x2="GRID_X"
        :y1="TOP + 40"
        :y2="TOP + 366"
      />
    </g>
  </svg>
</template>

<style scoped>
.prompt-to-music {
  display: block;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;

  /* Live's light theme; the site's dark mode swaps in Live's dark one below. */
  --live-bg: #a5a5a5;
  --live-edge: #7d7d7d;
  --live-line: #7d7d7d;
  --live-lane: rgb(255 255 255 / 0.1);
  --live-ruler: #222;
  --live-mixer: #9c9c9c;
  --live-button: #c8c8c8;
  --live-button-text: #1a1a1a;
  --live-number: #e8e8e8;
  --live-body: #c3c3c3;
  --live-title: #b9cfd6;
  --live-inset: #b0b0b0;
  --live-text: #1a1a1a;
  --live-faint: #555;
  --live-control: #e0e0e0;
  --live-pointer: #1e1e1e;
  --live-rule: #8a8a8a;
  --live-gain: #5ed3ec;
  --live-playhead: #1a1a1a;
  --live-select: #1a1a1a;
}

.dark .prompt-to-music {
  --live-bg: #262626;
  --live-edge: #111;
  --live-line: #111;
  --live-lane: rgb(255 255 255 / 0.05);
  --live-ruler: #a8a8a8;
  --live-mixer: #303030;
  --live-button: #444;
  --live-button-text: #c8c8c8;
  --live-number: #777;
  --live-body: #3c3c3c;
  --live-title: #a8c2cf;
  --live-inset: #333;
  --live-text: #c8c8c8;
  --live-faint: #888;
  --live-control: #1e1e1e;
  --live-pointer: #c8c8c8;
  --live-rule: #555;
  --live-gain: #3d7f8c;
  --live-playhead: #e8e8e8;
  --live-select: #fff;
}

.panel.bubble {
  fill: var(--vp-c-brand-soft);
  stroke: var(--vp-c-brand-1);
  stroke-width: 1.5;
}

.send {
  fill: var(--vp-c-brand-1);
}

.send-arrow {
  fill: none;
  stroke: var(--vp-c-bg);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.prompt {
  font-family: var(--vp-font-family-mono);
  font-size: 17px;
  fill: var(--vp-c-text-1);
}

/* The Set is drawn in Live's own colors, light or dark to match the site. */
.panel {
  fill: var(--live-bg);
  stroke: var(--live-edge);
}

.small,
.track-name,
.clip-name,
.box-text,
.device text {
  font-family: var(--vp-font-family-base);
  font-size: 12px;
  fill: var(--live-ruler);
}

.section,
.device text {
  font-size: 11px;
}

.track-name,
.device text {
  font-weight: 600;
  fill: #111;
}

.clip-name {
  font-size: 9px;
  fill: #111;
}

.lane {
  fill: var(--live-lane);
}

.beat {
  stroke: var(--live-line);
  stroke-opacity: 0.45;
}

.beat.bar {
  stroke-opacity: 1;
}

.ink {
  fill: #1b1b1b;
}

.fold {
  fill: none;
  stroke: #111;
}

.fold-arrow {
  fill: #111;
}

.mixer {
  fill: var(--live-mixer);
}

.box {
  fill: var(--live-button);
}

.box.number {
  fill: var(--live-number);
}

.box-text {
  font-size: 9px;
  text-anchor: middle;
  fill: var(--live-button-text);
}

.box-text.number {
  fill: #111;
}

.arm {
  fill: var(--live-button-text);
}

/* Live's devices. Their displays stay dark in both themes, as in Live. */
.live-shadow {
  fill: #000;
  fill-opacity: 0.35;
}

.live-body {
  fill: var(--live-body);
}

.live-title {
  fill: var(--live-title);
}

.live-on {
  fill: #ffb158;
}

.live-off {
  fill: #2a2a2a;
}

.live-off + .live-icon {
  stroke: #c8c8c8;
}

/* The small per-track copies need a heavier line to read. */
.device .curve.big path {
  stroke-width: 6;
}

.live-inset {
  fill: var(--live-inset);
}

.live-box {
  fill: var(--live-control);
}

.live-gain {
  fill: var(--live-gain);
}

.live-ring {
  fill: none;
  stroke: #ffb158;
  stroke-width: 2;
}

.live-label.strong {
  font-weight: 700;
}

.live-label.screen {
  fill: #c8c8c8;
}

.live-label.dim {
  fill: #888;
}

.live-label.side {
  fill: var(--live-faint);
}

.live-label.dark {
  fill: #1e1e1e;
}

.live-icon.light {
  stroke: var(--live-text);
}

.live-knob.lit {
  stroke: #5ec8dc;
}

.live-display {
  fill: #1e1e1e;
}

.live-name {
  font-family: var(--vp-font-family-base);
  font-size: 13px;
  font-weight: 700;
  fill: #1e1e1e;
}

.live-grid line {
  stroke: #555;
}

.live-divider {
  stroke: var(--live-rule);
}

.live-label {
  font-family: var(--vp-font-family-base);
  font-size: 11px;
  fill: var(--live-text);
}

.live-value {
  font-family: var(--vp-font-family-base);
  font-size: 11px;
  font-weight: 600;
  fill: #ffb158;
}

.live-icon,
.live-knob,
.live-pointer {
  fill: none;
  stroke: #1e1e1e;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.live-knob {
  stroke-width: 3;
}

.live-pointer {
  stroke: var(--live-pointer);
  stroke-width: 3;
}

.curve path {
  fill: none;
  stroke: #5ec8dc;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.curve.big path {
  stroke-width: 2.5;
}

/* Without animation the high-pass is already in: no flat line, cut drawn. */
.flat {
  opacity: 0;
}

.cut {
  stroke-dasharray: 1;
}

/* The automation Live draws over a clip. */
.auto-line {
  fill: none;
  stroke: #ff4a4a;
  stroke-width: 2;
  stroke-dasharray: 1;
}

.auto-point {
  fill: #ff4a4a;
}

/* A plug-in window keeps its own colors in both themes. */
.serum-frame {
  fill: #1b2129;
  stroke: #000;
}

.serum-dark {
  fill: #12161b;
}

.serum-strip {
  fill: #3a424d;
}

.serum-screen {
  fill: #1c272d;
}

.serum-controls {
  fill: #a9b4c0;
}

.serum-keys {
  fill: #dfe6ee;
}

.serum-text {
  font-family: var(--vp-font-family-base);
  font-size: 8px;
  font-weight: 700;
  fill: #cfd6dd;
}

.serum-text.logo {
  font-size: 17px;
  letter-spacing: 1px;
}

.serum-text.ink {
  font-size: 6.5px;
  fill: #1b2129;
}

.serum-text.blue {
  fill: #6fb6e8;
}

.serum-wave {
  fill: #9be24a;
  fill-opacity: 0.22;
  stroke: #9be24a;
  stroke-width: 1.5;
}

.serum-wave.off {
  opacity: 0.25;
}

.serum-mod {
  fill: #4aa3e8;
  fill-opacity: 0.28;
  stroke: #4aa3e8;
  stroke-width: 1.5;
}

.serum-knob {
  fill: #15181c;
}

.serum-knob-mark {
  stroke: #fff;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.serum-led {
  fill: #9be24a;
}

/* The clip the prompt calls "that synth clip". */
.source .clip-body {
  stroke: var(--live-select);
  stroke-width: 2;
}

.note,
.device,
.copy,
.send-button {
  transform-box: fill-box;
  transform-origin: center;
}

.playhead {
  stroke: var(--live-playhead);
  stroke-width: 2;
}

/* Without animation, show the Set after the first prompt. */
.scene-2,
.scene-3,
.scene-serum,
.playhead {
  opacity: 0;
}

/* One 48s loop, a quarter per scene. Each keyframe set switches on at its own
   point in the loop; `backwards` keeps an element hidden through its stagger
   delay. */
@media (prefers-reduced-motion: no-preference) {
  [class*="scene-"],
  [class*="type-"],
  [class*="clip-"],
  .bars,
  .device,
  .zoom,
  .zoom-filter,
  .flat,
  .cut,
  .copy,
  .new-track,
  .new-clip,
  .zoom-serum,
  .auto-line,
  .auto-point,
  .note,
  .playhead {
    animation-duration: 48s;
    animation-iteration-count: infinite;
    animation-fill-mode: backwards;
    animation-timing-function: ease-out;
  }

  .device,
  .flat,
  .cut {
    animation-delay: var(--stagger, 0s);
  }

  .bars {
    animation-name: bars;
  }
  .scene-1 {
    animation-name: scene-1;
  }
  .scene-2 {
    animation-name: scene-2;
  }
  .scene-3 {
    animation-name: scene-3;
  }
  .type-mix {
    animation-name: type-mix;
  }
  .scene-1 .device {
    animation-name: eq;
  }
  .zoom {
    animation-name: zoom;
  }
  .zoom-filter {
    animation-name: zoom-filter;
  }
  .scene-serum {
    animation-name: scene-serum;
  }
  .type-serum {
    animation-name: type-serum;
  }
  .new-track {
    animation-name: new-track;
  }
  .new-clip {
    animation-name: new-clip;
  }
  .zoom-serum {
    animation-name: zoom-serum;
  }
  .auto-line {
    animation-name: auto-line;
  }
  .auto-point {
    animation-name: auto-point;
  }
  .send-button {
    animation: send 48s infinite;
  }
  /* The LFO keeps its own slow time, apart from the loop. */
  .lfo {
    animation: lfo 3s ease-in-out infinite alternate;
  }
  .flat {
    animation-name: flat;
  }
  .cut {
    animation-name: cut;
  }
  .type-copy {
    animation-name: type-copy;
  }
  .copy {
    animation-name: copy;
  }
  .filter {
    animation-name: filter;
  }
  .type-1 {
    animation-name: type-1;
  }
  .type-2 {
    animation-name: type-2;
  }
  .type-3 {
    animation-name: type-3;
  }
  .type-4 {
    animation-name: type-4;
  }
  .clip-1 {
    animation-name: clip-1;
  }
  .clip-2 {
    animation-name: clip-2;
  }
  .clip-3 {
    animation-name: clip-3;
  }
  .note-1 {
    animation-name: note-1;
  }
  .note-2 {
    animation-name: note-2;
  }
  .note-3 {
    animation-name: note-3;
  }

  .playhead {
    animation-name: playhead;
    animation-timing-function: linear;
  }
}

/* The send button is pressed as each prompt finishes typing. */
@keyframes send {
  0% {
    transform: scale(1);
  }
  5.5% {
    transform: scale(1);
  }
  5.85% {
    transform: scale(0.8);
  }
  6.4% {
    transform: scale(1.1);
  }
  6.8% {
    transform: scale(1);
  }
  31.4% {
    transform: scale(1);
  }
  31.75% {
    transform: scale(0.8);
  }
  32.3% {
    transform: scale(1.1);
  }
  32.7% {
    transform: scale(1);
  }
  54.6% {
    transform: scale(1);
  }
  54.95% {
    transform: scale(0.8);
  }
  55.5% {
    transform: scale(1.1);
  }
  55.9% {
    transform: scale(1);
  }
  77.6% {
    transform: scale(1);
  }
  77.95% {
    transform: scale(0.8);
  }
  78.5% {
    transform: scale(1.1);
  }
  78.9% {
    transform: scale(1);
  }
  82.4% {
    transform: scale(1);
  }
  82.75% {
    transform: scale(0.8);
  }
  83.3% {
    transform: scale(1.1);
  }
  83.7% {
    transform: scale(1);
  }
  87.2% {
    transform: scale(1);
  }
  87.55% {
    transform: scale(0.8);
  }
  88.1% {
    transform: scale(1.1);
  }
  88.5% {
    transform: scale(1);
  }
  92.1% {
    transform: scale(1);
  }
  92.45% {
    transform: scale(0.8);
  }
  93% {
    transform: scale(1.1);
  }
  93.4% {
    transform: scale(1);
  }
  100% {
    transform: scale(1);
  }
}
@keyframes scene-1 {
  0% {
    opacity: 0;
  }
  1.12%,
  22.5% {
    opacity: 1;
  }
  23.62%,
  100% {
    opacity: 0;
  }
}
@keyframes scene-2 {
  0%,
  24.97% {
    opacity: 0;
  }
  26.1%,
  47.62% {
    opacity: 1;
  }
  48.75%,
  100% {
    opacity: 0;
  }
}
@keyframes scene-3 {
  0%,
  74.95% {
    opacity: 0;
  }
  76%,
  97.75% {
    opacity: 1;
  }
  98.88%,
  100% {
    opacity: 0;
  }
}
/* Bar numbers and beat lines give way to section markers in scene 2. */
@keyframes bars {
  0%,
  22.5% {
    opacity: 1;
  }
  23.6%,
  50% {
    opacity: 0;
  }
  51%,
  100% {
    opacity: 1;
  }
}

@keyframes type-mix {
  0%,
  1.88% {
    opacity: 0;
  }
  2.1%,
  22.5% {
    opacity: 1;
  }
  22.73%,
  100% {
    opacity: 0;
  }
}
@keyframes eq {
  0%,
  6.75% {
    opacity: 0;
    transform: scale(0.3);
  }
  7.27% {
    opacity: 1;
    transform: scale(1.2);
  }
  7.8%,
  22.5% {
    opacity: 1;
    transform: scale(1);
  }
  22.73%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
/* The high-pass bends the flat line a moment after the EQ lands. */
@keyframes flat {
  0%,
  10.12% {
    opacity: 1;
  }
  10.88%,
  100% {
    opacity: 0;
  }
}
@keyframes cut {
  0%,
  10.12% {
    stroke-dashoffset: 1;
  }
  12%,
  100% {
    stroke-dashoffset: 0;
  }
}
@keyframes zoom {
  0%,
  14.25% {
    opacity: 0;
    transform: scale(0.15);
  }
  16.12%,
  22.5% {
    opacity: 1;
    transform: scale(1);
  }
  22.73%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}

@keyframes type-copy {
  0%,
  26.85% {
    opacity: 0;
  }
  27.08%,
  47.62% {
    opacity: 1;
  }
  47.85%,
  100% {
    opacity: 0;
  }
}
@keyframes copy {
  0%,
  32.25% {
    opacity: 0;
    transform: scale(0.6);
  }
  32.78% {
    opacity: 1;
    transform: scale(1.08);
  }
  33.3%,
  47.62% {
    opacity: 1;
    transform: scale(1);
  }
  47.85%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
@keyframes filter {
  0%,
  35.62% {
    opacity: 0;
    transform: scale(0.3);
  }
  36.15% {
    opacity: 1;
    transform: scale(1.2);
  }
  36.67%,
  47.62% {
    opacity: 1;
    transform: scale(1);
  }
  47.85%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
@keyframes zoom-filter {
  0%,
  37.88% {
    opacity: 0;
    transform: scale(0.2);
  }
  39.38%,
  47.62% {
    opacity: 1;
    transform: scale(1);
  }
  47.85%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
@keyframes lfo {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-150px);
  }
}

@keyframes scene-serum {
  0%,
  50% {
    opacity: 0;
  }
  51.1%,
  73% {
    opacity: 1;
  }
  74.1%,
  100% {
    opacity: 0;
  }
}
@keyframes type-serum {
  0%,
  51.9% {
    opacity: 0;
  }
  52.1%,
  73% {
    opacity: 1;
  }
  73.2%,
  100% {
    opacity: 0;
  }
}
@keyframes new-track {
  0%,
  55.2% {
    opacity: 0;
  }
  55.8%,
  73% {
    opacity: 1;
  }
  73.2%,
  100% {
    opacity: 0;
  }
}
@keyframes new-clip {
  0%,
  56.4% {
    opacity: 0;
  }
  57%,
  73% {
    opacity: 1;
  }
  73.2%,
  100% {
    opacity: 0;
  }
}
/* The plug-in window opens out of the new track, then closes again. */
@keyframes zoom-serum {
  0%,
  58% {
    opacity: 0;
    transform: scale(0.15);
  }
  59.5%,
  65.5% {
    opacity: 1;
    transform: scale(1);
  }
  66.7%,
  100% {
    opacity: 0;
    transform: scale(0.15);
  }
}
@keyframes auto-line {
  0%,
  67.2% {
    opacity: 0;
    stroke-dashoffset: 1;
  }
  67.4% {
    opacity: 1;
    stroke-dashoffset: 1;
  }
  70.4%,
  73% {
    opacity: 1;
    stroke-dashoffset: 0;
  }
  73.2%,
  100% {
    opacity: 0;
    stroke-dashoffset: 0;
  }
}
@keyframes auto-point {
  0%,
  67.4% {
    opacity: 0;
  }
  67.8%,
  73% {
    opacity: 1;
  }
  73.2%,
  100% {
    opacity: 0;
  }
}

/* A prompt is erased before the next one starts typing in the same bar. */
@keyframes type-1 {
  0%,
  76.22% {
    opacity: 0;
  }
  76.45%,
  79.6% {
    opacity: 1;
  }
  79.82%,
  100% {
    opacity: 0;
  }
}
@keyframes type-2 {
  0%,
  81.1% {
    opacity: 0;
  }
  81.32%,
  84.47% {
    opacity: 1;
  }
  84.7%,
  100% {
    opacity: 0;
  }
}
@keyframes type-3 {
  0%,
  85.97% {
    opacity: 0;
  }
  86.2%,
  89.5% {
    opacity: 1;
  }
  89.72%,
  100% {
    opacity: 0;
  }
}
@keyframes type-4 {
  0%,
  91% {
    opacity: 0;
  }
  91.22%,
  97.75% {
    opacity: 1;
  }
  97.97%,
  100% {
    opacity: 0;
  }
}

@keyframes clip-1 {
  0%,
  78.1% {
    opacity: 0;
  }
  78.47%,
  97.75% {
    opacity: 1;
  }
  97.97%,
  100% {
    opacity: 0;
  }
}
@keyframes clip-2 {
  0%,
  82.97% {
    opacity: 0;
  }
  83.35%,
  97.75% {
    opacity: 1;
  }
  97.97%,
  100% {
    opacity: 0;
  }
}
@keyframes clip-3 {
  0%,
  87.85% {
    opacity: 0;
  }
  88.22%,
  97.75% {
    opacity: 1;
  }
  97.97%,
  100% {
    opacity: 0;
  }
}

@keyframes note-1 {
  0%,
  78.1% {
    opacity: 0;
    transform: scale(0.3);
  }
  78.62% {
    opacity: 1;
    transform: scale(1.3);
  }
  79.15%,
  97.75% {
    opacity: 1;
    transform: scale(1);
  }
  97.97%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
@keyframes note-2 {
  0%,
  82.97% {
    opacity: 0;
    transform: scale(0.3);
  }
  83.5% {
    opacity: 1;
    transform: scale(1.3);
  }
  84.03%,
  97.75% {
    opacity: 1;
    transform: scale(1);
  }
  97.97%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}
@keyframes note-3 {
  0%,
  87.85% {
    opacity: 0;
    transform: scale(0.3);
  }
  88.38% {
    opacity: 1;
    transform: scale(1.3);
  }
  88.9%,
  97.75% {
    opacity: 1;
    transform: scale(1);
  }
  97.97%,
  100% {
    opacity: 0;
    transform: scale(1);
  }
}

@keyframes playhead {
  0%,
  92.88% {
    opacity: 0;
    transform: translateX(0);
  }
  93.25% {
    opacity: 0.8;
    transform: translateX(0);
  }
  97.38% {
    opacity: 0.8;
    transform: translateX(501px);
  }
  97.97%,
  100% {
    opacity: 0;
    transform: translateX(501px);
  }
}
</style>
