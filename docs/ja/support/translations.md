---
title: 翻訳を改善する
description:
  Producer
  Palの翻訳ページに間違いを見つけましたか？ウェブブラウザで直すか、GitHubアカウントなしでお知らせください。
sourceHash: "f4a44b7813a758e5"
---

# 翻訳を改善する {#improve-a-translation}

ドイツ語、スペイン語、フランス語、イタリア語、日本語のページは機械翻訳です。おかしな箇所があれば、ぜひ直してください。1語だけの修正でも助かります。

GitHubを使いたくない場合は、[代わりにお知らせください](#without-github)。

## ページを編集する {#edit-the-page}

ウェブブラウザと無料のGitHubアカウントが必要です。GitHubのボタンは英語なので、ここでもボタン名は英語で書いています。

1. 翻訳ページの下部にある**このページを編集**をクリックします。
2. GitHubにサインインします。初回は**Fork this
   repository**もクリックしてください。編集用に自分のコピーが作られます。
3. テキストを修正します。
4. **Commit changes...**をクリックし、次に**Propose changes**をクリックします。
5. **Create pull
   request**をクリックします。説明欄には開発者向けの質問が入っています。無視するか、メモに置き換えてください。その後、もう一度**Create
   pull request**をクリックします。

これで修正はプルリクエストになりました。プルリクエストとは、こちらで確認してサイトに反映できる提案のことです。書式の調整やチェックはこちらで行います。

ファイル内でその文が見つからない場合は、複数のページで共有されている文です。どこで見かけたかを[お知らせください](#without-github)。

## ファイルを探す {#find-the-files}

ホームページとREADMEには編集リンクがありません。以下からファイルを開き、鉛筆アイコンをクリックして編集してください。ホームページはサイトページ内の`index.md`です。

- **ドイツ語**：[サイトページ](https://github.com/adamjmurray/producer-pal/tree/dev/docs/de)、[README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.de.md)、[用語集](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/de/glossary.md)
- **スペイン語**：[サイトページ](https://github.com/adamjmurray/producer-pal/tree/dev/docs/es)、[README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.es.md)、[用語集](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/es/glossary.md)
- **フランス語**：[サイトページ](https://github.com/adamjmurray/producer-pal/tree/dev/docs/fr)、[README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.fr.md)、[用語集](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/fr/glossary.md)
- **イタリア語**：[サイトページ](https://github.com/adamjmurray/producer-pal/tree/dev/docs/it)、[README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.it.md)、[用語集](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/it/glossary.md)
- **日本語**：[サイトページ](https://github.com/adamjmurray/producer-pal/tree/dev/docs/ja)、[README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.ja.md)、[用語集](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/ja/glossary.md)

用語集には、音楽用語、Liveのラベル、Producer
Pal独自の用語の訳し方がまとめてあります。どのファイルを編集するかは、間違いの種類によって決まります。

- **1つの文が不自然**：そのページを編集します。
- **ある語がどこでも間違っている**：用語集のその行を変更するか、行を追加します。または1ページだけ直し、すべてに当てはまることをプルリクエストに書いてください。
- **文体がおかしい**（読者への呼びかけ方など）：プルリクエストでその旨を伝えてください。

## 編集の前に {#before-you-edit}

- **英語と同じことを書く**。翻訳で何かを付け足したり省いたりすると、次の更新で元に戻ります。英語が間違っている場合はお知らせください。
- **テキストだけを変更する**。`sourceHash`の行、コード、リンク先、HTMLタグ、見出しの後の`{#...}`はそのままにしてください。
- **Live自身のラベルを使う**。メニューや設定は、Liveがその言語で表示している名前で書いてください。

## GitHubを使わない場合 {#without-github}

ページのアドレス、間違っているテキスト、修正案を送ってください。

- [Discord](https://discord.gg/rmU3DSzgwH)
- [フィードバックフォーム](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [メール](mailto:adam@adammurray.link)
