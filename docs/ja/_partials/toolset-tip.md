---
sourceHash: "3a8f90bb36edcf19"
---

`--tools`は指定したものだけを残し、`--disable-tools`は指定したものを外します。どちらもツール名（`read-clip`または`ppal-read-clip`）とグループ名を受け付けます。グループ名は`core`、`session`、`actions`、`live-set`、`track`、`scene`、`clip`、`device`、`advanced`、`read-only`です。`npx producer-pal@latest --list-tools`を実行すると、グループと、実行中のデバイスが現在提供しているツールが表示されます。

ツールを外すと、[Producer Pal Skills](/features#skills)のうちそのツールの使い方を教える部分も外れます。そのため、会話のたびにツールのスキーマ*と*その説明の分を支払う必要がなくなります。`--tools read-only`にすると、スキルのテキストは半分以下になります。

ほかのフラグと違い、このフラグはクライアントごとに効きます。[チャットUI](/guide/chat-ui)やほかのMCPクライアントでは、すべてのツールがそのまま使えます。`ppal-connect`は常に残ります。AIはこのツールで接続し、スキルを受け取るからです。

`--tools`には注意点が1つあります。指定したものを残す仕組みは、それ以外をすべて外すというものです。この「それ以外」は、手元の`npx producer-pal`が知っているツールの一覧です。そのため、新しいProducer
Palで追加されたツールは、アップデートするまで有効なままになります。`--disable-tools`はツールを直接指定するので、古いコピーからでも新しいツールを外せます。制限があるのは*グループ*名だけで、上に挙げたものに限られます。
