---
layout: home
title: "Producer Pal: Ableton MCPでAI音楽制作"
titleTemplate: false
description:
  オープンなAbleton MCPサーバーとREST
  API。好きなAI（Claude、Gemini、ChatGPT、Ollama）をAbleton
  Liveにつなぐことも、AIを使わずにLiveをスクリプトで操作することもできます。無料のオープンソースです。

hero:
  name: Producer Pal™
  text: 言葉でAbleton Liveを操作
  tagline:
    オープンなAbleton MCPサーバーとREST
    API。好きなAI（Claude、Gemini、ChatGPT、Ollama）を使うことも、AIを使わずにLiveをスクリプトで操作することもできます。無料のオープンソースです。
  image:
    src: /producer-pal-logo-animated.svg
    alt: Producer Pal
  actions:
    - theme: brand
      text: インストール
      link: "#install"
    - theme: alt
      text: ユーザーガイド
      link: /guide

features:
  - title: やりたいことを言うだけ
    details: >
      トラックの管理、MIDIクリップやオーディオクリップの編集、インストゥルメントやエフェクトの調整、アレンジメントの構築ができます。面倒な編集も数秒で済み、アイデアをすばやく試せます。
    link: /features
    linkText: すべての機能を見る

  - title: 好きなAIを使う、またはAIなし
    details: >
      クラウドAI（Claude、Gemini、ChatGPT）を使うことも、ローカルモデル（Unsloth、Ollama、Bionic）で無料かつプライベートに動かすことも、AIを使わずにオープンなREST
      APIでLiveをスクリプトで操作することもできます。ロックインはありません。
    link: /installation
    linkText: セットアップガイド

  - title: オープンソースで永久に無料
    details: >
      共有された知識の上に作られ、みんなに還元されています。サブスクリプションも、ペイウォールも、プレミアムプランもありません。MITライセンスで、開発はすべてオープンに行われています。
    link: https://github.com/adamjmurray/producer-pal
    linkText: GitHubで見る
sourceHash: "138d1eb5b56b6c22"
---

<div class="quick-install">
<h2 class="quick-install-title" id="install">1ステップでインストール</h2>
<p class="quick-install-subtitle">AIアプリにProducer Palを追加し、Ableton Liveを開いて、「<strong>Abletonに接続して</strong>」と伝えてください。残りはAIが設定します。</p>
<p class="quick-install-cost">Producer Palは無料です。AIは、ローカルモデルを使う場合を除いて無料ではありません。AIプロバイダーは使用量に応じて料金を請求し、そこにはミスや採用しなかった結果も含まれます。</p>
<div class="quick-install-grid">
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Code</h3>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/claude-code">Claude
Codeガイド</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Codex CLI</h3>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/codex-cli">Codex CLIガイド</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Desktop</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
<span class="quick-install-download-label">拡張機能をダウンロード</span>
<span class="quick-install-download-sub">Producer_Pal.mcpb</span>
</a>
<a class="quick-install-more" href="/installation/claude-desktop">Claude Desktopガイド</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">その他のMCPアプリ</h3>

```bash
npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/other-mcp">MCPサーバーのコマンドとして使う</a>
</div>
</div>
<div class="quick-install-device">
<div class="quick-install-device-text">
<h3 class="quick-install-name">AIアプリがない？内蔵チャットを使う</h3>
<p>Max for Liveデバイスをダウンロードして、MIDIトラックにドロップしてください。APIキーとローカルモデルで動作します。</p>
<p><a class="quick-install-more" href="/installation/chat-ui">内蔵チャットのガイド</a></p>
</div>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
<span class="quick-install-download-label">デバイスをダウンロード</span>
<span class="quick-install-download-sub">Producer_Pal.amxd · v{{ $frontmatter.version }}</span>
</a>
</div>
<div class="quick-install-card quick-install-api">
<h3 class="quick-install-name">AIを使わない？REST APIでLiveをスクリプト操作</h3>
<p class="quick-install-api-text"><a href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">デバイスをダウンロード</a>して、MIDIトラックにドロップしてください。あとは、HTTPリクエストを送れるものなら何でも、Liveセットを読み取り、編集できます。</p>

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

<a class="quick-install-more" href="/guide/rest-api">REST APIガイド</a>
</div>
<p class="quick-install-footnote">Max for Liveを含むAbleton Live 12.3以降が必要です。コマンドの実行にはNode.js 20以降が必要です。ChatGPT、Antigravity、Mistral Vibeなど、その他すべての選択肢は<a href="/installation">インストールガイド</a>にあります。</p>
<p class="quick-install-footnote">結果はモデルやタスクによって異なり、保証されません。<a href="/support#ai-costs-and-results">AIのコストと結果</a>を参照してください。</p>
</div>

## デモ {#demos}

<div class="demo-grid">
  <div>
    <p class="demo-video-label">Ableton Live Project Management with Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_pB3qESiIhw?si=6vrojGs5YENHtHDS"
        title="Ableton Live Project Management with Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Claude Desktop vs Ableton Live in 2026</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_p6Qll5Mqcs"
        title="Claude Desktop vs Ableton Live in 2026"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Transforming MIDI with AI in Ableton via Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/2T_w5Roe6jY"
        title="Transforming MIDI with AI in Ableton via Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Talking to Ableton Live with AI (via OpenAI Realtime 2)</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/iz2dyftiSFU"
        title="Talking to Ableton Live with AI (via OpenAI Realtime 2)"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
</div>

**その他の役立つ動画**：

- [How to setup Producer Pal with Gemini](https://www.youtube.com/watch?v=A_NXOtnR57M&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)（[文章によるガイド](/installation/api-keys#gemini)）。_注：ここで紹介している無料利用は、現在はかなり制限されています。_
- [How to setup Producer Pal with Gemini CLI](https://www.youtube.com/watch?v=jd3wTdDqd4Y&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)（コマンドラインを使う方向け）。_注：Gemini
  CLIは現在[Antigravity CLI](/installation/antigravity-cli)になっており、ここで紹介している無料利用は、現在はかなり制限されています。_

## Producer Palについて {#about-producer-pal}

Producer Palは、Max for Liveデバイスとしてパッケージ化された**Ableton
MCP**（Model Context Protocol）サーバーであり、Liveから離れずに**Ableton
LiveでAI**を使うための手段です。AIアシスタントを接続して、やりたいことを普段の言葉で伝えると、AIがLiveセットを実際に編集します。トラックを作成し、MIDIクリップやオーディオクリップを書き込み、インストゥルメントやエフェクトを調整し、アレンジメントを組み立てます。

MCP対応のAIなら何でも使えます：Claude、Gemini、ChatGPT、Mistral、そしてUnsloth、Ollama、Bionic
/ LM
Studio経由のローカルモデルです。AIは必須ではありません。同じデバイスがオープンな[REST API](/guide/rest-api)を公開しているので、HTTPリクエストを送れるもの（スクリプト、コーディングエージェント、自作のツール）なら何でも、AIを介さずにLiveセットを読み取り、編集できます。Claude
Code、Codex CLI、Antigravity
CLI、そしてSKILL.md対応のあらゆるランタイムで使えるポータブルな[Agent Skill](/guide/skills)もあります。

1つのMax for
Liveデバイスでできることを超える機能もあります。Pythonの[Remote Script](/guide/remote-script)（Liveのコントロールサーフェス）が、クリップのオートメーション、取り消し、プラグインやプリセットの読み込みを可能にします。小さなコンパニオンデバイスは、[サードパーティ製プラグインのフルコントロール](/guide/plugins)を実現し、[ノートごとの（MPE）エクスプレッション](/guide/automation#mpe)を追加し、トラックを聴いてレベル、ステレオイメージ、スペクトラムを測定してミキシングのアドバイスに活かします。

Producer Palは無料のオープンソース（MIT）で、オープンに開発されています。Ableton
Liveの新機能に対応するため、定期的にアップデートされています。

## サポート {#support}

[Discordコミュニティ](https://discord.gg/rmU3DSzgwH)に参加して、質問したり、ヒントを共有したり、他のユーザーと交流したりできます。バグ報告やトラブルシューティングなどについては、[サポートページ](/support)をご覧ください。
