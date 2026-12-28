---
title: 仕組み
description:
  Producer Palが1つのMax for Liveデバイスの中でNode.jsサーバーとLive
  APIによる制御を同時に動かす仕組みと、Live
  APIに上乗せしている機能を紹介します。
sourceHash: "4cb4a8aae13a4c43"
---

# 仕組み {#how-it-works}

外から見ると、Producer
Palはトラックにドロップするだけの1つのデバイスです。その内部では、**本格的なNode.jsサーバー**と**Ableton
Liveのリアルタイム制御**が、その1つのMax for
Liveデバイスの中で一緒に動いています。

- **[Ableton Liveの中で動く](/how-it-works/running-inside-live)**：全体像。最新のNode.jsランタイムとLiveの完全なAPIを1つのデバイスに融合した構成と、AI音楽アシスタントにその両方が必要な理由。

- **[ブリッジ：パッチケーブル越しのJSON](/how-it-works/the-bridge)**：Node.jsサーバーとLive
  APIエンジンが互いにやり取りする方法。大きすぎるメッセージを分割する仕組みや、戻りの経路で警告を捕捉する方法も含みます。

- **[単なるLive APIラッパーではない](/how-it-works/more-than-a-wrapper)**：AIが扱いやすいインターフェースにするための改良と、Live
  APIにはまったくない機能を加える回避策。Liveが一度も文書化していないプロパティも含みます。

- **[なぜAbletonのExtensionではないのか](/how-it-works/why-not-an-extension)**：AbletonのExtensions
  SDKとの比較と、Extensionにはできなくて、Producer Palには今できること。
