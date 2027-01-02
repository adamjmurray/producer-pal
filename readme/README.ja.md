<h1 align="center"><a href="https://producer-pal.org/ja/"><sub><img src="../assets/image/producer-pal-logo-animated.svg" height="40"/></sub> Producer Pal™</a></h1>

<!-- languages -->
<p align="center"><a href="../README.md">English</a> · <a href="./README.de.md">Deutsch</a> · <a href="./README.es.md">Español</a> · <a href="./README.fr.md">Français</a> · <a href="./README.it.md">Italiano</a> · <b>日本語</b></p>
<!-- /languages -->

**言葉でAbleton Liveを操作**

Producer Palは、**Ableton LiveにAI**をもたらす**Ableton
MCP**サーバーです。Claude、Gemini、ChatGPT、Ollamaなどで使えます。また、オープンな**Ableton
Live用REST
API**でもあります。AIは必須ではないので、スクリプトやコーディングエージェント、自作のツールから、普通のHTTPでLiveセットを読み取り、編集できます。

<p align="center"><b>📖 <a href="https://producer-pal.org/ja/">producer-pal.org</a></b></p>

<a href="https://producer-pal.org/ja/"><img src="../assets/image/screenshot.png" alt="Producer Palのスクリーンショット" width="1000"></a>

## ワンステップでインストール

AIアプリにProducer Palを追加し、Ableton
Liveを開いて、「**Abletonに接続して**」と言ってください。残りはAIがセットアップします。

### Claude Desktop

[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)をダウンロードします。

### ChatGPTデスクトップアプリ

[producer-pal-codex.zip](https://producer-pal.org/downloads/producer-pal-codex.zip)をダウンロードして、[Codexモードでアップロード](https://producer-pal.org/ja/installation/chatgpt-app)します。

### Claude Code

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

### Codex CLI

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

### その他のMCPアプリ

MCPサーバーのコマンドとして次を使用します：

```bash
npx -y producer-pal@latest
```

### AIアプリがない場合

[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)をダウンロードして、MIDIトラックにドロップします。APIキーやローカルモデルで使えるチャットが内蔵されています。

### AIをまったく使わない場合

[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)をダウンロードして、MIDIトラックにドロップします。あとはHTTPリクエストを送れるものなら何でも、[REST API](https://producer-pal.org/guide/rest-api)でLiveセットを読み取り、編集できます：

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

### 動作環境

[Max for Live](https://www.ableton.com/live/max-for-live/)付きの[Ableton Live 12.3以降](https://www.ableton.com/live/)が必要です。12.3では一部の機能が動作しないため、Live
12.4以降を推奨します。コマンドの実行には[Node.js 20以降](https://nodejs.org/en/download)が必要です。ChatGPTとCodexには22以降が必要です。

Producer
Palは無料です。ただしAIは、ローカルモデルを使う場合を除いて無料ではありません。AIプロバイダーは、間違いや採用しなかった結果も含めて、使用量に応じて料金を請求します。結果はモデルやタスクによって異なり、保証されません。[AIのコストと結果](https://producer-pal.org/ja/support#ai-costs-and-results)を参照してください。

**→
[インストールガイド](https://producer-pal.org/ja/installation)**（Antigravity、Mistral
Vibeほか、その他すべての選択肢）

## デモ

- [Ableton Live Project Management with Producer Pal](https://www.youtube.com/watch?v=_pB3qESiIhw)
- [Producer Pal Walk-through with Claude Desktop](https://www.youtube.com/watch?v=IB19LqTZQDU&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX&t=202s)

## ビジョン

Producer
Palは、AIに音楽を作らせるのではなく、人が音楽を作るのを助けるために存在します。クラウドでもローカルでも、どのAIプロバイダーでも、あるいはAIなしでも動作し、オープンソースです。

**→ [ビジョンの全文を読む](https://producer-pal.org/ja/vision)**

## リソース

- [ドキュメント](https://producer-pal.org/ja/)
- [REST API](https://producer-pal.org/guide/rest-api)と[Producer Palの拡張](https://producer-pal.org/extending)
- [ビデオチュートリアル](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- [最新リリース](https://github.com/adamjmurray/producer-pal/releases)
- [Discordコミュニティ](https://discord.gg/rmU3DSzgwH)
- [フィードバックとサポート](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [ディスカッション](https://github.com/adamjmurray/producer-pal/discussions)
- [Issue](https://github.com/adamjmurray/producer-pal/issues)

## コントリビューション

リポジトリにスター⭐️を付けて、Producer
Palがより多くの人に見つかるよう手伝ってください！

コントリビュートしたい方は[CONTRIBUTING.md](../CONTRIBUTING.md)を参照してください。ソースからのビルドなどの技術的な詳細は[DEVELOPERS.md](../DEVELOPERS.md)にあります。

ドイツ語、スペイン語、フランス語、イタリア語、日本語のページは機械翻訳です。不自然な箇所があれば、[翻訳の改善](https://producer-pal.org/ja/support/translations)を参照してください。

### コントリビューター

作成者はAdam Murray（[@adamjmurray](https://github.com/adamjmurray)）です。

Producer Palに貢献してくださった皆さんに感謝します：

- Jeferson Araujo（[@jepharaujo](https://github.com/jepharaujo)）
- Diego（[@DailyDisco](https://github.com/DailyDisco)）
- [@egemenkaraokhiroba](https://github.com/egemenkaraokhiroba)
- Ilan Gitter（[@gitteri](https://github.com/gitteri)）
- Eike Haß（[@eike-hass](https://github.com/eike-hass)）
- Taylor Haun（[@taylorhaun](https://github.com/taylorhaun)）
- Guido Macchi（外部コントリビューター）
- Roman（[@romanr](https://github.com/romanr)）
- Bart Saunders（[@Trabz2020](https://github.com/Trabz2020)）
- Serhii（[@joyshmitz](https://github.com/joyshmitz)）
- [@sytham](https://github.com/sytham)
- Thomas Winckell（[@thomaswinckell](https://github.com/thomaswinckell)）
- Dominik
  Zeman（[@dominikzeman56-cloud](https://github.com/dominikzeman56-cloud)）

## オープンソース

Producer
Palは、[MIT License](../LICENSE)のもとで提供されるオープンソースソフトウェアです。つまり：

- 無料で使えます（サブスクリプション、ペイウォール、「プレミアム」機能はありません）
- ソースコードは公開されており、開発はGitHubで行われています
- ライセンス表示を残す限り、商用プロジェクトを含めて、フォーク、改変、再配布ができます
- Producer
  Palという名前は商標なので、フォークには独自の名前が必要です（[TRADEMARK.md](../TRADEMARK.md)を参照）

<!-- sourceHash: 79c697643d4d896d -->
