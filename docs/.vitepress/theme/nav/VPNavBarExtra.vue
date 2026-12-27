<script setup lang="ts">
// Replaces the default theme's component of the same name (see config.ts). The
// same menu, but with our language list.
import { useData } from "vitepress";
import VPFlyout from "vitepress/dist/client/theme-default/components/VPFlyout.vue";
import VPSwitchAppearance from "vitepress/dist/client/theme-default/components/VPSwitchAppearance.vue";
import { VPSocialLinks } from "vitepress/theme";
import { useLanguages } from "../use-languages.ts";
import LanguageList from "./LanguageList.vue";

const { theme } = useData();
const { current } = useLanguages();
</script>

<template>
  <VPFlyout class="VPNavBarExtra" :label="theme.extraMenuLabel">
    <div v-if="current" class="group">
      <LanguageList />
    </div>
    <div class="group">
      <div class="item appearance">
        <p class="label">{{ theme.darkModeSwitchLabel ?? "Appearance" }}</p>
        <VPSwitchAppearance />
      </div>
    </div>
    <div class="group">
      <div class="item">
        <VPSocialLinks class="social-links-list" :links="theme.socialLinks" />
      </div>
    </div>
  </VPFlyout>
</template>

<style scoped>
.VPNavBarExtra {
  display: none;
  margin-right: -12px;
}

@media (min-width: 768px) {
  .VPNavBarExtra {
    display: block;
  }
}

@media (min-width: 1280px) {
  .VPNavBarExtra {
    display: none;
  }
}

.item {
  display: flex;
  align-items: center;
  padding: 0 12px;
}

.appearance {
  min-width: 176px;
}

.social-links-list {
  margin: -4px -8px;
}
</style>
