// B165/B197: 戦術・試合前の縦幅を詰める見た目。game.html を変えずに読み込む
if(typeof document!=='undefined'&&!document.querySelector('link[data-compact-top]')){
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=new URL('./compactTop.css',import.meta.url).href;link.dataset.compactTop='';
  document.head.append(link);
}
