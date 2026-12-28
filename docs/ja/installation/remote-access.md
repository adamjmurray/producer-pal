---
description:
  "スマートフォンや別のコンピュータからAbleton
  Liveを操作できます。ネットワーク向けにProducer PalのRemote
  Controlをオンにするか、チャットサイト向けにウェブトンネルを使います。"
sourceHash: "52fe203fab1286ad"
---

# リモートアクセス {#remote-access}

Liveのコンピュータ以外の場所からProducer
Palにアクセスできます。ネットワーク上の別のコンピュータからでも、ウェブトンネル経由でチャットサイト（claude.ai、ChatGPT、Mistral
Vibe）からでも使えます。

## ローカルネットワーク {#local-networks}

スタジオ、教室、ライブなどでローカルネットワークを使う場合、トンネルは必要ありません。初期設定では、Liveのコンピュータからしか接続できません。スマートフォンや他のコンピュータから接続できるようにするには、デバイスの[Setupタブ](/guide/device#setup-tab)で**Remote
Control**をオンにします。この設定はLiveセットではなく、このコンピュータに保存されます。すぐに有効になり、開いている接続は一時的に切断されます。チャットUIのSettings
→ Installation → Remote
Controlでもオンにできます。これはLiveのコンピュータ上で`localhost`で開いたチャットUIから操作できます。ネットワーク上の他のスマートフォンやコンピュータ、ウェブトンネル、他のウェブサイトからはオンにできません。

::: warning パスワードなし

この設定をオンにすると、同じネットワーク上の誰でもAbleton
Liveを操作できます。Producer
Palにはパスワードがないため、信頼できるネットワークでのみオンにし、使い終わったらオフにしてください。ポート（初期値：3350）を変更すると偶然見つかる可能性は下がりますが、本当のアクセス制御にはなりません。

接続したクライアントは[サンプルオーディオ](/features/tools#sample-audio)をオンにして、Liveセットで使われているオーディオファイルを受け取ることもできます。

:::

**2.6へのアップグレード**：以前は、この設定がなくても他のスマートフォンやコンピュータから接続できました。現在は、この設定をオンにするまで接続できません。

Producer PalのMax for
Liveデバイスでポートを変更した場合は、AIの接続設定にある`:3350`も変更してください。

### スマートフォンや別のコンピュータからチャットする {#chat-from-a-phone-or-another-computer}

1. デバイスのSetupタブで**Remote Control**をオンにします。
2. スマートフォンや別のコンピュータを、Liveのコンピュータと同じWi-Fiネットワークに接続します。
3. LiveのコンピュータのIPアドレスを調べます。Macの場合：システム設定 → Wi-Fi →
   詳細 → TCP/IP。Windowsの場合：設定 → ネットワークとインターネット → Wi-Fi →
   使用中のネットワーク。
4. スマートフォンのウェブブラウザで`http://<that address>:3350`を開きます。例：`http://192.168.1.20:3350`
5. チャットの設定でAIをセットアップします。設定はウェブブラウザごとに保存されるため、APIキーをもう一度貼り付けてください。

一部の機能はLiveのコンピュータでしか使えません。音声モードと、デバイス自体の設定の変更です。別の機器のチャットUIの設定では、**small
model mode**と**notation**はそのウェブブラウザにだけ適用されます。**Live
API**と**Send sample audio to MCP
clients**は設定内容が表示されますが、変更できるのはLiveのコンピュータ上だけです。

Liveのコンピュータで動く[ローカルAI](./local-ai)もスマートフォンから使えます。Unsloth、Ollama、BionicのURLを初期値（`http://localhost:8888`、`http://localhost:11434`、`http://localhost:1234`）のままにしておくと、Producer
PalがチャットをLiveのコンピュータに中継します。カスタムURLの場合は、スマートフォンから直接呼び出されます。Remote
Controlまたはウェブトンネルがオンの間は、Producer
Palにアクセスできる人なら誰でも、この方法であなたのローカルAIを使い、Bionic / LM
Studioのモデルを読み込んだり解放したりできます（ダウンロードや削除はできません）。

### プレーンHTTPでのAPIキー {#api-keys-over-plain-http}

チャットUIはAPIキーを暗号化してウェブブラウザに保存します。オンラインのプロバイダーのキーは、ウェブブラウザからプロバイダーに直接送られ、Producer
Palのサーバーは経由しません。（Liveのコンピュータでしか使えない音声モードでは、プロバイダーから短時間だけ有効なトークンを取得するため、そのコンピュータ上のProducer
Palにキーを送ります。）

Unslothのキーのような、Liveのコンピュータ上のローカルAI用のキーは扱いが異なります。スマートフォンや別のコンピュータからは、キーはProducer
Palを経由してモデルサーバーに届き、下で説明するのと同じ暗号化されていない接続を通ります。

暗号化により、キーはウェブブラウザのストレージに平文では保存されないので、ファイルをスキャンしてAPIキーを探すような不審なプログラムには見つかりません。多くのツールのようにキーを平文のテキストファイルに保存するよりは安全です。ただし、チャットUIを意図的に狙う攻撃は防げません。復号キーは同じウェブブラウザ内にあり、ページ内で動くスクリプトならそれを使えるからです。

スマートフォンや別のコンピュータでは、アドレスが`http://`で始まるため、チャットUIへの接続は暗号化されません。キーは暗号化されたまま保存されますが、そのネットワーク上の誰でもページを改ざんできます。信頼できる自宅やスタジオのネットワークなら、通常は問題ありません。[ウェブトンネル](#web-tunnels)を使うと接続が暗号化されるため、別のコンピュータからチャットUIを使うにはこちらのほうが適しています。

## ウェブチャット {#web-chat}

プロバイダーのチャットサイトからProducer
Palを使います。ウェブサイトからはあなたのコンピュータ上のLiveにアクセスできないため、どのサイトでも先に[ウェブトンネル](#web-tunnels)が必要です。

<!--@include: ../_partials/web-chat-warning.md-->

| ウェブアプリ                       | プロバイダー | 費用                                       |
| ---------------------------------- | ------------ | ------------------------------------------ |
| [Claude](./claude-web)             | Anthropic    | Claudeアカウント（サブスクリプション推奨） |
| [ChatGPT](./chatgpt-web)           | OpenAI       | サブスクリプション（詳細設定に必要）       |
| [Mistral Vibe](./mistral-vibe-web) | Mistral      | Mistralアカウント                          |

AIはデスクトップアプリと同じです。代わりにトンネルが必要になります。セットアップの手間が増え、リンクを知っている人なら誰でもLiveにアクセスできるようになります。

## ウェブトンネル {#web-tunnels}

トンネルを使うと、Producer
Palに公開ウェブアドレスが割り当てられます。Liveのコンピュータ上で動き、`localhost`を向いているトンネルは、**Remote
Control**がオフでも使えます。WSL2、Docker、VMの中で動くトンネルや、コンピュータのネットワークアドレスを向いているトンネルでは、この設定をオンにする必要があります。

チャットUIは以下のトンネル経由で使えます。独自ドメイン（名前付きのCloudflareトンネル、ngrokのカスタムドメイン）では、claude.ai、ChatGPT、Mistral
Vibeからの接続は使えますが、チャットUIとREST APIにはまだ対応していません。

::: danger セキュリティに関する警告

Producer
Palには認証機能がありません。トンネルのURLを知っている人なら誰でもAbleton
Liveを操作できます。URLは秘密にし、信頼できる共同作業者とだけ共有してください。誰かに知られた場合は、トンネルを再起動して新しいURLを取得してください。

接続したクライアントは[サンプルオーディオ](/features/tools#sample-audio)をオンにして、Liveセットで使われているオーディオファイルを受け取ることもできます。

:::

### Cloudflare Quick Tunnels（推奨） {#cloudflare-quick-tunnels-recommended}

- アカウントなしで始められます
- ドメインがランダムなので、漏れた場合は再起動できます
- インストール：`brew install cloudflared`（macOS）、または[ウェブサイトでインストール手順を確認](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- 実行：`cloudflared tunnel --url http://localhost:3350`

### Pinggy {#pinggy}

- macOSではインストール不要
- 実行：`ssh -R 80:localhost:3350 a.pinggy.io`
- 無料プランは60分まで。[詳しくはウェブサイトを確認](https://pinggy.io/)

### ngrok {#ngrok}

::: warning 固定ドメイン

ngrokは、すべての無料アカウントに登録時に固定ドメインを1つ割り当てます。このドメインは漏れても変更できません。そのため、ngrokの有料ユーザーにのみおすすめします。

:::

- インストール：`brew install ngrok`（macOS）、または[ウェブサイトでインストール手順を確認](https://ngrok.com)
- 実行：`ngrok http http://localhost:3350`
