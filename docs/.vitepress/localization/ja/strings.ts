// Copyright (C) Producer Pal contributors
// SPDX-License-Identifier: MIT

import { type LocaleStrings } from "../locale-strings.ts";

// Machine-written. Needs a native speaker's review.
export const JAPANESE: LocaleStrings = {
  label: "日本語",
  lang: "ja",
  ogLocale: "ja_JP",
  languageLabel: "言語",
  extraMenuLabel: "その他のオプション",
  siteTitle: "Producer Pal — AI音楽制作のためのAbleton MCP",
  titleTemplate: ":title | Producer Pal — AI音楽制作のためのAbleton MCP",
  description:
    "オープンなAbleton MCPサーバー。Ableton Liveの最新機能に対応したAIです。Claude、Gemini、ChatGPT、ローカルモデルで使えます。",
  keywords:
    "Ableton MCP, Ableton AI, Ableton Live AI, AI音楽制作, Max for Live MCPサーバー, Claude Ableton, Gemini Ableton, ChatGPT Ableton, Ableton REST API",
  heroAnimation: {
    label:
      "アニメーション：入力したプロンプトで、Ableton Liveの全トラックにEQを追加し、クリップをアレンジメント全体にコピーし、フィルターのオートメーション付きのシンセを追加し、最後にノートの入ったクリップを作成します",
    mixPrompt: ["全トラックにEQをかけて、ドラムとベース以外はハイパスを入れて"],
    copyPrompt: [
      "シンセのクリップをBuild-upとBreakdown以外の全部にコピーして、",
      "ゆっくり動くLFOフィルターを追加して",
    ],
    serumPrompt: [
      "Serumのトラックを追加して、フィルターにオートメーションを書いて",
    ],
    writePrompts: [
      ["4つ打ちのビートを作って"],
      ["Aマイナーのベースラインを足して"],
      ["次はメロウなコードをお願い"],
      ["聴かせて"],
    ],
  },
  languageNote:
    "Producer Palとは、いますぐ日本語でチャットできます。AIは日本語を理解し、日本語で答えます。デバイスとチャットUIの表示は、いまのところ英語のみです。",
  languageSuggestion: "このページは日本語でもご覧いただけます。",
  closeLanguageSuggestion: "閉じる",
  translationNote: "このページは機械翻訳です。",
  translationNoteLink: "誤りを見つけたら、改善にご協力ください。",
  editPage: "このページを編集",
  englishOnly: "英語のみ",
  downloadMarkdown: "Markdownでダウンロード",
  playVideo: "動画を再生：:title",
  navLabels: {
    // Top nav and section titles
    Installation: "インストール",
    Vision: "ビジョン",
    Support: "サポート",
    Roadmap: "ロードマップ",
    Guide: "ガイド",
    Features: "機能",
    Integrations: "連携",
    "How It Works": "仕組み",
    // Installation
    "Use Your AI Subscription": "AIのサブスクリプションを使う",
    "Desktop Apps": "デスクトップアプリ",
    "CLI Coding Agents": "コマンドラインのコーディングエージェント",
    "Use API Keys": "APIキーを使う",
    "AI Routers": "AIルーター",
    "Provider API Keys": "プロバイダーのAPIキー",
    "Use a Local Model": "ローカルモデルを使う",
    "Built-in Chat UI": "内蔵のチャットUI",
    "Other Options": "その他のオプション",
    "Other MCP Clients": "その他のMCPクライアント",
    "Remote Access": "リモートアクセス",
    "Choose by Provider": "プロバイダーで選ぶ",
    "Multi / AI Routers": "複数 / AIルーター",
    Upgrading: "アップグレード",
    // Guide and integrations
    "Device Interface": "デバイスの画面",
    "Chat UI": "チャットUI",
    "Clip Automation": "クリップのオートメーション",
    "Full Plug-in Control": "プラグインのフルコントロール",
    "Context & Memory": "コンテキストとメモリ",
    "Customizing Skills": "Skillsのカスタマイズ",
    "Optimizing Cost & Context": "コストとコンテキストの最適化",
    "Tool Timeouts": "ツールのタイムアウト",
    Extending: "拡張",
    "Migration Guide": "移行ガイド",
    // Features and how it works
    "Tool Reference": "ツールリファレンス",
    "Usage Examples": "使用例",
    "MIDI Notation": "MIDI記法",
    Limitations: "制限事項",
    "Running Inside Live": "Liveの中で動く",
    "JSON Over Patch Cables": "パッチケーブルを流れるJSON",
    "More Than a Wrapper": "ラッパー以上のもの",
    "Why Not an Extension": "なぜ拡張機能ではないのか",
    // Support
    Troubleshooting: "トラブルシューティング",
    "Known Issues": "既知の問題",
    Translations: "翻訳",
  },
  theme: {
    outline: { label: "このページの内容" },
    docFooter: { prev: "前のページ", next: "次のページ" },
    darkModeSwitchLabel: "外観",
    lightModeSwitchTitle: "ライトテーマに切り替え",
    darkModeSwitchTitle: "ダークテーマに切り替え",
    sidebarMenuLabel: "メニュー",
    returnToTopLabel: "ページの先頭へ",
    langMenuLabel: "言語を変更",
    skipToContentLabel: "本文へスキップ",
    notFound: {
      title: "ページが見つかりません",
      quote: "このページは存在しないか、移動しました。",
      linkText: "ホームへ",
      linkLabel: "ホームへ",
    },
    footer: {
      message: "MITライセンスで公開しています。",
      copyright:
        '© <a href="https://adammurray.link">Adam Murray</a> と Producer Pal のコントリビューター',
    },
  },
  search: {
    button: { buttonText: "検索", buttonAriaLabel: "検索" },
    modal: {
      displayDetails: "詳細リストを表示",
      resetButtonTitle: "検索をリセット",
      backButtonTitle: "検索を閉じる",
      // The Japanese index holds only translated pages.
      noResultsText: "日本語のページに見つかりません：",
      footer: {
        selectText: "選択",
        selectKeyAriaLabel: "Enter",
        navigateText: "移動",
        navigateUpKeyAriaLabel: "上矢印",
        navigateDownKeyAriaLabel: "下矢印",
        closeText: "閉じる",
        closeKeyAriaLabel: "Escape",
      },
    },
  },
};
