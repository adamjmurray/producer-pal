---
translate: true
description:
  Use Claude, Gemini, GPT, and more in Ableton Live with one account. Set up
  OpenRouter or Vercel AI Gateway in Producer Pal's built-in Chat UI.
---

# AI Routers

One account gets you AI models from every big company: Claude, Gemini, GPT and
more. Add some credit, then switch models whenever you like. Not sure which
router? Use OpenRouter.

The router charges for what you use (see
[AI Costs and Results](/support#ai-costs-and-results)). Many routers also offer
free models, but their rate limits are tight: expect long waits between replies,
which makes Producer Pal slow to use.

## What You Need

<!--@include: ../_partials/live-requirement.md-->

## 1. Install the Max for Live Device

<!--@include: ../_partials/device-steps.md-->

## 2. Get an API Key

An API key is a password-like code that lets Producer Pal use your account. Pick
one router:

### OpenRouter

An AI router with hundreds of models from every big AI company.

1. [Create an OpenRouter account](https://openrouter.ai) and
   [add credits](https://openrouter.ai/settings/credits).
2. [Get an OpenRouter API key](https://openrouter.ai/settings/keys)
3. Settings to use in step 3:
   - Provider: **OpenRouter**
   - Model: e.g., `anthropic/claude-sonnet-5.6`, `google/gemini-4-neon`

### Vercel AI Gateway

Vercel's AI router: hundreds of models from every big AI company, at each
company's own prices.

1. [Create a Vercel account](https://vercel.com/signup).
2. [Add a payment method](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dadd-credit-card).
   The gateway won't answer any request until a card is on file.
3. Open
   [Create API Key](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal%3Dtrue&title=AI+Gateway+API+Keys),
   enter a name, and click **Create API Key**. Copy the key right away: Vercel
   won't show it again.
4. Settings to use in step 3:
   - Provider: **Vercel AI Gateway**
   - Model: e.g., `anthropic/claude-sonnet-5.6`, `google/gemini-4-neon`

## 3. Connect

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Troubleshooting

If it doesn't work, see the [Troubleshooting Guide](/support/troubleshooting).
