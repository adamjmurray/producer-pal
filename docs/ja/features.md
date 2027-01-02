---
title: 機能一覧：Ableton MCPサーバーProducer Pal
description:
  AIをAbleton Liveにもたらすインストール型のAbleton MCPサーバー、Producer
  Palの全機能一覧。トラック、MIDI/オーディオクリップ、デバイス、アレンジメントを扱う22個のツール。
sourceHash: "2db084ff72255704"
---

# 機能 {#features}

Producer
Palは、どんなAIでもLiveセットを読み取り、作成し、変更できるようにするAbleton
MCPサーバーです。やりたいことをAIに伝えると、AIは20個以上のツールを使ってトラック、クリップ、デバイス、アレンジメントを操作します。

[内蔵のチャットUI](/guide/chat-ui)、[Claude Desktop](/installation/claude-desktop)や[ChatGPT](/installation/chatgpt-app)などのデスクトップアプリ、CLIツール、ウェブアプリなど、ほぼどんなAIでも使えます。コーディングエージェントはMCPの代わりに持ち運びできる[Agent Skill](/guide/skills)を使えます。また[REST API](/guide/rest-api)は、AIを介さずに、同じツールを通常のHTTPで公開します。

[始める →](/installation)

## できること {#what-it-can-do}

- **トラックとミキシング**：MIDIトラック、オーディオトラック、リターントラックを追加し、ゲイン、パン、センド、ルーティング、モニタリング、ミュート/ソロ/アーム、名前、色を設定します。[トラックツール →](/features/tools#track-tools)
- **MIDIクリップ**：言語モデル向けに作られた[テキスト記法](#custom-music-notation)でノートを書き込み、編集します。ベロシティの範囲、確率、複雑なリズムに対応し、[トランスフォーム](#transforms)で形を変えられます。[クリップツール →](/features/tools#clip-tools)
- **オーディオクリップ**：サンプルを配置し、ゲイン、ピッチシフト、ワープ設定を指定し、範囲を調整して、タイムライン上に並べます。Producer
  Palはオーディオを扱えますが、聴くことはできません。[制限事項](/features/limitations)を参照してください。聴けるAIには[クリップの元ファイルを送る](/features/tools#sample-audio)ことができ、トラックに[PPal Analyzer](#ppal-analyzer)を置けば、ミキシングのアドバイスのために[音を測定](/features/tools#ppal-read-track)できます。[クリップツール →](/features/tools#clip-tools)
- **アレンジメント**：タイムライン上でクリップを配置、移動、分割、複製し、ロケーターを追加し、別バージョンを[テイクレーン](#take-lanes)に重ねます。[クリップツール →](/features/tools#clip-tools)
- **オートメーション**：クリップにミキサーやデバイスのパラメータのエンベロープを描きます。ランプ、ジャンプ、カーブに対応します。アレンジメントのクリップでは、制限付きで、クリップの範囲にトラックのオートメーションを書き込みます。[Remote Script](/guide/remote-script)が必要です。[クリップのオートメーション](/guide/automation)と[制限事項](/features/limitations)を参照してください。
- **セッションビュー**：シーンを作成し、再生中の内容を新しいシーンにキャプチャし、シーンごとにテンポと拍子記号を設定します。[シーンツール →](/features/tools#scene-tools)
- **デバイスとインストゥルメント**：Liveのネイティブのインストゥルメントやエフェクトを追加して操作し、サンプルからDrum
  RackやSimplerのインストゥルメントを作り、デバイスをラックに移動し、マクロのバリエーションを操作します。サードパーティのVST/AUプラグインは[フルコントロール](/guide/plugins)付きで追加でき、すべてのパラメータを操作できます（Remote
  ScriptとLive
  12.4以降が必要）。Liveにすでに読み込まれているプラグインにはマッピングの手順が必要です。[制限事項](/features/limitations)を参照してください。[デバイスツール →](/features/tools#device-tools)
- **ライブラリ**：名前やタグでLiveのブラウザーを検索し、カテゴリーの分類を閲覧し、基準となるサンプルとの類似度でサンプルを順位付けし、インストール済みのプラグインを一覧表示します（Live
  12.4以降）。Liveのブラウザーの場所に追加したフォルダーも検索対象です。[ライブラリ →](/features/tools#ppal-library)
- **再生**：セッションまたはアレンジメントの再生を開始、停止し、クリップやシーンを起動し、ループポイントを設定し、ロケーターにジャンプします。[再生 →](/features/tools#ppal-playback)
- **プロジェクト設定と概要**：すべてのトラックとシーンを1回の呼び出しで、トラックごとのクリップ数とともに読み取ります。テンポ、拍子記号、スケールを変更します。[Liveセットツール →](/features/tools#live-set-tools)
- **コンテキストとメモリ**：プロジェクトノート、全体の設定、作業中にAIが蓄積するメモリ。[コンテキストとメモリ →](/guide/context)

すべてのツールとその全パラメータ一覧：**[ツールリファレンス →](/features/tools)**

できないこと（オーディオの認識や生成、拍子記号の変更の把握、トラックのグループ化）：**[制限事項 →](/features/limitations)**

### PPal Analyzer {#ppal-analyzer}

Liveの再生中にトラックを測定するコンパニオンのオーディオエフェクトです。レベル、ステレオ幅、位相、周波数バランスを測ります。AIはその数値をミキシングのアドバイスに使い、追加する前に確認を求めます。デフォルトでは常にトラックの最後のデバイスに留まるため、ほかのすべてのデバイスを含めて測定します。[Read Track →](/features/tools#ppal-read-track)

## MIDI記法 {#custom-music-notation}

Producer
Palは、生のMIDIノートデータではなく、テキストベースの音楽記法をAIに与えて作曲させます。これにより、AIは「3小節目の2拍目」をクリップ内やアレンジメントのタイムライン上の正しい位置に変換できます。[Create Clip](/features/tools#ppal-create-clip)、[Update Clip](/features/tools#ppal-update-clip)、[Read Clip](/features/tools#ppal-read-clip)で使われます。

3つの記法があります。デフォルトはデバイスの設定で選び、クライアントは[リクエストごとに上書き](/guide/rest-api#per-request-notation)できます：

- **[`bar|beat`](/features/midi-notation#bar-beat)**：デフォルト。コンパクトで表現力があります。音高は名前（`C3`、`F#4`）、時間は`bar|beat`（`1|1`、`2|3`）、長さは音価（`n/4`、`n/8`）で表し、さらにベロシティの範囲、確率、小節のコピーにも対応します。
- **[MIDI JSON](/features/midi-notation#midi-json)**：ノートをコンパクトなJSON配列で表します。最も正確で、コーディングエージェントにとって生成と解析が最も簡単です。
- **[Stark](/features/midi-notation#stark)**：コード記号とイベントベースのドラム行を備えた、文字どおりで往復変換できる記法です。小規模なモデルやローカルモデルに向いています。

[記法ガイドの全文を読む →](/features/midi-notation)

## トランスフォーム {#transforms}

[Create Clip](/features/tools#ppal-create-clip)、[Update Clip](/features/tools#ppal-update-clip)、[Duplicate](/features/tools#ppal-duplicate)で、数式を使ってクリップに複雑な変更を加えます。トランスフォームはどの記法でも同じように動作します。複数のクリップを一度に更新または複製するときは、1つのトランスフォーム文字列がすべてのクリップ/コピーに適用されます。クリップごとに変化をつけるには、文字列の中で`clip.index`を使った計算や`clipseq()`を使います：

- **MIDIノートの変換**：ベロシティ、音高、タイミング、長さ、確率
- **オーディオクリップの変換**：ゲイン、ピッチシフト
- **シェイプ**：LFO波形（`sin`、`cos`、`tri`、`saw`、`square`）、ランプ、カーブ、任意の範囲でのランダム化、値の集合（例：コードの構成音）からの選択
- **コンテキスト変数**：式の中でノートの順番（`note.index`）やクリップのメタデータ（`clip.duration`、`clip.index`、`clip.position`）にアクセス
- **セレクター**：特定の音高範囲（例：`C3:`、`C3-C5:`）や時間範囲（例：`1|1-2|4:`）、またはその両方をどちらの順序でも（例：`C3 1|1-2|4:`や`1|1-2|4 C3:`）指定

[トランスフォームガイドの全文を読む →](/features/midi-notation#transforms)

## パス {#paths}

Liveセット内のすべてのものには、0から数える短いアドレスがあります：`t2`は3番目のトラック、`t2/s3`はクリップスロット、`s3`はシーン、`rt0`は最初のリターントラック、`mt`はメイントラック、`t1/d0`はデバイス、`t1/d0/pC1`はDrum
Rackのパッドです。読み取り結果はすべてのidの横にパスを示し、書き込み系のツールはパスを受け付けるので、AIは読み取ったばかりのものを改めて探さずに操作できます。

アレンジメントのクリップはタイムライン上の位置で指定します：`t0[5|1]`はトラック0の5小節目で再生されているクリップ（それより前に始まっていても）、`t0/l1[5|1]`はその2番目の[テイクレーン](#take-lanes)上のクリップです。位置は小節数の代わりにロケーター名で指定することもでき（`t0[loc:Chorus]`）、そのセクションを移動したあとも正しい位置を指します。

`+`は、作成や移動のために、まだ存在しない場所を表します：`t+`はトラック、`s+`はシーン、`rt+`はリターントラックを末尾に追加し、パスのより深い階層では`t0/d+`がデバイス、`t0/d0/c+`がラックのチェーン、`t0/l+`がテイクレーンを表します。

デバイスは種類で指定することもできます：`t0/inst`はトラックのインストゥルメント（位置を問わず）、`t0/afx0`
/ `t0/mfx0`は最初のオーディオエフェクト / MIDIエフェクトです。

## テイクレーン {#take-lanes}

Liveのテイクレーンは、アレンジメントのクリップの別バージョンを同じ位置に重ね、アクティブなテイクだけを再生します。そのため、タイムラインを散らかさずにバリエーションを聴き比べられます。

- レーンはパスの一部です：`t2/l0`は3番目のトラックの最初のテイクレーンです。ただの`t2`はメインレーンです。AIはレーン上にクリップを作成し、コピーを重ね、レーン間やトラック間でクリップを移動できます。
- 制限：Producer
  Palから作れるテイクレーンはトラックあたり最大10個で、LiveのAPIではテイクレーンのクリップを削除できません。表示するには、Liveでトラックヘッダーのテイクレーンの矢印を展開してください。

詳細は[ツールリファレンス](/features/tools#take-lanes)にあります。

## ネットワーク経由の操作 {#network-control}

[デバイスの設定を1つ](/installation/remote-access#local-networks)オンにすると、ローカルネットワーク上の別のコンピューターからAbleton
Liveを操作できます。完全なリモート操作には[ウェブトンネル](/installation/remote-access#web-tunnels)を使います。

## Small Model Mode {#small-model-mode}

能力の低いAIモデル向けに、簡略化した[スキル](#skills)を返し、ツールスキーマから高度なパラメータやツール（例：[Manage](/features/tools#ppal-manage)）を取り除いて、Producer
Palを適応させます。これは、[ローカルモデル](/installation/choose-local)を完全オフライン、無料、プライベートで実用的に使えるようにすることを目指した、継続中の研究開発です。有効にするには、[デバイスのSetupタブ](/guide/device#behavior)（MCPクライアントが受け取るデフォルト）、[チャットUI](/guide/chat-ui)の設定、または1つのMCPクライアントに対して[`--small-model-mode`フラグ](/guide/npx-cli#flags)を使います。1件のリクエストで[上書き](/guide/rest-api#per-request-small-model-mode)することもできます。また、会話のコストを最も大きく減らせる方法でもあります。トレードオフについては[最適化](/guide/optimizing#small-model-mode)を参照してください。

## ツールセットの選択 {#toolset}

すべてのツールを使う必要はありません。ツールを1つ外すと、そのスキーマ*と*、それを教える[スキル](#skills)の部分が省かれるので、ツールセットを絞るとどの会話も安くなります：`read-only`だけでスキーマとスキルが約65%減ります。Producer
Palの一部しか使わない場合や、短いツール一覧のほうがうまく動く[小規模/ローカルモデル](/installation/choose-local)を使っている場合は、やる価値があります。数値やほかの調整方法については[最適化](/guide/optimizing)を参照してください。

::: info ツールの数

Producer
Palには、デフォルトでオンになっている**22個のツール**があります。さらに2つが実験的な機能で、デフォルトではオフです：[Direct Live API](/features/tools#ppal-live-api)と[Subagent](#subagents)。チャットUIは24個すべてを数えるので、`22/24`と表示されます。ほかのAIアプリはオンになっているツールしか見えないので、22個、またはDirect
Live APIをオンにすると23個です。SubagentはチャットUIにしかありません。

:::

設定する場所はクライアントによって異なります：

- **[チャットUI](/guide/chat-ui#tools)**：Toolsタブで、会話ごと、[プリセット](/guide/chat-ui#presets)ごとに設定します。
- **[`npx producer-pal`](/guide/npx-cli#toolset)経由のMCPクライアント**：`--tools`と`--disable-tools`フラグ。`npx producer-pal@latest --list-tools`を実行すると、グループ名と、デバイスが現在提供しているツールが表示されます。
- **[Claude Desktop](/installation/claude-desktop)**：拡張機能の**Tools**と**Disable
  tools**の設定。
- **[REST API](/guide/rest-api#per-request-toolset)**：リクエストごとの`x-producer-pal-disabled-tools`ヘッダー。[Agent Skill](/guide/skills)の`--disable-tools`フラグが送るのもこれです。

これらはすべてクライアントごとの設定なので、1つのクライアントのツールセットを絞っても、チャットUIやほかのものには影響しません。一緒に送られる[記法とSmall Model Modeのヘッダー](/guide/rest-api#per-request-settings)も同様です。上記のどのクライアントも`ppal-connect`は残します。AIが接続してスキルを受け取るためのツールだからです。これを外せるのは生のヘッダーだけです。

## サブエージェント {#subagents}

[チャットUI](/guide/chat-ui#subagents)では、AIが独立したタスクを、同じLiveセットで作業する入れ子のアシスタントに任せられます：トラックのアレンジメントを計画し、各パートを委任して結果を確認する、といった使い方です。互いに独立したタスクは並行して実行され、サブエージェントは新しいものに置き換えずに、続きの作業を任せることもできます。

狙いは速度だけでなく、コストとコンテキストにもあります：作業役の記録はメインの会話に入らず、最終的な回答だけが入ります。また、各作業役は、指示を出すアシスタントより安いモデルと狭いツールセットで動かせます。その組み合わせのためにあるのが[プリセット](/guide/chat-ui#presets)です：プロバイダー、モデル、ツールセット、記法をまとめて名前を付けたもので、そのうち1つをサブエージェントの実行用に指定します。これは実験的な機能で、デフォルトではオフです。

[サブエージェントを設定する →](/guide/chat-ui#subagents)

## スキル {#skills}

[Connectツール](/features/tools#ppal-connect)は、Producer
Palの[記法](/features/midi-notation)、[トランスフォーム](/features/midi-notation#transforms)、デバイスのパス、その他の決まりごとの使い方をAIに教えるスキルセットを返します。外部のMCPクライアントには`ppal-connect`の結果として送られ、内蔵の[チャットUI](/guide/chat-ui)ではすべての会話で使われます。

実際の文章は、有効な[記法](/features/midi-notation)、[Small Model Mode](#small-model-mode)、どの[ツール](#toolset)がオンか、[Remote Script](/guide/remote-script)が動いているか、[サンプルオーディオ](/features/tools#sample-audio)がオンかによって変わるため、ここには載せません：

- **読む**：チャットUIの[Skillsタブ](/guide/context#skills) →
  **Preview**で読めます。任意の記法とモデルサイズについて、独自の上書きを反映したドキュメント全体が組み立てられます。★は現在の設定で使われる組み合わせを示し、サイズ表示で会話ごとのコストがわかります。
- **変更する**：どの断片も上書きや削除ができます。[スキルのカスタマイズ](/guide/customizing-skills)を参照してください。
- **ソースを見る**：GitHubの[`src/skills/`](https://github.com/adamjmurray/producer-pal/tree/main/src/skills)で見られます。

### Agent Skill（コーディングエージェント向け） {#agent-skill}

上のスキルとは別物です：[**Agent Skill**](/guide/skills)は、Claude Code、Codex
CLI、Antigravity CLIが共通で使う、持ち運びできる`SKILL.md`の規約です。Producer
Palにも1つ付属しています：[REST API](/guide/rest-api)を操作する、置くだけで使えるフォルダーで、コーディングエージェントはMCPクライアントなしでAbleton
Liveを操作できます。

中身はガイダンスのコピーではなく、薄い起動用のものにとどめています：エージェントに最初に[`ppal-connect`](/features/tools#ppal-connect)を呼ぶよう指示し、それが上で説明したのと同じスキルセットを返します。新しいツールやスキルの更新はその応答に自動で反映されるので、`SKILL.md`を変更する必要はありません。

[Agent Skillを設定する →](/guide/skills)
