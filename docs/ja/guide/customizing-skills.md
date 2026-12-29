---
title: スキルのカスタマイズ
description:
  Producer Palの組み込みスキル（AIにAbleton
  Liveでの音楽制作を教える指示）を上書きしたり削ったりできます。トークンを節約したり、ワークフローに合わせたりできます。
sourceHash: "f1fab31dc75a8452"
---

# スキルのカスタマイズ {#customizing-skills}

**Producer Pal
Skills**は、AIが接続時に受け取る指示です。ノートの書き方、クリップの編集、インストゥルメントの構築、ライブラリの検索、Ableton
Liveでの作業方法を教えます。外部のMCPクライアント（Claude
Desktopなど）には`ppal-connect`の結果として送られ、組み込みの[チャットUI](/guide/chat-ui)ではすべての会話で使われます。

::: warning Agent Skillとは別物

ここでは「スキル」と呼ばれるものが2つあります。このページで扱う**Producer Pal
Skills**は、モデルが接続した後に送られる指示です。[**Agent Skill**](/guide/skills)は、そもそもどう接続するかをコーディングエージェントに教える統合パッケージです。以下のスキルをカスタマイズすると、Agent
Skillを使うエージェントも含め、すべてのクライアントが教わる内容が変わります。

:::

スキルはどの部分でも上書きできます。また、スキルのどの部分も会話のたびにトークンを消費するので、使わない部分は削りましょう。削減は手段の1つです。[最適化](/guide/optimizing)ではすべての手段を取り上げ、どれが最も効果的かを説明しています。

## スキルの組み立て方 {#how-skills-are-assembled}

スキルは名前付きの**フラグメント**から構成されます。「**Full skills
(standard)**」ドキュメントは`@include`ディレクティブを読む順に並べたリストにすぎず、1セクションにつき1行です：

```
@include "./transforms-core.md"

@include "./library.md"

@include "./devices.md"
```

各フラグメントは個別に上書きでき、完全に無効にすることもできます。上書きすると、あなたのバージョンが組み込み版に置き換わります。上書き*しない*フラグメントはすべて、リリースごとに改善されるProducer
Palの組み込み版に追従し続けます。

フラグメントは実際の作業内容に沿って分かれているので、使わない領域を丸ごと外せます：

| フラグメント                                     | 教える内容                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`                                       | 標準のスキルドキュメント：以下の`@include`行のリスト                                                                                  |
| `basic`                                          | 小型モデルモードで使われる、ずっと短いドキュメント                                                                                    |
| `time-and-values`                                | 拍、音価、bar\|beat位置、クリップの長さ、音名（C3=60）                                                                                |
| `transforms-core`                                | ノートの選択と、その値の設定                                                                                                          |
| `transforms-editing`                             | すでにノートがあるクリップの編集：`notes`のマージ方法、`preTransforms`、`quantizeGrid`（update-clipのみ）                             |
| `transforms-expressions`                         | トランスフォームの変数、数学関数、スウィングとクオンタイズ                                                                            |
| `transforms-generative`                          | ratchet/repeat/split/merge、およびクリップ全体で値を変調する波形                                                                      |
| `transforms-basic`                               | `preTransforms`によるクリップへのマージとノートのクリア。小型モデルモードではトランスフォームガイド全体                               |
| `library`                                        | ライブラリ検索結果の使い方：タグのヒットをファイルのフォルダーと照らし合わせて確認し、結果をクリップやSimplerに読み込む               |
| `devices`                                        | デバイスパス、VST/AUの制限、[フルコントロール](/guide/plugins)で追加したプラグイン                                                    |
| `plugins-and-max-devices`                        | VST/AUプラグイン、Max for Liveデバイス、プリセットの読み込み。Producer Palの[Remote Script](/guide/remote-script)の実行中のみ送信     |
| `devices-write`                                  | 書き込み時のパラメーター値のスナップ、SimplerとDrum Rackのインストゥルメントの構築、サンプルの読み込み、CC ControlによるMIDI CCの操作 |
| `specialized-devices`                            | 特定のネイティブデバイス（Drift、Wavetable、EQ Eight…）が公開する追加のコントロール                                                   |
| `clip-listening`                                 | クリップを聴くべきとき、PPal Listenerやコードで測定すべきとき。[サンプルオーディオ](/features/tools#sample-audio)がオンのときのみ送信 |
| `mix-listening`                                  | ミキシングのアドバイスのためにPPal Listenerでトラックを測定。Producer Palの[Remote Script](/guide/remote-script)の実行中のみ送信      |
| `arrangement`                                    | アレンジメントでの位置の意味：曲の拍子とクリップの拍子の違い                                                                          |
| `arrangement-write`                              | アレンジメントのタイムライン上でのクリップの移動と分割、テイクレーン                                                                  |
| `arrangement-basic`                              | 小型モデルモードでの、テイクレーンとは何か、パスでどう指定するか                                                                      |
| `automation`                                     | クリップのオートメーションエンベロープの読み取り。Producer Palの[Remote Script](/guide/remote-script)の実行中のみ送信                 |
| `automation-write`                               | クリップのオートメーションエンベロープの書き込みと、オーディオクリップの新規トラックへの変換。Remote Scriptについての条件は同じ       |
| `object-paths` / `object-paths-basic`            | パスによるトラックとシーンの指定：`t0`、`s0`、`rt0`、`mt`、作成のための`+`表記、口にした番号がどれに対応するか                        |
| `working-with-live`                              | セッションとアレンジメントの使い分け、再生、音楽制作全般のアドバイス                                                                  |
| `context-standard` / `context-basic`             | [コンテキストとメモリー](/guide/context)：プロジェクト、グローバル、メモリーの各レイヤー                                              |
| `history`                                        | Manageツールでの取り消しとやり直し：1ステップとは何か、取り消す内容を伝えること、ユーザーが編集した可能性があれば先に確認すること     |
| `getting-help`                                   | リクエストがProducer Palの対応範囲外のときに伝える内容                                                                                |
| `getting-help-basic`                             | 小型モデルモードで、はっきり伝えておくべきオーディオの制限                                                                            |
| `barbeat-standard` / `barbeat-basic`             | bar\|beatノート記法のガイド（デフォルトの記法）                                                                                       |
| `barbeat-standard-write` / `barbeat-basic-write` | ノートの*書き込み*にだけ使うbar\|beatの構文：繰り返し、括弧、小節のコピー、例                                                         |
| `stark-standard` / `stark-basic`                 | starkノート記法のガイド                                                                                                               |
| `stark-standard-write` / `stark-basic-write`     | starkのコードシンボル（`Am`、`G7`、`Ebm7`）。入力専用で、読み返しではそのままのノートが返るため                                       |
| `midi-json`                                      | midi-jsonノート記法のガイド                                                                                                           |

::: warning 2.1.0でフラグメント名が変更

`core-*`フラグメント（`core-transforms`、`core-devices`、`core-context-standard`、…）は上記のリストに分け直され、`midi-json-standard`
/
`midi-json-basic`は1つの`midi-json`にまとめられました。これらをカスタマイズしていた場合、`~/.producer-pal/skills/`内のそのファイルはもう使われません。Producer
PalはSkillsの**Preview**ビューとMaxウィンドウで警告を出します。変更内容を、現在その内容を扱っている新しいフラグメントにコピーし、古いファイルを削除してください。

記法ガイドも2つに分かれました。上記の`-write`フラグメントは、`barbeat-standard`、`barbeat-basic`、`stark-standard`、`stark-basic`から切り出されたものです。これらの上書きは引き続き読み込まれますが、現在は別に提供されている書き込み用の内容のコピーを含んでいるため、モデルはそれを2回読むことになります。Producer
Palは**Preview**ビューに加えて、Skillsエディターのそのフラグメント自体でもこれを指摘します。上書きから重複したセクションを削除するか、その`-write`フラグメントも上書きしてください。

:::

## フラグメントの編集 {#editing-fragments}

**チャットUIでは**：[コンテキストエディター](/guide/context)（ヘッダーの**Context**ボタン）を開き、**Skills**タブに切り替えます。ドロップダウンからフラグメントを選びます。フラグメントはファイル名（`devices.md`）、つまり`@include`行で使われる名前で表示され、その横にフラグメントのタイトルと説明が並びます。開くとProducer
Palのデフォルトが表示され、入力するとそのデフォルトから自分用の上書きが作られ、入力に合わせて自動保存されます。ゴミ箱ボタンはフラグメントをリセットし、上書きを削除します。ドロップダウンの横にある**Include**チェックボックスで、フラグメントをスキルから完全に外せます。ドロップダウンでは、✕は無効にしたフラグメント、✎はカスタマイズしたフラグメント、⚠はフォークした後に組み込み版が変わったフラグメントを示します。**Preview**は、完全に組み立てられたスキルをAIが受け取るとおりに表示します。スクリーンショットは[コンテキストとメモリー](/guide/context#skills)を参照してください。

**ディスク上では**：上書きは`~/.producer-pal/skills/`内のプレーンなMarkdownファイルで、フラグメントにちなんだ名前（`devices.md`、`standard.md`、…）が付きます。ファイルがあること自体が上書きであり、リセットするにはファイルを削除します。フラグメントを無効にするには、そのファイルのフロントマターに`enabled: false`の行を入れます。そのため、上書きのない無効なフラグメントは、次の内容だけのファイルになります：

```
---
enabled: false
---
```

どのエディターでも編集できます。チャットUIと外部MCPクライアントは、次の会話から変更を反映します。

### `@include`ディレクティブ {#the-include-directive}

**Full skills**ドキュメントでは、次のような行：

```
@include "./devices.md"
```

が、そのフラグメント（上書きがあればそれ、なければ組み込み版）に置き換えられます。いくつかのルールがあります：

- 名前の中の`{notation}`は有効な記法に置き換えられます。例えば`@include "./{notation}-standard.md"`は、デフォルトでは`barbeat-standard.md`に解決されます。
- **インクルードは入れ子にできません**。Full
  skillsドキュメントだけがフラグメントをインクルードでき、フラグメント内の`@include`は警告付きでスキップされます。これにより「この行を消せば、これだけトークンが節約できる」が正確に保たれます。1行は常にちょうど1つのフラグメントです。
- 存在しないフラグメントを指定したインクルードは何にも解決されませんが、警告が出るので、タイプミス（またはアップデートによるフラグメント名の変更）でスキルが知らないうちに短くなることはありません。
- 自分のファイルもインクルードできます：`my-style.md`を`~/.producer-pal/skills/`に置き、Full
  skillsドキュメントに`@include "./my-style.md"`を追加します。
- サブフォルダーも使えます：`~/.producer-pal/skills/drums/backbeat.md`にあるファイルは`@include "./drums/backbeat.md"`としてインクルードされます。
- 名前はスキルフォルダー内に限られるため、`..`、`~`、先頭の`/`で参照がフォルダーの外に出ることはできません。

## 不要なスキルの削減 {#trimming-skills-you-don-t-need}

::: tip ツールを無効にすればスキルもすでに削減される

フラグメントはツールの区切りに沿って分かれているため、ツールをオフにすると、それを教えるフラグメントが自動的に外れます。オフにした場所は問いません：[チャットUI](/guide/chat-ui#tools)のToolsタブ（プリセットごと、サブエージェントごと）でも、外部MCPクライアントに設定したツールリストでも同じです。ライブラリ検索をオフにすれば、その会話のスキルからライブラリガイドがなくなります。方向も考慮されます：クリップを読めても作成や更新ができない会話では、bar\|beatのノート形式は残り、ノートの書き込みにだけ使う構文は外れます。ツールは残したまま外したい領域には、以下の手動の削減を使ってください。

:::

Producer
Palのある領域をまったく使わないなら、そのガイダンスを外しましょう：Skillsタブでそのフラグメントを選び、**Include**のチェックを外します。残したものはすべて組み込み版に追従し続けます。また、フラグメントを無効にしても書いた上書きは保持されるので、もう一度チェックを入れれば元に戻ります。

| 次のことをまったくしないなら…                                        | 無効にするもの                                                                                                                               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| ラチェット、エコー、波形による変調を使う                             | `transforms-generative`                                                                                                                      |
| クリップにすでにあるノートを編集、削除、クリアする                   | `transforms-editing`                                                                                                                         |
| ノートの値にスウィング、クオンタイズ、数式を使う                     | `transforms-expressions`**と**`transforms-generative`                                                                                        |
| トランスフォームでノートやオーディオのパラメーターを編集する         | `transforms-core`**と**ほかの`transforms-`フラグメント。この領域はまとめて外す                                                               |
| AIでLiveのライブラリを検索する                                       | `library`                                                                                                                                    |
| AIでDrift、Wavetable、EQ Eight…を編集する                            | `specialized-devices`                                                                                                                        |
| AIでSimplerやDrum Rackのインストゥルメントを構築する                 | `devices-write`                                                                                                                              |
| そもそもAIでデバイスを操作する                                       | `devices`、`devices-write`、`plugins-and-max-devices`**と**`specialized-devices`                                                             |
| AIにアレンジメントでクリップを移動させたり、テイクを録音させたりする | `arrangement-write`                                                                                                                          |
| AIとアレンジメントビューで作業する                                   | `arrangement`**と**`arrangement-write`                                                                                                       |
| プロジェクト/グローバルのコンテキストやメモリーを使う                | `context-standard`                                                                                                                           |
| 新しいMIDIノートを頼む（ただし読み返しは必要）                       | 使っている記法とモードの書き込み用の半分（例：`barbeat-standard-write`、`stark-basic-write`）。midi-jsonは両方向で同じ形式なので、これはない |
| MIDIノートの書き込みや編集をする                                     | 使っている記法のガイド。書き込み用の半分も含む（例：`barbeat-standard`**と**`barbeat-standard-write`）                                       |

同じ削減は手動でもできます：「**Full skills
(standard)**」フラグメントを上書きし、フラグメントの`@include`行を削除します。セクションの並べ替えや独自セクションの追加もしたい場合はこの方法を使います。また、Full
skillsドキュメント自体を削るにはこの方法しかありません。これらには**Include**チェックボックスがありません。無効にするとAIにスキルがまったくなくなってしまうためです。

::: warning 別のフラグメントを必要とするフラグメントもある

一部のフラグメントは、構文が別の場所にある語彙を教えます。ほかのトランスフォームガイドはすべて`transforms-core`を土台にしています。これなしで`transforms-generative`を残すと、AIは`ratchet()`や波形は知っていてもトランスフォームの形を知らないことになり、すべて外すよりも悪い結果になります。同様に、`devices-write`、`plugins-and-max-devices`、`specialized-devices`はすべて`devices`の内側にあり、`arrangement-write`は`arrangement`の、`automation-write`は`automation`の内側にあります。各記法の書き込み用の半分も、それぞれのガイドの内側にあります：`barbeat-standard-write`は`barbeat-standard`の、`stark-basic-write`は`stark-basic`の内側、といった具合です。上の表の行が最も限定的なものから順に並び、どのフラグメントをまとめて扱うかを示しているのはこのためです。

`time-and-values`はこの中で最も範囲が広く、ほかのすべてが使う単位と、オクターブの表記規則（C3 =
MIDI
60）を定義しています。bar|beatガイド、`transforms-core`、`devices`、`working-with-live`はすべてこれに依存しているので、オンのままにしておくのが最善です。

ほかのフラグメントが必要とするフラグメントを外してしまった場合は、Producer
Palが知らせます：Skillsの**Preview**ビューに警告が表示され、Maxウィンドウにも表示されます。

:::

::: tip 結果を確認する

編集後は、Skillsタブの**Preview**ビューで組み立てられたドキュメントを確認し、変更を反映させるために新しい会話を始めてください。プレビューのデフォルトは**Enabled
tools
only**で、これはチャットが受け取る、ツールに応じて絞り込まれた表示です。チェックを外すと完全なドキュメントが表示されます。これは、すべてのツールがオンの外部MCPクライアントが受け取るものです。

:::

::: warning Full skillsドキュメントの上書きで固定されるもの

`standard`を上書きすると、*リスト自体*があなたのコピーの時点で固定されます：将来のリリースで新しいフラグメントが追加されても、リセットするか再フォークするまで、あなたのドキュメントには含まれません。引き続き`@include`しているフラグメントは影響を受けず、最新の組み込み版に解決され続けます。セクションの*内容*を変えたいなら、Full
skillsドキュメントではなくそのフラグメントを上書きしてください。

:::

::: details 小型モデルモード

小型モデルモードは`basic`ドキュメントを使います。これはすでに大幅に削られており、記法ガイドとその書き込み用の半分、`object-paths-basic`、`transforms-basic`、`arrangement-basic`、コンテキストのフラグメント、`getting-help-basic`をインクルードし、一般的なルールの短いリストを直接書き込んでいます。カスタマイズするには、同じ方法で`basic`（または記法、オブジェクトパス、トランスフォーム、アレンジメント、コンテキスト、getting-helpの`*-basic`フラグメント）を上書きします。

:::
