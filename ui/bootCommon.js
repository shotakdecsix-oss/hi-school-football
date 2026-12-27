// 3モード（高校・サクセス・Jリーグ）共通の起動処理。新しいモードの入口もここを呼ぶ。
// 診断（diag.js）と、iOS PWA の復帰時のずれの防御（viewportGuard.js）。どちらも2回呼んでも1回分だけ動く。
import {installDiag} from './diag.js';
import {installViewportGuard} from './viewportGuard.js';
import {primeEffects} from './sound.js';
import {primeCrowdSound} from './crowdSound.js';
let audioInstalled=false;
export function bootCommon() {
  installDiag(); installViewportGuard();
  if(!audioInstalled){primeCrowdSound();primeEffects();audioInstalled=true;}
}
