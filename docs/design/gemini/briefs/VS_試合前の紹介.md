# 試合前の VS 紹介

依頼文は [貼り付け用テキスト](VS_試合前の紹介_貼り付け用.txt) を使い、画像2枚を Gemini に添付する。

1. [代表 VS 紹介](img/VS_代表紹介_現行.png) は 2026-12-18 の画面撮影。現行の `ui/nationalArt.js` と `ui/nationalSkin.css` の表示・操作を照合した。
2. [試合前の参考画像](img/02_試合前_相手.png) は既存の指定画像。画像では「スタメン」が選択されている。VS 紹介の画面ではない。

## 現行の照合先

- `ui/nationalArt.js` の `NationalVersus` は大会名、国旗、国名、`NationalBust` の顔・ユニ色・番号・氏名、VS、「試合へ」を表示。先発のフィールド選手を優先し、いなければ先発の先頭を表示する。2400ms の自動遷移とボタンの両方がある。
- `ui/nationalApp.js` は試合準備から VS を経て試合へ進む。`ui/nationalPlay.js` が実際の先発とユニ色を渡す。
- 高校は `ui/matches.js` の試合前タブと開始操作を維持する。重要な試合の短い表示は試合画面の `preMatchCue` にある。
- サクセスは `ui/successMatch.js`、Jリーグは `ui/proMatch.js`・`ui/proScreens.js` を照合する。代表と同じ VS 遷移は仮定しない。4例は共通部品の見た目の確認用とする。
- 顔は `ui/portrait.js`、校章は `ui/emblem.js`、国旗は `ui/nationFlag.js`。色と文字は `ui/tokens.css`・`ui/onAccent.js` を参照する。

受領後は成果物をそのまま保存し、不足・追加・採用候補・非採用を補足する。UI 担当へは現行の機能・部品・文言の一覧を先に作り、実装後に突き合わせて落ち0を確認し、目標画像と並べて撮影比較するよう渡す。
