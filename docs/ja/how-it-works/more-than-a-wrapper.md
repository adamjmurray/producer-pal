---
title: Ableton Live APIの単なるラッパーではない
description:
  Producer PalはAbleton Live
  APIへの薄い中継役ではありません。APIの粗さをならし、APIにはまったくない機能も追加します。
sourceHash: "a3edd2a1a86f9c72"
---

# Ableton Live APIの単なるラッパーではない {#more-than-a-live-api-wrapper}

AIをAbleton Liveにつなぐプロジェクトの多くは**薄いラッパー**です。Live
APIをほぼそのまま受け取り、その呼び出しをモデルに転送します。作るのは簡単ですが、低レベルで10年来のAPIの粗さがすべてAIにのしかかり、AIはその摩擦をそのままあなたに渡します。

Producer
Palは2025年の初めから改良を重ねてきました。扱いにくいインターフェース、紛らわしい値、足りない機能でAIがつまずくたびに、その粗さを取り除いてきました。実際にはこんな具合です。

## `#RRGGBB`形式の色 {#colors-as-rrggbb}

Live
APIにトラックやクリップの色を尋ねると、`16711680`のような数値が返ってきます。色を設定するときも数値を渡します。これは**パックされた24ビット整数**で、赤、緑、青がそれぞれ1バイトずつ使います（`0x00RRGGBB`）。C++のエンジンとしては筋が通っています。でも「明るい赤」を思い浮かべて`16711680`と書く人はいません。

Producer
Palは、CSSでおなじみの`#RRGGBB`形式の**16進数表記**を使い、境界の両側でビット演算を行います（[`live-api-extensions.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/live-api-adapter/live-api-extensions.ts)）：

```js
// Live API integer → "#RRGGBB"
const r = (colorValue >> 16) & 0xff;
const g = (colorValue >> 8) & 0xff;
const b = colorValue & 0xff;

// "#RRGGBB" → Live API integer
this.set("color", (r << 16) | (g << 8) | b);
```

だから「ドラムを濃い紫にして」と頼めば、そのまま通じます。

ただし、ひとつ問題があります。Liveには**70色の固定パレット**しかないので、頼んだ色がそのまま使われるとは限りません。Live自身のスナップは妙な色を選ぶ（紫がピンクがかった赤になることもあります）ため、Producer
Palは書き込む前に見た目が最も近い色を選びます。薄いラッパーは違う数値を返して、AIを混乱させたままにします。Producer
Palは、実際に適用された色をそのクリップ自身の結果に含めます（[`landed-color.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/helpers/landed-color.ts)）：

```json
{
  "id": "123",
  "path": "t0/s0",
  "color": "#FF3636",
  "detail": "color #FF0000 is not in Live's palette; landed as #FF3636"
}
```

## デバイスのノブを実際の単位で {#device-knobs-in-real-units}

色の変換はきれいです。整数を1つ受け取り、16進数の文字列を1つ返すだけです。デバイスのパラメータも同じ問題に見えますが、実はそうではありません。

Live
APIにSaturatorの**Drive**を尋ねると、`0.5`が返ってきます。デシベルではありません。0から1の間の生の数値で、Liveがどこにも説明していないカーブによって、表示上の-36から+36
dBの範囲に対応づけられています。本当に欲しい数値を書き込むための`set_display_value`はありません。Liveは確かに生の値を表示用に変換してくれます（`str_for_value`）が、これは読み取り専用です。「`0.53`はどう表示される？」には答えても、「`2.3 dB`と表示される生の値は？」には決して答えません。

そこでProducer
Palは、2つ目の問いに答えが出るまで1つ目の問いを何度も繰り返します。二分探索で生の値の範囲をたどり、各ステップでLive自身の変換処理を呼び出して、求められた表示値を挟み込むまで続けます（[`param-display-search.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/device/update/helpers/params/param-display-search.ts)）。

これで近い値にはなります。ぴったり合わせるにはあと3つの工夫が必要で、どれもまず実際のバグとして現れたものです：

**ステップの端ではなく中央を狙う**。表示値は生の値の空間における点ではなく、幅を持った区間です。このSaturatorでは、`2.3 dB`は生の値`0.5312505`から`0.5326385`までをカバーし、ノブの可動域のおよそ700分の1にあたります。探索はその区間の端に収束し、さらにLiveは書き込まれた値を自身の解像度（良くても32ビット浮動小数点）に丸めます。どちらのずれでも隣の区間に入ってしまい、ノブは`2.2`と読み返されます。そこで2回目の探索で区間の反対側の端を見つけ、Producer
Palはその中点`0.5319450`を書き込みます。どちらの端からも最大限離れた値です。

**到達可能な最も近いステップに丸める**。Liveの表示の解像度は一定ではありません。同じDriveノブは10
dBまでは0.1 dB刻み、それより上は1
dB刻みで動くので、`10.5 dB`は何を書き込んでもLiveが表示することのない値です。これを指定すると、常に切り捨てるのではなく、10と11のうち近いほうになります。

**書き込みが反映されたか確認する**。パラメータの範囲外の値をLiveに渡しても、Liveは範囲内に収めてはくれません。何も言わずに無視して、ノブを元の位置のままにします。そこでProducer
Palは、範囲を超えた数値を近いほうの端に設定し、そうしたことをAIに伝えます。さらに、すべてのパラメータの書き込みを後から読み返すので、それでも反映されなかった場合はそう報告します（[`param-writing.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/device/helpers/param-writing.ts)）：

> param "Drive" was not changed. It still reads "0.0 dB". Live ignores a value
> outside the parameter's range.

### 「範囲」とは何か {#what-the-range-even-is}

パラメータを読み返す側にも、同じ種類の問題があります。APIの`min`と`max`は生の値の`0`と`1`で、AIが何を指定してよいのかについては何も教えてくれません。単位のプロパティもありません。dB、Hz、ms、半音、`%`はすべて、表示されるラベルのテキストから推測されます。

さらに、一方の端で数直線でなくなるノブもあります。Glue
Compressorの**Release**は`0.1`から`1.2`まで進み、その先はAutoを意味する「**`A`**」になります。Compressorの**Ratio**は、`1`、`2`、`4`になる前に「**`inf : 1`**」から始まります。それらのラベルを範囲の端とみなすと数値が消えてしまい、無視すると実際の設定に到達できなくなります。

そこでProducer
Palは、数値が実際にどこで終わるかを見つけてそれを範囲として報告し、例外の値は別に示します（[`param-numeric-range.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/device/helpers/params/param-numeric-range.ts)）：

```json
{
  "name": "Release",
  "value": 0.6,
  "min": 0.1,
  "max": 1.2,
  "alsoAccepts": "A"
}
```

これでAIはノブ全体を把握できます。補間できる数値と、名前で指定しなければならない1つの単語です。

## アレンジメントでのクリップの分割 {#splitting-clips-in-the-arrangement}

LiveのUIでは、**⌘E**を押せばクリップを2つに分割できます。Live
APIには**分割操作がまったくありません**。`split_clip`は存在せず、それを代わりに実現しようとして使いたくなるプロパティも封じられています：

- `end_time`を書き込んでクリップのサイズを変えることはできません。サイズを変えられる回避策もありますが、どれもクリップは1つのままで、2つに分けるものはありません。
- 特定の長さを持つオーディオクリップをアレンジメント内に作成することはできません。`Track.create_audio_clip`は位置を受け取りますが長さは受け取りません。後からサイズを変更できるのは、セッションビューの`ClipSlot.create_audio_clip`だけです。
- クリップを動かせる唯一の手段、つまり既存のクリップに**重なるように**新しいクリップを置く方法は、**端**からしかトリミングできません。新しいクリップが既存のクリップの中央に重なると、Liveは重なった位置で切り詰め、**それ以降をすべて捨ててしまいます**。「前」と「後」に分割はしません。（これらの制約は、プロジェクトの[Arrangement-Operations](https://github.com/adamjmurray/producer-pal/blob/main/dev/live-api/arrangement-operations/README.md)ノートに記録されています。実際のAbletonの動作を探って苦労して得た知見です。）

そこでProducer
Palは、確実に動作する唯一の基本操作、つまり重なるクリップによる端のトリミングを慎重に組み合わせて分割を実現しています（[`arrangement-splitting.ts`](https://github.com/adamjmurray/producer-pal/blob/main/src/tools/shared/arrangement/arrangement-splitting.ts)）：

1. **元のクリップを複製**し、実際のコンテンツよりずっと後ろの「待機エリア」に置きます。そこなら何ともぶつかりません。
2. そのクリップのコピーから**各セグメントを切り出します**。境界ちょうどに短い**一時クリップ**を置き、Liveの端の切り詰めに切断を任せてから、一時クリップを削除します。
3. **完成した各セグメント**をアレンジメント内の最終的な位置に戻します。
4. 後から**トラックを再スキャンします**。Live
   APIは、複製や削除を始めた瞬間にクリップの参照を無効にするからです。

拍4と拍8でクリップを分割する場合：

```
Original:   |=================|   beats 0-16
            0    4    8      16

Result:     |===|             segment 0  (right-trimmed in place)
                 |===|        segment 1  (duplicated, trimmed both sides, moved)
                      |======| segment 2  (left-trimmed, moved)
```

### 生成される無音のWAVファイル {#the-generated-silent-wav-file}

**オーディオ**クリップの端をトリミングするには、境界に置く一時的なオーディオクリップが必要ですが、Liveは参照先となる実際のオーディオ**ファイル**がなければオーディオクリップを作りません。「空のオーディオクリップ」はないのです。

そこでProducer
Palは自前で生成します。小さな[無音のWAVファイル](https://github.com/adamjmurray/producer-pal/blob/main/src/mcp-server/rpc/audio-files/silent-wav-generator.ts)で、44.1
kHz、16ビット、モノラルの無音が0.1秒、約8.8
KBです。一時ディレクトリに一度書き込まれ、再利用されます。RIFFヘッダー、`fmt`チャンク、そして単にすべてゼロの`data`チャンクを、1バイトずつ手作業で組み立てています：

```js
const buffer = Buffer.alloc(44 + dataSize);
buffer.write("RIFF", 0);
// ... fmt chunk: PCM, 1 channel, 44100 Hz, 16-bit ...
buffer.write("data", 36);
// remaining bytes are already zero, i.e. silence
```

一時クリップは削除されるまで1拍にも満たない時間しか存在しませんが、万一何かがおかしくなって再生されてしまったとしても、無音なので音は鳴りません。その唯一の役目は、Liveの端のトリミングが働くように**ある位置に存在すること**です。

Node.jsサーバーはデバイスの読み込み時にファイルのパスを生成し、`silenceWavPath`としてすべてのツールリクエストに渡すので、Live
API側は常にその場所を知っています。MIDIクリップにはこうした手間は一切いりません。`create_midi_clip`はアレンジメント内に任意の長さの空のクリップを直接作ってくれます。

## APIが認めていない機能 {#a-feature-the-api-doesn-t-admit-to}

Live
APIのすべてのオブジェクトは自分自身を説明できます。トラックに`info`を尋ねると、そのプロパティと関数を報告します。この自己記述とAbletonのリファレンスドキュメントが、ほぼすべてのツールが拠り所にする地図です。トラックの地図には`arm`、`mute`、`solo`、ルーティングが載っていますが、入力モニタリング、つまりLiveのミキサーのすべてのトラックにある**In
/ Auto /
Off**スイッチは載って**いません**。イントロスペクションの出力にも、[公式ドキュメント](https://docs.cycling74.com/apiref/lom/track/)にもありません。APIが示すどの手がかりから見ても、これを設定する方法はまったくないのです。

それでも私は探しに行き、ありそうなプロパティ名を推測し始めました。`current_monitoring_state`は実在しました。読むと数値（`0` =
In、`1` = Auto、`2` =
Off）が返り、書き込むとトラックのモニタリングが実際に変わります。ただ、どこにも載っていないだけです。このドキュメント化されておらず、イントロスペクションでも見えないプロパティが、今ではProducer
Palのupdate-trackツールの`monitoringState`コントロールになっています。

今日でも、ドキュメントにもリフレクションにもまだ載っていません。このページを書きながら実行中のLiveセットを再度調べましたが、イントロスペクションからは見えないまま、以前とまったく同じように動作しています。

## APIの呼び出しだけでなく、音楽のための言語 {#a-language-for-music-not-just-api-calls}

Producer Palで最も大きな投資は、Live
APIよりも完全に一段上にあります。AIが実際に作曲に使う記法です。

MIDIを直接書くよう頼まれると、LLMは生のノートデータ、つまり音高の数値と抽象的な拍単位の時間を出力しなければなりません。これは間違いやすく、音楽的ではありません。そこでProducer
Palは、代わりに考えるための専用の記法を用意しています：

- **[`bar|beat`記法](/features/midi-notation#bar-beat)**：テキストベースの音楽記法で、時間はミュージシャンが数えるとおりに数え（`1|1` =
  1小節目の1拍目）、音高は名前（`C3`、`F#4`）、長さは音価（`n/4`、`n/8`）で表し、どんな拍子記号でもクリップやアレンジメント内の正確な位置に対応づけられます。これがデフォルトで、ほかに2つの選択肢として、コーディングエージェント向けの[MIDI JSON](/features/midi-notation#midi-json)と、小さなモデル向けの[Stark](/features/midi-notation#stark)があります。
- **[トランスフォーム](/features/midi-notation#transforms)**：数学を使ってノートやオーディオを形作るための小さな式言語です。LFOの波形、ランプ、ランダムな範囲、ノートごとやクリップごとのバリエーションを扱え、1つの文字列を多数のクリップに一度に適用できます。

これらは独自の文法とパーサーを持つ本格的なドメイン固有言語で、薄いラッパーのために作る人はまずいないものです。記法とそれぞれのトレードオフ、トランスフォーム言語については[MIDI記法](/features/midi-notation)を参照してください。

---

Live APIにはこうしたケースがたくさんあります。Producer
Palがそれを吸収するので、モデルはそれに煩わされずに済みます。

その下にある2つのエンジンがこの処理をどうやり取りしているかは、[ブリッジ](/how-it-works/the-bridge)を参照してください。
