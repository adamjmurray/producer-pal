---
description:
  "Claude DesktopをAbleton Liveに接続します。Producer
  Palの拡張機能をダウンロードしてインストールすれば、ClaudeがMax for
  Liveデバイスをセットアップしてくれます。"
sourceHash: "f7c1a883cdcd06d8"
---

# Claude Desktopのインストール {#claude-desktop-installation}

AnthropicのClaude Desktopアプリを使えば、Claudeアカウントで手軽にProducer
Palを使えます。

<!--@include: ../_partials/plan-usage-note.md-->

## 必要なもの {#requirements}

<div class="download-band download-band-compact download-band-dual">
  <p class="download-subtitle">拡張機能をダウンロードして、以下の手順に従ってください。デバイスはClaudeがインストールしてくれます。</p>
  <div class="download-actions">
    <a class="download-btn download-btn-primary" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
      <span class="download-btn-label">Claude Desktop拡張機能</span>
      <span class="download-btn-sub">Producer_Pal.mcpb（Claude Desktop用）</span>
    </a>
    <a class="download-btn" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
      <span class="download-btn-label">Max for Liveデバイス（任意）</span>
      <span class="download-btn-sub">Producer_Pal.amxd（自分でインストールする場合）</span>
    </a>
  </div>
</div>

<!--@include: ../_partials/live-version.md-->

- [Claude Desktop](https://claude.ai/download)（Anthropicアカウントが必要）

## インストール手順 {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Claude Desktop拡張機能をダウンロード {#_1-download-the-claude-desktop-extension}

[Producer PalのClaude Desktop拡張機能（`Producer_Pal.mcpb`）](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)をダウンロードします。

### 2. Claude Desktopに拡張機能をインストール {#_2-install-the-extension-in-claude-desktop}

Claude Desktop → Settings → Desktop
appを開き、**Extensions**までスクロールして「Manage」をクリックします：

![Claude Desktopの設定にあるExtensions](/img/claude-desktop-extensions-setting.png)

次に、`Producer_Pal.mcpb`をExtensions画面にドラッグ＆ドロップします：

![Claude Desktopにインストール](/img/install-in-claude.png)

### 3. インストールを完了 {#_3-complete-the-installation}

忘れずに「Install」をクリックして、Claude
Desktopへのインストールを完了してください：

![Claude Desktopにインストール（その2）](/img/install-in-claude-2.png)

**セキュリティ警告について**：Anthropicは一般的なセキュリティ対策として、すべての拡張機能にこの警告を表示します。Producer
Palはオープンソースなので、インストール前に[GitHub](https://github.com/adamjmurray/producer-pal)ですべてのコードを確認できます。

ほかの接続方法ではこの警告は表示されませんが、より安全というわけではありません。どの方法でもProducer
PalはLive上で同じソフトウェアを動かすからです。さらにこの拡張機能には便利な機能もあります。Liveが起動していなくても応答でき、[Remote Script](/guide/remote-script)とMax
for
Liveデバイスをインストールし、デバイスのないLiveセットにデバイスを追加してくれます。

### 4. インストールを確認 {#_4-verify-installation}

Extensions画面にProducer Palが表示されます：

![Claude DesktopにインストールされたProducer Pal](/img/claude-desktop-extension-installed.png)

チャットでは、「+」メニューの「Plugins」の下にProducer
Palが表示されるはずです（会話を始めるときに有効になっていることを確認してください）：

![ClaudeのPluginsメニューにあるProducer Pal](/img/tools-in-claude.png)

### 5. Producer Palを使い始める {#_5-start-using-producer-pal}

Liveを開いた状態で、「connect to
ableton」と入力して会話を始めます。ClaudeがProducer
Palのツールを使おうとしたら許可してください：

![Producer Palのツールを許可](/img/producer-pal-permission.png)

::: tip 許可の確認を省略する

ツールを1つずつ許可する代わりに、次のどちらかを行います：

- Settings → Desktop app → Extensionsを開き、Producer
  Palの横にある「Configure」をクリックして、**Tool permissions**を「Always
  allow」に設定する：

  ![Producer Palのツール許可設定](/img/claude-desktop-tool-permissions.png)

- または、チャットを**Auto**モードに切り替える。Claudeはほとんどのツール（読み取り専用のものなど）で確認しなくなりますが、一部ではまだ確認することがあります。

:::

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Producer Palで会話を始める](/img/screenshot.png)

<!--@include: ../_partials/check-it-works.md-->

## 詳細設定 {#advanced-settings}

拡張機能の「Configure」画面（**Claude Desktop → Settings → Desktop app →
Extensions → Producer Pal →
Configure**）の上部に、いくつかのオプション設定があります。ほとんどの人は変更する必要はありません。デフォルトのままをおすすめします。

![Producer Pal拡張機能の設定](/img/claude-desktop-extension-settings.png)

- **Ableton device URL**：Max for
  Liveデバイスへの接続先（デフォルトは`http://127.0.0.1:3350`）。デバイスのポートを変更した場合や、ネットワーク経由で接続する場合にのみ変更してください。
- **MIDI notation**：Producer
  Palがクリップのノートを読み書きする形式。有効な値は3つです：`barbeat`（Claude
  Sonnet、Opus、Fableにおすすめ）、`stark`（**Small model
  mode**と相性が良い）、`midi-json`（**JSON
  output**と相性が良い）。空欄のままにするか、それ以外の値を入力すると、デバイスの現在の設定（デフォルトは`barbeat`）に従います。
- **Small model mode**：小さいモデル向けにツールと指示を簡略化します。**Claude
  Haiku**では結果が良くなる場合がありますが、Claude
  Sonnet、Opus、Fableはすべてのツールを扱えるため、それ以外ではおすすめしません。オンにするのは、デバイスをLiveセットに追加した後にしてください。オンにすると、Producer
  Palをセットアップするツールが非表示になります。
- **Direct Live
  API**：[Live Object Model](https://docs.cycling74.com/apiref/lom/)に直接アクセスできる上級者向けの[`ppal-live-api`](/features/tools#ppal-live-api)ツールを有効にします。標準のツールでは足りないときの、カスタム操作やデバッグのための非常手段です。常に有効にしておくことはおすすめしません。
- **JSON
  output**：ツールの結果を、デフォルトのコンパクトな形式ではなくJSONで返します。通常の使用にはおすすめしません（トークン使用量が増えます）が、Claudeに結果を使ってコードを実行させたいときに便利です。
- **Tools** / **Disable tools**：Claude
  Desktopに見せる[ツール](/features#toolset)を絞り込みます。カンマ区切りのツール名（`read-clip`または`ppal-read-clip`）やグループ（`core`、`session`、`actions`、`live-set`、`track`、`scene`、`clip`、`device`、`advanced`、`read-only`）を指定します。ツールを外すと、そのツールの使い方を教える[スキル](/features#skills)も外れるため、すべての会話が小さくなります。`ppal-connect`は常に残ります。

::: info これらは拡張機能独自の設定

これらの設定はClaude
Desktopにのみ適用されます。[チャットUI](/guide/chat-ui)やほかの接続済みMCPクライアントは、それぞれ独自の設定を持ちます。

3つのチェックボックスについては、これが逆の意味でも当てはまります。**Small model
mode**、**Direct Live API**、**JSON
output**は、ここでオンにしない限りオフのままです。デバイスのSetupタブでオンにしても、Claude
Desktopから見える内容は変わりません。**MIDI notation**、**Tools**、**Disable
tools**は異なり、空欄のままにすると拡張機能はデバイスの設定に従います。

:::

## トラブルシューティング {#troubleshooting}

うまく動かない場合は、[トラブルシューティングガイド](/support/troubleshooting)を参照してください。
