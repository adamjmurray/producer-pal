---
description:
  "AIコーディングエージェントを使ってターミナルからAbleton Liveを操作。Claude
  Code、Codex CLI、Antigravity CLI、Mistral Vibe CLIを比較します。"
sourceHash: "1b196ecb6caa7b5b"
---

# コマンドラインのコーディングエージェント {#cli-coding-agents}

ターミナルの操作に慣れた人向けです。以下の各ガイドでは、CLIをMCPクライアントとして設定します。通常は`npx producer-pal`を使います。

Claude Code、Codex CLI、Antigravity
CLIでは、代わりにポータブルな[Agent Skill](/guide/skills)も使えます。これは[REST API](/guide/rest-api)を操作するので、MCPの設定は一切不要です。

| CLI                                    | 提供元    | 費用                            | 備考          |
| -------------------------------------- | --------- | ------------------------------- | ------------- |
| [Claude Code](./claude-code)           | Anthropic | サブスクリプション              | Claudeモデル  |
| [Codex CLI](./codex-cli)               | OpenAI    | サブスクリプション              | GPTモデル     |
| [Antigravity CLI](./antigravity-cli)   | Google    | サブスクリプション推奨          | Geminiモデル  |
| [Mistral Vibe CLI](./mistral-vibe-cli) | Mistral   | サブスクリプションまたはAPIキー | Mistralモデル |

## クイックスタート {#quick-start}

どのCLIも内部では同じ`npx producer-pal`コマンドを実行しますが、MCPの設定形式はツールごとに異なります（ツールによって`mcp add`コマンド、TOMLファイル、JSONファイルのいずれか）。お使いのCLIの正確な手順と設定は、上のリンク先の各ガイドを参照してください。受け付けるすべてのフラグと環境変数は[`npx producer-pal`リファレンス](/guide/npx-cli)にあります。

## MCPを使わない方法 {#or-skip-mcp}

[Agent Skill](/guide/skills)は、`~/.claude/skills/`、`~/.codex/skills/`、`~/.gemini/skills/`のいずれかに展開する1つのフォルダです。CLIごとの設定形式を覚える必要はありません。エージェントは小さなNodeスクリプトを実行し、そのスクリプトが[REST API](/guide/rest-api)を呼び出します。これにより、エージェントはリクエストごとに独自の[記法](/features/midi-notation)とツールセットを選べ、ほかのクライアントはそれぞれの設定をそのまま使えます。
