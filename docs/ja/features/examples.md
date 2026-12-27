---
title: 使用例：AIでAbleton Liveを操作するプロンプト
description:
  Producer
  Palへの話しかけ方。Liveセットの確認、トラックの作成、MIDIの編集、アレンジ、サンプルの活用のためのプロンプト例です。
sourceHash: "020f106823db6b1f"
---

# 使用例 {#usage-examples}

Producer
Palは、すでに作業中のLiveセットのためのアシスタントです。MIDIを一から書くこともできますが、それはできることのごく一部にすぎません。Liveセットを読み取り、トラックやデバイスをセットアップし、すでにあるものを編集し、クリップをアレンジし、サンプルを探すこともできます。

[Producer Palをインストール](/installation)したら、次のように話しかけてみてください。

## まずはここから {#start-here}

### Ableton Liveに接続する {#connect-to-ableton}

次のようにチャットを始めます。

> connect to ableton

Ableton LiveやProducer PalのMax for
Liveデバイスが動いていない場合は、AIがそう伝えます。起動したら「try
again」と言うか、新しい会話を始めてください。

### できることを確認する {#see-what-it-can-do}

AI自身に説明してもらいましょう。

> what are all the things you can do with your Ableton Live tools?

### Liveセットを見て回る {#look-around-your-set}

ここでは何も生成しません。Producer Palが読み取るだけです。

> what's in my Live Set?

> what devices are on the bass track, and how are they set?

> which clips are in scene 3?

### AIにProducer Palをセットアップしてもらう {#let-the-ai-set-up-producer-pal}

`npx producer-pal`またはClaude
Desktopの拡張機能で接続している場合は、AIが[Remote Script](/guide/remote-script)をインストールしてくれます。

> connect to ableton and set up Producer Pal for me

AIはLiveセットにデバイスを追加する前に確認を求めます。その後、Liveを再起動し、コントロールサーフェスとして**Producer
Pal**を選択する必要があります。[Remote Script](/guide/remote-script#install-by-asking-the-ai)を参照してください。

## プロジェクトコンテキストを設定する {#set-up-project-context}

これは最も効果が大きく、そして最も省略されがちな作業です。Producer
Palは[3つの層](/guide/context)で物事を記憶します。**プロジェクトコンテキスト**（このLiveセットが何か）、**グローバルコンテキスト**（いつも望むこと）、そして**メモリー**（AIがあなたについて学んだこと）です。2つのコンテキストは毎回の会話で送られ、メモリーはその索引が送られます。AIは関係があるときにメモリーの全文を読みます。そのため、AIは質問しなくても最初からプロジェクトを把握しています。

[コンテキストエディター](/guide/context#the-context-editor)で手で書くこともできますし、AIに伝えるだけでもかまいません。

> save this to the project context: this track is a 140bpm neurofunk tune in F
> minor. "Reese" is the main bass track and its patch should never be
> retriggered mid-phrase. Keep the intro sparse.

> add to the project context: the arrangement is intro (1-16), drop (17-48),
> breakdown (49-64)

プロジェクトコンテキストはLiveセットと一緒に持ち運ばれます。デバイスの中に保存されるので、明日プロジェクトを開き直してもそこにあります。

自分が作るすべての曲に当てはまることには、代わりにグローバルコンテキストを使います。

> remember globally: I work in 4-bar loops, I hate hard-quantized hi-hats, and I
> never want you to touch my master chain

そして数日後、新しい会話で次のように聞きます。

> what do you know about this project?

::: tip プロジェクトとグローバル

「この曲ではキックは4つ打ちのまま」はプロジェクトコンテキストです。「いつもAマイナーで作業する」はグローバルです。次のLiveセットでも使いたいなら、それはグローバルです。

:::

AIはあなたの好みを把握するにつれて、自分から[メモリー](/guide/context#memory)の項目を書き込みます。頼んで書いてもらうこともできます。

> remember that I like my snares layered with a clap about 10ms late

## トラックとデバイスを組み立てる {#build-tracks-and-devices}

会話しながらシグナルチェーンを組み立てます。

> create a MIDI track called "Synth Lead"

> add a Wavetable instrument to it

> set the filter cutoff to 800 Hz and add an Echo after it

> mute that track and set its color to purple

Producer
PalはLiveのネイティブデバイスを把握しており、Drift、Wavetable、Simpler、Meld、Compressor、EQ
Eight、Hybrid Reverb、Roar、Spectral
Resonatorには[デバイス固有のコントロール](/features/tools#ppal-update-device)も備えています。

## サンプルを活用する {#work-with-samples}

ライブラリのオーディオを探して使います。

> show me available drum samples

> find me a rhodes loop

> create an audio clip using that kick sample on the Drums track

> pitch shift it up 5 semitones and loop it

## すでにあるものを編集する {#edit-what-you-already-have}

ほとんどの作業はパートの生成ではありません。すでにあるパートの手直しです。以下はすべて既存のMIDIに対して、[トランスフォーム](/features/midi-notation#transforms)を使って動作します。

**フィールとタイミング**：

> add swing to the closed hats

> that's a little too much, lower the amount of swing

> quantize the hats to the 16th note grid, but leave the kick alone

**ダイナミクス**：

> add a crescendo to the hats in the last two beats of the last bar

> slightly randomize the snare velocities

> apply a velocity LFO to the hats

**アーティキュレーション**：

> cut all the note durations in half

> apply legato to the melody

これらはどのMIDIクリップ（ドラム、メロディ、コード）にも使え、ピッチや時間範囲でノートを指定できます。

## オートメーションを書く {#automate}

[Remote Script](/guide/remote-script)が必要です。オートメーションの書き込みにはLive
12.4以降が必要です。詳しくは[クリップのオートメーション](/guide/automation)を参照してください。

> fade the volume of the pad clip in over the first four bars

> sweep the Auto Filter's frequency on the bass clip up across all eight bars

> read the automation on the clip in track 2, scene 1

## 取り消しとやり直し {#undo-and-redo}

[Remote Script](/guide/remote-script)が必要です。ほぼすべてのリクエストは、Liveでは1回の取り消しステップになります（[いくつかは2回](/support/known-issues#undo-redo-behavior)）。

> undo that

> undo the last three things you did

> actually, redo it

Liveの履歴にはあなた自身の編集も含まれるので、取り消しによってあなたが行った操作が元に戻ることがあります。

## オーディオをMIDIに変換する {#turn-audio-into-midi}

[Remote Script](/guide/remote-script)が必要です。Liveがノートを検出し、新しいMIDIトラックに配置します。

> convert the drum loop to MIDI

> turn the vocal clip into a melody on a new MIDI track

> convert the chord sample on track 3 to harmony

## アレンジする {#arrange}

アレンジメントビューで曲の構成を組み立てます。

> copy the session drum loop to the arrangement at bar 17 and repeat it to bar
> 48

> duplicate that clip to bar 13

> split the clip at bar 9

> add a locator called "drop" at bar 17

Producer
Palはセッションビューとアレンジメントビューの両方で動作します。ジャムやアイデア出しにはセッションビューを使い、曲の構成にはアレンジメントビューに移るか、好みに応じて最初からアレンジメントビューで始めてください。

## パートを生成する {#generate-parts}

AIにMIDIを書いてほしいときは、具体的に伝えてください。欲しいものをうまく説明するほど、良い結果が得られます。

> in the chords track, generate a 4-chord progression of whole notes

> generate a bassline to go along with that chord progression

> I like that, make some variations

> it's pretty repetitive, can you add some drum fills on the last few beats?

Liveセットにスケールとキーを設定しておくと、Producer
Palはコード、ベース、メロディを生成するときにそれに従います。使うスケールを直接伝えてもかまいません。

### メロディの展開 {#melodic-development}

スケールに沿ったトランスポーズで、シンプルなアイデアからバリエーションを作ります。

> extend the 2-bar melody into an 8-bar melody by copying the bars so each
> repetition can be edited independently

> in the 3rd and 4th bar, raise the pitches by one scale step. In the 5th and
> 6th, raise by three scale steps, and raise the final repetition by four scale
> steps

これにより、繰り返しごとにスケールを上っていくメロディができます。フレーズに緊張感と起伏を生むよくある手法です。

### 1つのインストゥルメントに複数のパターンを重ねる {#layering-multiple-patterns-on-one-instrument}

複数のMIDIトラックを同じインストゥルメントにルーティングして、複雑なパターンやポリリズムのパターンを作れます。

- **ドラムのレイヤー**：キックのパターンを作り、「layer another track onto the
  drums」と言ってそこにスネアを加え、さらにハイハット用のレイヤーを追加します。異なるクリップの組み合わせを再生して、変化のあるアレンジにできます。
- **ポリリズム**：3小節のパターンを作り、そこに別のトラックを重ねて、新しいトラックに4小節のクリップを頼みます。2つは12小節ごとに位相がずれて一巡します。

## 作り込んだLiveセットで作業する {#work-in-a-full-set}

すでに多くの要素があるLiveセットでは、新しいパートをどこに置くか、何に手を付けないかを伝えてください。

### ステムを軸にリミックスする {#remix-around-stems}

まず曲のステムをそれぞれ専用のオーディオトラックに置きます。

> build a new version of the chorus around the vocal stem. put new drums and
> bass under it, on new tracks

AIはステムの一部を別の場所にコピーしたり、ピッチを変えたり、それに合わせてMIDIを書いたりできます。Producer
Palは曲をステムに分離することも、オーディオからキーやテンポを検出することもしないので、ステムは自分で用意し、キーとテンポの両方をAIに伝えるか、Liveセットに設定してください。

### グループ内にパートを追加する {#add-a-part-inside-a-group}

> add a new MIDI track for a sub bass inside my bass group

新しいトラックはグループ内の既存のトラックの前に入るので、グループの最後のトラックにはできません。Producer
Palは[既存のトラックをグループに移動できません](/features/limitations#tracks-can-t-be-grouped-or-ungrouped)。

### 2つのバージョンを並べて試す {#try-two-versions-side-by-side}

> make a copy of my vocal track without its clips, put a chopped version on it,
> and mute the copy

元のトラックにはボーカル全体が残ります。コピーにはトラックのデバイスが引き継がれ、グループ内のトラックのコピーはそのグループ内に残ります。トラックのオン/オフボタンで切り替えてください。

### ロケーターの位置でトランジションを作る {#build-a-transition-at-a-locator}

トランジションを始めたい位置にロケーターを追加し、その名前を使います。

> starting at the locator called "transition", build an 8-bar transition into
> the next section on new tracks, using pieces of the vocal

小節番号の代わりにロケーター名を使えます。長さを伝えないと、予想より長くなることがあります。拍子記号が変わるLiveセットでは、[アレンジメントの位置が正しくありません](/features/limitations#time-signature-changes-aren-t-visible)。

### 作業を複数のエージェントに分担する {#split-the-work-between-agents}

> we need a second version of this song. give drums, music and vocals each to a
> separate agent, each on its own tracks

これには、コーディングエージェントやチャットUIの実験的な[Subagents](/features#subagents)など、複数のエージェントを同時に動かせるAIアプリが必要です。Producer
Palは変更を1つずつ適用するので、大きな変更があると他の変更は待たされます。トラックを追加すると後ろのトラックの位置がずれるので、作業を割り振る前に新しいトラックを作っておいてください。

## ヒント {#tips}

**必ずバックアップを取り、こまめに保存してください**。大切な本気の曲では、バックアップのコピーを保存していない限りAIを好きに動かさないでください。Producer
Palは上書きや削除をすることがあります。うまく進んだら、失う前に保存しましょう。

**コンテキストウィンドウを小さく保ってください**。チャットが長くなったら新しい会話を始め（もう一度「connect
to
ableton」と言うだけです）、残しておく価値のあるものは[プロジェクトコンテキストかメモリー](/guide/context)に入れておきましょう。そうすれば新しい会話でも説明し直す必要がなく、最初から把握した状態で始まります。

**推論機能は控えめに使ってください**。特に複雑なタスクでは「extended
thinking」や「high reasoning
effort」が役立つことがありますが、たいていは過剰で、利用上限を早く消費します。

機能の完全なリファレンスは[機能のページ](/features)を、既知の制約については[制限事項](/features/limitations)を参照してください。
