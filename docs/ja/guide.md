---
title: はじめに
description:
  Ableton LiveでAI音楽制作を行うAbleton MCPサーバー、Producer
  Palを始めましょう。インストールしてAIと接続するためのクイックガイドです。
sourceHash: "0d964289a5ff629d"
---

# はじめに {#getting-started}

Producer Palは、Ableton
MCPサーバーであり、[REST API](/guide/rest-api)であり、持ち運べる[Agent Skill](/guide/skills)でもあります。同じMax
for Liveデバイスを3通りの方法で使えます。

## インストール {#installation}

使いたいAIプラットフォーム別の詳しいインストール手順は、[インストールガイド](/installation)を参照してください。

AIを用意する3つの方法：

- **[AIのサブスクリプション](/installation#option-1-use-your-subscription)** -
  Claude、ChatGPT、Gemini、Mistralにすでにお金を払っていますか？そのデスクトップアプリか[コマンドラインのコーディングエージェント](/installation#command-line)を使えます。使用量はプランの上限に含まれます
- **[従量課金のAPIキー](/installation#option-2-use-api-keys)** -
  内蔵のチャットUIで、OpenRouterのようなAIルーターや自分のAPIキーを通して、ほぼどんなAIモデルでも試せます
- **[ローカルモデル](/installation#option-3-use-a-local-model)** -
  Unsloth、Ollama、Bionic / LM
  Studioを使えば、無料かつオフラインで使えます（高性能なコンピューターが必要です）

AIが不要な方法：

- **[Agent Skill](/guide/skills)** - Claude Code、Codex CLI、Antigravity
  CLIにフォルダーを置くだけで、MCPの設定は不要です
- **[REST API](/guide/rest-api)** -
  普通のHTTPでLiveをスクリプトから操作できます。AIは不要です

MCP対応のクライアントをすでにお持ちですか？`npx producer-pal`で接続できます（[セットアップ](/installation/other-mcp)、[CLIリファレンス](/guide/npx-cli)）

## クイックスタート {#quick-start}

インストール後：

1. プロジェクトを開いた状態でAbleton Liveを起動する
2. Producer PalのMax for
   LiveデバイスをMIDIトラックに読み込む（[最新版をダウンロード](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)）
3. [Remote Script](/guide/remote-script)をインストールする：デバイスの **Finish
   installation…** をクリックしてチャットUIのInstallationタブを開き、そこで
   **Install** をクリックしてLiveを再起動し、**環境設定 → Link, Tempo & MIDI**
   で **コントロールサーフェス** を **Producer Pal**
   に設定します。これはすべての人におすすめです。クリップのオートメーション、取り消しとやり直し、プラグインの読み込みが使えるようになります。
4. AIのインターフェースでProducer Palに接続する
5. 「connect to ableton」と話しかける
6. 簡単な指示を試す：
   - 「What's in my project?」
   - 「Create a new MIDI track called Bass」
   - 「Change the tempo to 108 BPM」

代わりに[Agent Skill](/guide/skills)を使う場合は、手順4と5はそのブートストラップが処理します。[REST API](/guide/rest-api)を直接使う場合は、自動で接続してくれるものがないため、モデルが関わるときは最初に`ppal-connect`を呼び出してください。スキルと[コンテキスト](/guide/context)を返すのがこのツールだからです。単純なスクリプトなら、ほかのツールをすぐに呼び出せます。

## ユーザーインターフェース {#user-interface}

- [デバイスのインターフェース](/guide/device) - Max for Liveデバイスのタブと設定
- [チャットUI](/guide/chat-ui) -
  ウェブブラウザで使う内蔵のチャットインターフェース
- [コンテキストとメモリー](/guide/context) -
  プロジェクトや好みをAIに教え、AIが自分について何を覚えているかを確認する

## 次のステップ {#next-steps}

- 詳しい例とヒントは[使用例](/features/examples)をご覧ください
- [機能一覧](/features)で、Producer Palでできることをすべて確認しましょう
- [コストとコンテキストの最適化](/guide/optimizing)で、会話ごとのコストを減らしましょう
- [デモ動画](/#demos)と[動画チュートリアル](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)を見ましょう
- 今後の予定は[ロードマップ](/roadmap)で確認できます

## お困りですか？ {#need-help}

- ヘルプやバグ報告などは[サポートページ](/support)をご覧ください
