<script setup>
// Replaces the default theme's component of the same name (see config.ts). The
// same content, with the translation note after it.
import VPHomeContent from "vitepress/dist/client/theme-default/components/VPHomeContent.vue";
import TranslationNote from "./TranslationNote.vue";
</script>

<template>
  <VPHomeContent>
    <slot />
  </VPHomeContent>
  <TranslationNote class="home-translation-note" />
</template>

<style scoped>
.home-translation-note {
  padding: 48px 24px 0;
  text-align: center;
}
</style>
