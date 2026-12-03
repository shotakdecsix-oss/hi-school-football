// セーブのファイルへの書き出しと読み込み（B32）。形式は高校モードの書き出し（sim/save.js の exportSave・readSaveFile）と同じ:
// セーブの JSON を gzip にした .json.gz（読み込みは gzip なしの .json も可）。保存の中身（save.js の pack・unpack）は変えない。
// 高校モードのファイル関数は高校のセーブ専用なので、同じ手順をここに持つ（sim/ 本体を変えないため）。
import { serialize, unpack } from './save.js';

const LIMIT = 32 * 1024 * 1024;
const HIGH_SCHOOL = 'hsf-save';

export async function exportSuccess(state) {
  if (typeof CompressionStream === 'undefined') throw new Error('このブラウザはgzip書き出しに対応していません');
  const stream = new Blob([serialize(state)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
const WHERE = { offer: () => '入団前', offseason: (s) => `${s.season}季オフ`, camp: (s) => `${s.season}季キャンプ`, retired: (s) => `${s.season}季引退` };
export const exportName = (state) => `サクセス_${WHERE[state.phase]?.(state) ?? `${state.season}季${state.round}節`}.json.gz`;

// ファイルを読んで確認済みの状態を返す。壊れている・別のファイル・新しい版は、理由つきの例外にする（保存領域には触れない）。
export async function readSuccessFile(file) {
  if (file.size > LIMIT) throw new Error('読み込みファイルが大きすぎます（32MBまで）');
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let stream = file.stream(), text = '';
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザはgzip読み込みに対応していません');
    stream = stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader = stream.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMIT) throw new Error('展開したセーブが大きすぎます（32MBまで）');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch (error) {
    if (error.message.includes('大きすぎ')) throw error;
    throw new Error('ファイルを読めません（壊れているか、セーブのファイルではありません）');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('ファイルを読めません（JSON ではありません）'); }
  if (data?.format === HIGH_SCHOOL) throw new Error('高校モードのセーブです。サクセスのセーブのファイルを選んでください');
  try { return unpack(data); } catch (error) {
    // 形が大きく崩れていると、検査の前に標準の例外（英語）になる。そのときは日本語の理由に直す
    if (error instanceof TypeError || error instanceof RangeError) throw new Error('セーブの内容が壊れています');
    throw error;
  }
}
// 確認画面に出す要約
export const summarize = (state) => ({ name: state.hero.name.join(' '), club: state.club?.name ?? null, season: state.season, round: state.round, phase: state.phase });
