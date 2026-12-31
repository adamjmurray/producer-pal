<script setup lang="ts">
// Replaces the default theme's component of the same name (see config.ts).
import { useLanguages } from "../use-languages.ts";
import LanguageList from "./LanguageList.vue";

const { current } = useLanguages();
</script>

<template>
  <LanguageList v-if="current" class="VPNavScreenTranslations" />
</template>

<style scoped>
/* A panel like the light/dark switch below it */
.VPNavScreenTranslations {
  border-radius: 8px;
  padding: 8px 4px;
  background-color: var(--vp-c-bg-soft);
}
</style>
