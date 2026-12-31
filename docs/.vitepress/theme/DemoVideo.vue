<script setup>
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { useData, withBase } from "vitepress";

const props = defineProps({
  id: { type: String, required: true },
  title: { type: String, required: true },
});

// Only translated languages have the text.
const { theme } = useData();
const playLabel = computed(() =>
  (theme.value.playVideo ?? "Play video: :title").replace(
    ":title",
    // A function, so a "$" in the title is kept as is
    () => props.title,
  ),
);

// YouTube sets cookies as soon as its player loads, so wait for a click.
const playing = ref(false);
const player = useTemplateRef("player");

/** Swaps in the player, and keeps keyboard focus on it. */
async function play() {
  playing.value = true;
  await nextTick();
  player.value?.focus();
}
</script>

<template>
  <iframe
    v-if="playing"
    ref="player"
    class="player"
    :src="`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`"
    :title="title"
    allow="
      accelerometer;
      autoplay;
      clipboard-write;
      encrypted-media;
      gyroscope;
      picture-in-picture;
      web-share;
      compute-pressure;
    "
    referrerpolicy="strict-origin-when-cross-origin"
    allowfullscreen
  />
  <button
    v-else
    type="button"
    class="poster"
    :aria-label="playLabel"
    @click="play"
  >
    <!-- no-zoom: a click plays the video instead of enlarging the image -->
    <img
      class="thumbnail no-zoom"
      :src="withBase(`/img/demo-video-${id}.jpg`)"
      alt=""
      width="1280"
      height="720"
      loading="lazy"
    />
    <svg class="play-icon" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="32" />
      <path d="M25 19v26l21-13z" />
    </svg>
  </button>
</template>

<style scoped>
.player {
  border: 0;
}

.poster {
  overflow: hidden;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}

.poster:focus-visible {
  outline: 3px solid var(--vp-c-brand-1);
  outline-offset: 3px;
}

.thumbnail {
  width: 100%;
  height: 100%;
  margin: 0;
  object-fit: cover;
}

.play-icon {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 64px;
  height: 64px;
  transform: translate(-50%, -50%);
}

.play-icon circle {
  fill: rgb(0 0 0 / 0.7);
  transition: fill 0.25s;
}

.play-icon path {
  fill: var(--vp-c-white);
}

.poster:hover .play-icon circle,
.poster:focus-visible .play-icon circle {
  fill: var(--vp-c-brand-3);
}
</style>
