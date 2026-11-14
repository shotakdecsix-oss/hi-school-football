# ui/vendor/ — 同梱した外部の部品（直接は編集しない）

ビルドなしで動かすため、画面の部品をここに置いている。更新するときは SHO に相談する。

| ファイル | 出所 | 版 | ライセンス |
|---|---|---|---|
| `preact.module.js` | preact の `dist/preact.module.js` | 10.29.8 | MIT（`LICENSE-preact.txt`） |
| `hooks.module.js` | preact の `hooks/dist/hooks.module.js` | 10.29.8 | MIT。1か所だけ変更: `from"preact"` を `from"./preact.module.js"` に（import map なしで動かすため） |
| `htm.module.js` | htm の `dist/htm.module.js` | 3.1.1 | Apache-2.0（`LICENSE-htm.txt`） |
| `preact-htm.js` | このプロジェクトで書いた入口 | — | — |

どれも、末尾の `sourceMappingURL` の行は削ってある。

## 使い方
`ui/` のファイルから、入口だけを読む。

```js
import { html, render, useState } from './vendor/preact-htm.js';

function Counter() {
  const [n, setN] = useState(0);
  return html`<button onClick=${() => setN(n + 1)}>進行 ${n}</button>`;
}
render(html`<${Counter} />`, document.getElementById('app'));
```

- 入口が出すもの: `h`・`html`・`render`・`Component`・`createContext`・`Fragment`・`useState`・`useEffect`・`useLayoutEffect`・`useMemo`・`useCallback`・`useRef`・`useReducer`・`useContext`・`useErrorBoundary`。
- htm の書き方: コンポーネントは `<${Name} prop=${値} />`、イベントは `onClick=${関数}`、class は `class="..."`。
- 確認したこと（2026-11-15）: Node とDOMの代用品（linkedom）で、描画と状態の更新まで動いた。実機のブラウザでの確認は、最初の画面を作るときに行う。
