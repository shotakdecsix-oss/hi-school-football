// サクセスの入口。読み込みに失敗しても真っ白な画面にしない。
import('./successApp.js').catch((error) => {
  const root = document.getElementById('app');
  root.replaceChildren();
  const message = document.createElement('p');
  message.className = 'loading error'; message.textContent = `読み込みに失敗しました：${error.message}`;
  const retry = document.createElement('button'); retry.textContent = '再読み込み';
  retry.onclick = () => location.reload(); root.append(message, retry);
});
