<script setup>
import { useData } from "vitepress";

// Only translated languages have the text.
const { theme } = useData();

const HELP_URL =
  "https://github.com/adamjmurray/producer-pal/blob/main/CONTRIBUTING.md#improving-a-translation";
</script>

<template>
  <p v-if="theme.translationNote" class="translation-note">
    {{ theme.translationNote }}
    <a :href="HELP_URL" target="_blank" rel="noreferrer">{{
      theme.translationNoteLink
    }}</a>
  </p>
</template>

<style scoped>
.translation-note {
  padding-bottom: 18px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.translation-note a {
  text-decoration: underline;
  text-underline-offset: 2px;
  transition: color 0.25s;
}

.translation-note a:hover {
  color: var(--vp-c-text-1);
}
</style>
