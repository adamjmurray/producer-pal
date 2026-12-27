<script setup lang="ts">
// Replaces the default theme's component of the same name (see config.ts).
import { useData } from "vitepress";
import VPFlyout from "vitepress/dist/client/theme-default/components/VPFlyout.vue";
import { computed } from "vue";
import { useLanguages } from "../use-languages.ts";
import LanguageList from "./LanguageList.vue";

const { theme } = useData();
const { current } = useLanguages();

// Both are there; CSS shows the one that fits.
const button = computed(
  () =>
    `<span class="language-name">${current.value?.label}</span>` +
    `<span class="language-code">${current.value?.code}</span>`,
);
</script>

<template>
  <VPFlyout
    v-if="current"
    class="VPNavBarTranslations"
    icon="vpi-languages"
    :button="button"
    :label="`${theme.langMenuLabel ?? 'Change language'}: ${current.label}`"
  >
    <LanguageList />
  </VPFlyout>
</template>

<style scoped>
.VPNavBarTranslations {
  display: none;
}

.VPNavBarTranslations :deep(.option-icon) {
  margin-right: 6px;
}

.VPNavBarTranslations :deep(.language-name) {
  display: none;
}

@media (min-width: 1280px) {
  .VPNavBarTranslations {
    display: flex;
    align-items: center;
  }
}

@media (min-width: 1440px) {
  .VPNavBarTranslations :deep(.language-name) {
    display: inline;
  }

  .VPNavBarTranslations :deep(.language-code) {
    display: none;
  }
}
</style>
