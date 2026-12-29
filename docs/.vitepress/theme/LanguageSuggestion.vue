<script setup>
import { useLanguageSuggestion } from "./use-language-suggestion.ts";

const { suggestion, dismiss } = useLanguageSuggestion();
</script>

<template>
  <div v-if="suggestion" class="language-suggestion" :lang="suggestion.lang">
    <div class="line">
      <a :href="suggestion.url" :hreflang="suggestion.lang">{{
        suggestion.text
      }}</a>
      <button
        type="button"
        :aria-label="suggestion.closeLabel"
        :title="suggestion.closeLabel"
        @click="dismiss"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* It appears after the page has loaded, so it takes no height of its own and
   sits in the empty space above the hero. Nothing moves. */
.language-suggestion {
  position: relative;
  z-index: 1; /* Above the hero image's box, which would catch the clicks */
  height: 0;
}

.line {
  --gap: 8px;

  position: absolute;
  /* The homepage starts behind the nav bar */
  top: calc(
    var(--vp-nav-height) + var(--vp-layout-top-height, 0px) + var(--gap)
  );
  right: 16px;
  left: 16px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  line-height: 20px;
  color: var(--vp-c-text-2);
}

a {
  text-align: center;
  text-decoration: underline;
  text-underline-offset: 2px;
  transition: color 0.25s;
}

a:hover,
button:hover {
  color: var(--vp-c-text-1);
}

button {
  flex-shrink: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  width: 28px;
  height: 28px;
  color: var(--vp-c-text-3);
  transition: color 0.25s;
}

@media (min-width: 960px) {
  .line {
    --gap: 16px;

    font-size: 14px;
  }
}
</style>
