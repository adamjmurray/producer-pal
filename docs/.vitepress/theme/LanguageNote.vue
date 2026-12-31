<script setup>
import { useData } from "vitepress";

// Only translated languages have one.
const { theme } = useData();
</script>

<template>
  <p v-if="theme.languageNote" class="language-note">
    {{ theme.languageNote }}
  </p>
</template>

<style scoped>
.language-note {
  max-width: 720px;
  margin: 0 auto;
  padding: 0 24px 40px;
  text-align: center;
  font-size: 15px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}
</style>
