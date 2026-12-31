---
title: Remote Script
description:
  Ableton
  Liveにクリップのオートメーション、取り消し、プラグインの読み込みを追加するProducer
  PalのRemote Scriptを、インストール、有効化、アップデート、削除する方法。
sourceHash: "606f8db84907aa3d"
---

# Remote Script {#remote-script}

Remote Scriptは、Liveの中で動き、Producer
Palデバイスと一緒に働く小さなAbletonのコントロールサーフェススクリプトです。標準のセットアップの一部としてインストールしてください。次の機能が加わります。

- **クリップのオートメーション**：[Update Clip](/features/tools#ppal-update-clip)で、クリップのオートメーション（ボリューム、パン、センド、デバイスのパラメーター）を読み書きします。アレンジメントのクリップは書き込めますが、読み返すことはできません。書き込みにはLive
  12.4以降が必要です。[クリップのオートメーション](/guide/automation)を参照してください。
- **取り消しとやり直し**：各リクエストはLiveで1つの取り消しステップになるため、Cmd+Z
  /
  Ctrl+Zでそのリクエストだけを元に戻せます（[いくつかは2回必要です](/support/known-issues#undo-redo-behavior)）。AIも[Manage](/features/tools#ppal-manage)ツールで取り消しとやり直しができます。Liveの履歴にはあなた自身の編集も含まれるため、取り消しであなたが行った操作が元に戻ることがあります。
- **プラグインとMax for Liveデバイス**：「ベーストラックにPro-Q
  4を追加して」のように、VST/AUプラグインやMax for
  Liveデバイスを名前で読み込みます。AIは[Library](/features/tools#ppal-library)ツールでそれらを見つけます。スクリプトがないと、[Create Device](/features/tools#ppal-create-device)はLiveのネイティブデバイスしか追加できません。[プラグインのフル操作](/guide/plugins)にもスクリプトが必要です。プラグインが複数のフォーマットでインストールされている場合、名前を指定するとVST3、次にAU、次にVST2の順で読み込まれます。別のものを使うには、`Plug-Ins/AUv2/FabFilter/Pro-Q 4`のように、Liveのブラウザーでのパスを
  AI に伝えてください。
- **プリセット**：Packsのドラムキットを含め、プリセット（`.adv`または`.adg`）からデバイスやラックを作成したり、[Update Device](/features/tools#ppal-update-device)でデバイスにプリセットを読み込んだりできます。別のデバイス用のプリセットやラックは、デバイスを置き換え、そのオートメーションは失われます。
- **オーディオからMIDIへ**：Liveの[Convert to New MIDI Track](https://www.ableton.com/en/manual/converting-audio-to-midi/)コマンドです。それぞれ、インストゥルメントと、Liveが検出したノートのクリップを持つ新しいMIDIトラックを作成します。**ドラム**は音程のない打楽器的なオーディオのリズムを取り出し（キック、スネア、ハイハットはDrum
  Rackに入ります）、**メロディ**は声やソロ楽器などのモノフォニックなオーディオの音程を、**ハーモニー**はコードやフルミックスなどのポリフォニックなオーディオの音程を取り出します。
- **その他のデバイス設定**：Simplerのピッチベンド範囲や、ラックのマクロがどれだけマッピングされているか。
- コーディングエージェントやClaude
  Desktop拡張機能からの**新しいセットへのProducer
  Palの追加**。これにはユーザーライブラリにデバイスがあることも必要です（下記参照）。

macOSとWindowsで動作します。`http://127.0.0.1:3349`で待ち受け、2つ目のLiveなど別のものがすでにそのポートを使っている場合は、次の空きポート（3351から3358）で待ち受けます。どちらの場合もProducer
Palが見つけます。

## チャットUIからインストール {#install-from-the-chat-ui}

デバイスのMainタブで**Finish installation**…をクリックします。または、**Open
Chat UI**で[チャットUI](/guide/chat-ui)を開き、**Settings →
Installation**に移動します。

<img src="/img/producer-pal-chat-settings-remote-script-pre-install.png" alt="インストール前のInstallationタブ：ユーザーライブラリのフォルダ、まだユーザーライブラリにないデバイス、インストールされていないRemote Script" width="500"/>

1. **ユーザーライブラリのフォルダを確認します**。Producer
   PalはLiveのブラウザーのデータベースや設定から読み取るか、デフォルトの場所で見つけます。間違っていたり見つからなかったりする場合は、自分でパスを貼り付けてください。Liveでは**環境設定
   → Library → Location of User Library**に表示されます。
   - macOS：`~/Music/Ableton/User Library`
   - Windows：`C:\Users\you\Documents\Ableton\User Library`
2. **Max for Liveデバイス**：**Copy**（または**Update
   copy**）をクリックして、Producer
   Palデバイスを`<User Library>/Presets/MIDI Effects/Max MIDI Effect/Producer_Pal.amxd`にコピーします。そこにある1つのコピーですべてのプロジェクトに対応でき、コーディングエージェントやClaude
   Desktop拡張機能が新しいプロジェクトにProducer Palを追加できるようになります。
3. **コントロールサーフェスのRemote
   Script**：**Install**（または**Update**）をクリックします。スクリプトは`<User Library>/Remote Scripts/Producer_Pal`に書き込まれ、古いコピーがあれば置き換えます。

### 実行中のデバイスをユーザーライブラリのコピーに切り替える {#swap-the-running-device-for-the-user-library-copy}

Liveセットはデバイスをどのファイルから読み込んだかを覚えているため、Downloadsから読み込んだデバイスはそのファイルに結び付いたままになります。Remote
Scriptが動作していて、ユーザーライブラリのコピーが同じバージョンかそれより新しくなったら、Max
for
Liveデバイスのカードで**Swap**をクリックします。新しいデバイスが起動する間、AIとの接続が一時的に切れます。ユーザーライブラリのコピーを使い続けるように、**その後Liveセットを保存してください**。

### リマインダー {#the-reminder}

ユーザーライブラリのコピーがないか古い場合、Remote
Scriptがないか古い場合、または付属デバイス（[プラグインのラッパーデバイス](/guide/plugins)など）がないか古い場合、デバイスのMainタブに**Finish
installation**…が表示されます。**Update
available**が表示されている間は隠れます。オフにするには、**Settings →
Installation**で**Warn when installation is incomplete**のチェックを外します。

## AIに頼んでインストール {#install-by-asking-the-ai}

`npx producer-pal`またはClaude
Desktop拡張機能を使っている場合は、AIに「Abletonに接続して」と頼んでください。AIは[Manage](/features/tools#ppal-manage)ツールでスクリプトをインストールし（ユーザーライブラリを見つけるか、あなたに尋ねます）、下記の手順を伝えます。デバイスが動作する前でも使えますが、[スモールモデルモード](/features#small-model-mode)では提供されません。完全なセットアップは[Claude Desktop](/installation/claude-desktop)を参照してください。

## Liveで有効にする {#enable-it-in-live}

インストールしたばかりのスクリプトは、まだ**動作していません**。

<img src="/img/producer-pal-chat-settings-remote-script-post-install.png" alt="インストール後のInstallationタブ。Installed (not running)と、Liveで有効にする手順が表示されている" width="500"/>

1. **Liveを再起動します**。LiveはRemote Scriptsを起動時にしかスキャンしません。
2. **環境設定 → Link, Tempo &
   MIDI**に移動し、空いている**コントロールサーフェス**のスロットを**Producer
   Pal**に設定します。**Input**と**Output**は**None**のままにします。スクリプトはMIDIを使わないため、ほかのコントロールサーフェスはそのまま動作します。

<img src="/img/producer-pal-remote-script-control-surface-setup.png" alt="Liveの環境設定のLink, Tempo & MIDIタブ。コントロールサーフェス1がProducer Palに、InputとOutputがNoneに設定されている" width="500"/>

## 動作を確認する {#check-it-s-working}

Liveを再起動したら、Installationタブで**Check
again**（または**Refresh**）をクリックします。インストールされたバージョンと、Liveがそれを実行しているかが表示されます。「Running」は、Liveがスクリプトを読み込み、そのポートで応答していることを意味します。

<img src="/img/producer-pal-chat-settings-remote-script-running.png" alt="デバイスがユーザーライブラリにあり、Remote ScriptがインストールされてLiveで動作しているInstallationタブ" width="500"/>

インストール済みだが動作していないと表示される場合は、再起動をしていないか、コントロールサーフェスのスロットが設定されていません。

## アップデート {#updating}

インストールされたスクリプトがProducer
Palのビルドに含まれるものより古い場合、タブに**Update**が表示されます。クリックしてからLiveを再起動してください。コントロールサーフェスの設定はそのまま保たれます。

インストールされたスクリプトがProducer
Palデバイスより新しい場合は、代わりに**Downgrade to match**が表示されます。

気付くためにSettingsを開く必要はありません。インストールされたスクリプトがProducer
Palのビルドと一致しない場合はチャットUIのヘッダーに（**script
update**）が、インストールされたものとは別のバージョンをLiveがまだ実行している場合は（**restart
Live**）が表示されます。どちらかをクリックするとInstallationタブが開きます。Liveがインストールされたスクリプトを実行すると、この表示は消えます。

## アンインストール {#uninstalling}

まだアンインストールボタンはないため、手動で削除してください。

1. Liveで、その**コントロールサーフェス**のスロットを**None**に戻します。
2. ユーザーライブラリから`Remote Scripts/Producer_Pal`フォルダを削除します。
3. Liveを再起動します。

## 注意事項 {#notes}

- **ローカルのみ**。スクリプトは`127.0.0.1`で待ち受けるため、あなたのコンピューターの外からはアクセスできません。また、ウェブブラウザ上のウェブページからのリクエストも拒否します。
- **最初のプラグイン一覧の取得は時間がかかります**。Liveは最初に求められたときにプラグインのフォルダをスキャンします。
