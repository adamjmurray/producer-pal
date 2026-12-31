---
title: インストールガイド
description:
  "Producer Palのインストール方法。AIをAbleton Liveにつなぐ無料のAbleton
  MCPサーバーです。Claude、Gemini、ChatGPT、Ollamaなどのセットアップガイドがあります。"
sourceHash: "44d413adc182e450"
---

# インストールガイド {#installation-guide}

Producer Palは、AIをAbleton Liveにつなぐ無料でオープンソースのAbleton
MCPサーバーです。多くのAIプロバイダーに対応しているので、好きなものを使えます。

::: tip 動作環境

**必要なもの**：[Max for Live](https://www.ableton.com/live/max-for-live/)を備えた[Ableton Live 12.3以降](https://www.ableton.com/live/)。Live
12.4以降を推奨します。古いバージョンのLiveでは一部の機能が動作しません。Liveに付属するバージョンのMaxを使うか、スタンドアロンのMaxを最新の状態にしてください。

:::

以前のバージョンからアップグレードする場合は、[アップグレードガイド](./installation/upgrading)を参照してください。

## ステップ1：AIを選ぶ {#choose-how-you-want-to-use-it}

Producer Palは無料です。ただし、ローカルモデルを使わない限り、Producer
Palがやり取りするAIは無料ではありません。AIのプロバイダーは使用量に応じて料金を請求し、そこには失敗や採用しなかった結果も含まれます。結果はモデルやタスクによって異なり、保証されません。[AIの費用と結果](/support#ai-costs-and-results)を参照してください。

AIを使う方法は3つあります。

| オプション                                                   | 費用                 | おすすめの人                         | 注意点                                               |
| ------------------------------------------------------------ | -------------------- | ------------------------------------ | ---------------------------------------------------- |
| [1. AIのサブスクリプション](#option-1-use-your-subscription) | プランの上限内で使用 | すでにAIに料金を払っている人         | その会社のモデルとアプリを使うことになる             |
| [2. 従量課金のAPIキー](#option-2-use-api-keys)               | 使った分だけ支払う   | さまざまなAIモデルを試したい人       | サブスクリプションより費用がかかる                   |
| [3. ローカルモデル](#option-3-use-a-local-model)             | 無料                 | プライバシー、オフライン、完全な管理 | 高性能なコンピューターが必要。動作が遅く、賢さも劣る |

迷ったら、すでにAIのサブスクリプションがある場合はそれを使ってください。

### オプション1：AIのサブスクリプションを使う {#option-1-use-your-subscription}

**すでにClaude、ChatGPT、GeminiまたはMistralに料金を払っている場合におすすめです**。今使っているアプリにProducer
Palを追加します。使用量はプランの上限に含まれます。

#### デスクトップアプリ {#desktop-apps}

最もわかりやすい方法です。あなたがチャットし、AIがLiveで作業します。最も簡単にセットアップできるのはClaude
DesktopとChatGPTアプリです。

- **[Claude Desktop](./installation/claude-desktop)**：Anthropic。拡張機能としてインストールします。
- **[ChatGPTアプリ](./installation/chatgpt-app)**：OpenAI、Codexを内蔵。プラグインとしてインストールします。
- **[Google Antigravity](./installation/antigravity)**：Gemini用のGoogleのエージェントアプリ
- **[Mistral Vibe](./installation/mistral-vibe)**：Mistral

#### コマンドラインのコーディングエージェント {#command-line}

ターミナルの操作に慣れているなら、最も強力な方法です。コーディングエージェントは、Producer
Palの長い一連の手順を実行するスクリプトを書いたり、Producer
Palをほかのツールと組み合わせたりできます。例は[コンパニオンスキル](/guide/skills#companion-skills)を参照してください。

- **[Claude Code](./installation/claude-code)**：Anthropic
- **[Codex CLI](./installation/codex-cli)**：OpenAI。ターミナルを使わない場合は[ChatGPTアプリ](./installation/chatgpt-app)を使ってください。
- **[Antigravity CLI](./installation/antigravity-cli)**：Google
- **[Mistral Vibe CLI](./installation/mistral-vibe-cli)**：Mistral

Claude Code、Codex CLI、Antigravity
CLIでは、MCPの代わりにポータブルな[**Agent Skill**](/guide/skills)も使えます。エージェントのスキルディレクトリにフォルダーを1つ置くだけです。（Agent
Skillを使う場合は、下の[パスB](#path-b-device-first)に従ってください。）

### オプション2：従量課金のAPIキーを使う {#option-2-use-api-keys}

サブスクリプションがない場合や、ほかのAIモデルを試したい場合は、APIキーを取得してクレジットを追加し、Producer
Palの[内蔵チャットウィンドウ](/guide/chat-ui)でチャットします。使った分だけ支払う方式で、通常はサブスクリプションより費用がかかります。

- **[AIルーター](./installation/ai-routers)**（推奨）：1つのアカウントで、あらゆる会社のほぼすべてのAIモデルを使えます。いろいろ試すのに最適な方法です。
- **[プロバイダーのAPIキー](./installation/api-keys)**：Google、OpenAI、AnthropicまたはMistralから直接取得するキーです。

### オプション3：ローカルモデルを使う {#option-3-use-a-local-model}

自分のコンピューターでAIを動かします。無料で、プライベートで、オフラインで使え、ほかの誰かのルールにも縛られません。ただし、高性能なコンピューターが必要で、動作が遅く、有料のオプションほどうまく動作しません。[コンピューターの性能が十分か確認する](./installation/choose-local)。

- **[内蔵チャットUIでローカルAIを使う](./installation/local-ai)**：Unsloth（推奨）、OllamaまたはBionic
  / LM Studioがモデルを動かし、Producer
  Palのチャットウィンドウでチャットします。
- [**Unsloth**](./installation/unsloth)または[**Bionic / LM Studio**](./installation/bionic)：モデルを動かし、独自のチャットウィンドウも備えたデスクトップアプリです。

### その他の方法 {#something-else}

- **[その他のMCPクライアント](./installation/other-mcp)**：[`npx producer-pal`](https://www.npmjs.com/package/producer-pal)で、MCP対応のあらゆるアプリを接続できます。
- **[REST API](/guide/rest-api)**：AIを使わず、自分のスクリプトからLiveを操作します。必要なのはデバイスだけです。Remote
  Scriptを追加すると、取り消しなどが使えるようになります。
- **[プロバイダー別に選ぶ](./installation/choose-by-provider)**：1つのAI会社のすべてのオプションを1ページにまとめています。

## ステップ2：自分のパスに従う {#set-it-up}

選んだガイドにすべての手順が載っています。ここでは概要を紹介します。セットアップは、使うアプリによって2つのパスのどちらかになります。

<div class="install-paths" role="group" aria-label="2つのセットアップパス">
  <div class="install-paths-pick">AIを選ぶ</div>
  <div class="install-paths-split" aria-hidden="true"></div>
  <div class="install-paths-grid">
    <div class="install-path install-path-ai">
      <h3 class="install-path-title">パスA：AIがセットアップする</h3>
      <p class="install-path-apps">Claude Desktop、ChatGPTアプリ、Google Antigravity、Mistral Vibe、Claude Code、Codex CLI、Antigravity CLI、Mistral Vibe CLI、Unsloth、Bionic / LM Studio、その他のMCPクライアント</p>
      <ol class="install-path-steps">
        <li>アプリにProducer Palを追加する</li>
        <li>Liveを開き、「Abletonに接続して」と伝える</li>
        <li>Liveを再起動し、Producer Palのコントロールサーフェスを設定する</li>
        <li>完了したことをAIに伝える。AIはデバイスを追加する前に確認する</li>
      </ol>
    </div>
    <div class="install-path install-path-device">
      <h3 class="install-path-title">パスB：デバイスが先</h3>
      <p class="install-path-apps">内蔵チャットUI、Agent Skill、REST API、その他のHTTPクライアント</p>
      <ol class="install-path-steps">
        <li>デバイスをダウンロードする</li>
        <li>ユーザーライブラリに保存する</li>
        <li>MIDIトラックにドラッグする</li>
        <li>「Finish installation…」をクリックしてRemote Scriptをインストールする</li>
        <li>Liveを再起動し、Producer Palのコントロールサーフェスを設定する</li>
        <li>アプリのガイドに従って接続し、「Abletonに接続して」と伝える</li>
      </ol>
    </div>
  </div>
</div>

どちらのパスも、最後にLiveで1つの設定をします。Remote
Scriptは空いているコントロールサーフェスの枠を1つ使うだけでMIDIは使わないので、ほかのコントローラーはそのまま動作します。[small model mode](/features#small-model-mode)では、パスBを使ってください。

### パスB：デバイスが先 {#path-b-device-first}

Agent Skill、ウェブアプリ、REST API、その他のHTTPクライアント向けです。

内蔵チャットUIを使う場合は、このセクションを飛ばしてください。[ローカルAI](./installation/local-ai)、[AIルーター](./installation/ai-routers)、[APIキー](./installation/api-keys)の各ガイドにこれらの手順が含まれています。

#### デバイスをインストールする {#install-the-device}

1. Max for Liveデバイスをダウンロードします：

<!--@include: ./_partials/download-device.md-->

2. <!--@include: ./_partials/save-device.md-->

3. <!--@include: ./_partials/add-device.md-->

#### インストールを完了する {#finish-the-installation}

4. デバイスで**Finish installation**…をクリックします（または**Open Chat
   UI**をクリックし、**Settings →
   Installation**を開きます）。次のタブが開きます：

   <img src="/img/producer-pal-chat-settings-installation.png" alt="デバイスがユーザーライブラリにあり、Remote Scriptがまだインストールされていない状態のInstallationタブ" width="500"/>

5. Control Surface remote scriptの横にある**Install**をクリックします。
6. <!--@include: ./_partials/control-surface.md-->
7. ステップ1で選んだアプリのガイドに従って接続し、「**Abletonに接続して**」と伝えます。

Remote
Scriptを使うと、クリップのオートメーション、取り消しとやり直し、プラグインとMax
for
Liveデバイスの読み込みができるようになります。ユーザーライブラリにあるコピーによって、すべてのプロジェクトでデバイスが最新の状態に保たれます。詳細、アップデート、トラブルシューティングについては[Remote Script](/guide/remote-script)を参照してください。

## その他のリソース {#additional-resources}

- **[アップグレード](./installation/upgrading)** -
  新しいバージョンへのアップデート方法
- **[その他のオプション](./installation/advanced)** -
  その他のMCPクライアントとリモートアクセス（ウェブトンネル経由のウェブチャットは推奨しません）
- **[トラブルシューティング](/support/troubleshooting)** -
  よくある問題と解決方法
