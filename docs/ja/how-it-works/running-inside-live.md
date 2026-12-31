---
title: Producer PalがAbleton Liveの中で動く仕組み
description:
  Producer PalはMax for Liveを通じてAbleton
  Live内で完全なNode.jsサーバーを動かし、Live
  APIとつないでLiveセットをリアルタイムに制御します。その仕組みを解説します。
sourceHash: "769d594cef8f6cbb"
---

# Producer PalがAbleton Liveの中で動く仕組み {#how-producer-pal-runs-inside-ableton-live}

Live内でJavaScriptを動かす現代的な方法は、Abletonの新しい**Extensions
SDK**だけではありません。Producer Palは、Max for
Liveを通じて、Liveセットをリアルタイムに制御できる完全なJavaScriptサーバーをLive内で動かしてきました。だからこそ、[拡張機能にはまだできないこと](/how-it-works/why-not-an-extension)もできるのです。

## 2つのエンジンで仕事を分担 {#two-engines-two-halves-of-the-job}

Max for
Liveは10年以上前からLiveに同梱されています。その中には性質のまったく異なる2つのJavaScriptエンジンがあり、それぞれがもう一方にないものを持っています。

- **Live
  APIエンジン**。Liveセットに実際に*触れる*ことができるのはこの部分です。再生の開始と停止、クリップやシーンの起動、あらゆるトラック、クリップ、デバイスのほぼすべてのプロパティの読み書きができ、各オブジェクトを**安定したID**で参照できます。このIDは、ものを移動してもそのオブジェクトについていきます。リアルタイムで動作し、Extensions
  SDKよりはるかに深く踏み込めますが、すべての操作ができるわけではありません（例外的なケースについては[単なるラッパーではない](/how-it-works/more-than-a-wrapper)を参照）。*できない*のは、現代的なサーバーを動かすこと、ライブラリをインストールすること、インターネット上のAIと通信することです。

- **最新のNode.jsランタイム**。Liveの中で動く、フル機能の**Node.js**です。本物のウェブサーバー、**npm**のライブラリエコシステム全体、ネットワークアクセスなど、何でもそろっています。これは、拡張機能でしか実現できないと思われている「本物のJavaScript」です。これ単体で*できない*のは、Liveセットに手を伸ばすことです。Live
  APIに直接アクセスできません。

どちらも単体では足りません。

## ブリッジ {#the-bridge}

Producer Palの中核は、1つのMax for
Liveデバイスの中で**2つのエンジンを1つとして動かすブリッジ**です。

<!-- prettier-ignore -->
<div style="max-width: 560px; margin: 1.5rem auto;">
  <svg viewBox="0 0 600 400" width="100%" role="img" aria-labelledby="bridge-title bridge-desc" xmlns="http://www.w3.org/2000/svg" style="font-family: var(--vp-font-family-base);">
    <title id="bridge-title">Producer PalがAIをAbleton Liveにつなぐ仕組み</title>
    <desc id="bridge-desc">AIはModel Context Protocolを通じてProducer Palデバイスに接続します。デバイスの中にはLive APIとブリッジでつながったNode.jsサーバーがあり、Live APIがAbleton Liveセットを制御します。</desc>
    <defs>
      <marker id="bd-arrow" markerWidth="9" markerHeight="9" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L7,3 L0,6 Z" style="fill: var(--vp-c-text-2);" />
      </marker>
    </defs>
    <text x="300" y="24" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">AI：Claude、Gemini、ChatGPT、ローカルモデル…</text>
    <line x1="300" y1="36" x2="300" y2="92" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <text x="312" y="68" text-anchor="start" style="fill: var(--vp-c-text-2); font-size: 13px; font-style: italic;">Model Context Protocol</text>
    <rect x="40" y="100" width="520" height="180" rx="12" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-brand-1); stroke-width: 2;" />
    <text x="300" y="128" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Producer Palデバイス</text>
    <rect x="72" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="150" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Node.jsサーバー</text>
    <text x="150" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">npm · ネットワーク</text>
    <rect x="258" y="152" width="84" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="203" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">ブリッジ</text>
    <rect x="372" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="450" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Live API</text>
    <text x="450" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">完全な制御</text>
    <text x="243" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <text x="357" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <line x1="300" y1="280" x2="300" y2="336" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <rect x="176" y="346" width="248" height="42" rx="8" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="372" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">あなたのAbleton Liveセット</text>
  </svg>
</div>

AIはNode.jsサーバーに接続します。たとえば「_4小節のベースラインを追加して再生して_」と頼まれると、サーバーはその作業をブリッジ越しにLive
APIエンジンへ渡し、Live
APIエンジンがLiveセット内でリアルタイムに実行して、結果を報告します。

2つのエンジンに確実に通信させるのが手間のかかるところで、このアプローチをあまり見かけないのはそのためです。ブリッジが実際にどのようにデータを運ぶか（Maxのパッチケーブルで送るJSONを、長さの制限を乗り越えるために分割して送る）については、[ブリッジ：パッチケーブル経由のJSON](/how-it-works/the-bridge)を参照してください。

## コアは1つのデバイスに {#one-device-for-the-core}

コアは1つのMax for
Liveデバイスに収まっています。トラックにドロップすれば、サーバーやLive
APIへのアクセスなど、ブリッジ全体が一緒に立ち上がります。別のプロセスを起動する必要も、拡張機能と補助デバイスをやりくりする必要もありません。

その横には小さなアドオンを置きます。[Remote Script](/guide/remote-script)です。これはLiveのコントロールサーフェスで、クリップオートメーション、プラグインの読み込み、取り消しなど、Max
for Liveだけではできないことを行います。デバイスの「**Finish
installation…**」ボタンを押すと、それをインストールするタブが開きます。その後Liveを再起動し、コントロールサーフェスとしてProducer
Palを選択します。
