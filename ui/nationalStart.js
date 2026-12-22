// 日本代表監督モードの入口。読み込みに失敗しても真っ白な画面にしない。
// 共通の起動処理（復帰時のずれの防御・診断）。失敗しても画面の読み込みは止めない。
// ダーク設定は全モード共通（各ページの入口で1回）。
import('./themeDark.js').then(m => m.installThemeDark()).catch(() => {});
import('./bootCommon.js').then((m) => m.bootCommon()).catch(() => {});
import('./nationalApp.js').catch((error) => {
  const root = document.getElementById('app');
  root.replaceChildren();
  const message = document.createElement('p');
  message.className = 'loading error'; message.textContent = `読み込みに失敗しました：${error.message}`;
  const retry = document.createElement('button'); retry.textContent = '再読み込み';
  retry.onclick = () => location.reload(); root.append(message, retry);
});
