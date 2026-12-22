// データの取得に失敗した場合にも真っ白な画面にしない。
// ダーク設定は全モード共通（各ページの入口で1回）。
import('./themeDark.js').then(m => m.installThemeDark()).catch(() => {});
import('./app.js').catch(error => {
  const root = document.getElementById('app');
  root.replaceChildren();
  const message = document.createElement('p');
  message.className = 'loading error'; message.textContent = `読み込みに失敗しました：${error.message}`;
  const retry = document.createElement('button'); retry.textContent = '再読み込み';
  retry.onclick = () => location.reload(); root.append(message, retry);
});
