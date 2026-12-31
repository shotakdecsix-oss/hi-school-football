// 開発時だけ使う。実行時のビルド・依存追加はない。
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url), assets=['game.html','success.html','pro.html','national.html','game.webmanifest','render/view2d.js','render/zoneedit.js','render/view3d.js','render/motion.js','render/footwork.js','render/closeup.js','render/mocap.js','render/mocapclips.js','render/mocapfbx.js','render/looks.js','render/bubbles.js','render/nametags.js','render/sweat.js','render/theme3d.js','render/venue.js','render/venueLook.js','render/sky.js','render/vendor/three.min.js','data/person-name-materials.json'];
async function collect(dir,recursive=false) {
  for(const e of await readdir(new URL(dir,root),{withFileTypes:true})) {
    const name=`${dir}/${e.name}`;
    if(e.isDirectory()&&recursive)await collect(name,true);
    else if(e.isFile()&&/\.(js|css|png|webp)$/.test(name))assets.push(name);
  }
}
assets.push('render/downPose.js','render/celebrate.js','render/gkdive.js','render/ground.js','render/attackdir.js','render/ballview.js','render/airplay.js','render/heromark.js','render/weatherfx.js','render/ballspin.js','render/pkview.js','render/restartview.js','render/extremefx.js');
await collect('assets/guide');await collect('ui',true);await collect('sim');await collect('sim/success');await collect('sim/pro');await collect('sim/national');await collect('sim/hall');await collect('engine',true);await collect('data');await collect('data/prefs');
assets.push(...['cheer','goal','whistle-short','whistle-long','crowd-bed','pass1','pass2','shot','ui-ok','ui-select','ui-cancel','goal-net','goal-post'].map(n=>`assets/audio/${n}.mp3`));
assets.sort();const hash=createHash('sha256');
for(const path of assets){
  const data=await readFile(new URL(path,root));
  // WindowsのCRLF/配布先のLFで同じ版にする。画像・音声はバイナリのまま。
  hash.update(path);hash.update(/\.(png|webp|mp3)$/.test(path)?data:data.toString('utf8').replaceAll('\r\n','\n'));
}
const version=hash.digest('hex').slice(0,16), url=new URL('game-sw.js',root), old=(await readFile(url,'utf8')).replaceAll('\r\n','\n');
const content=old.replace(/\/\/ BEGIN ASSETS[\s\S]*?\/\/ END ASSETS/,`// BEGIN ASSETS\nconst VERSION='${version}';\nconst ASSETS=${JSON.stringify(assets,null,2)};\n// END ASSETS`);
if(process.argv.includes('--check')||!process.argv[1]?.replaceAll('\\','/').endsWith('/refreshPwa.js')) {
  if(content!==old)throw new Error('オフライン資産が古いです。node sim/test/refreshPwa.js を実行してください');
} else await writeFile(url,content);
console.log(`OK PWA ${assets.length} assets ${version}`);
