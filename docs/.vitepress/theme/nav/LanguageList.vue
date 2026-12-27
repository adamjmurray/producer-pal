<script setup lang="ts">
import { useData } from "vitepress";
import { VPLink } from "vitepress/theme";
import { useLanguages } from "../use-languages.ts";

const { theme } = useData();
const { languages } = useLanguages();
</script>

<template>
  <div class="LanguageList">
    <p class="language-label" aria-hidden="true">
      {{ theme.languageLabel }}
    </p>
    <ul :aria-label="theme.languageLabel">
      <li v-for="language in languages" :key="language.lang">
        <span
          v-if="language.isCurrent"
          class="language current"
          aria-current="true"
        >
          {{ language.label }}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        <VPLink
          v-else
          class="language"
          :href="language.link"
          :lang="language.lang"
        >
          {{ language.label }}
        </VPLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* Sized like the default theme's menu links */
.language-label {
  padding: 0 12px;
  line-height: 28px;
  font-size: 12px;
  font-weight: 500;
  color: var(--vp-c-text-2);
}

.language {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-radius: 6px;
  padding: 0 12px;
  line-height: 32px;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--vp-c-text-1);
}

a.language:hover {
  color: var(--vp-c-brand-1);
  background-color: var(--vp-c-default-soft);
}

.language.current {
  color: var(--vp-c-brand-1);
}
</style>
