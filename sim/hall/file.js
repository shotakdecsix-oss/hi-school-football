// 殿堂のファイルへの書き出しと読み込み（.json.gz。読み込みは gzip なしの .json も可）。保存領域には触れない。
// 読み込んだ中身は createHallStore().add(hall.players) で統合する。
import { pack, unpack } from './save.js';

const LIMIT = 32 * 1024 * 1024;
export const EXPORT_NAME = '殿堂.json.gz';

export async function exportHall(hall) {
  if (typeof CompressionStream === 'undefined') throw new Error('このブラウザはgzip書き出しに対応していません');
  const stream = new Blob([JSON.stringify(pack(hall))]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
export async function readHallFile(file) {
  if (file.size > LIMIT) throw new Error('読み込みファイルが大きすぎます（32MBまで）');
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let stream = file.stream(), text = '';
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザはgzip読み込みに対応していません');
    stream = stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader = stream.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, data;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMIT) throw new Error('展開したデータが大きすぎます（32MBまで）');
      text += decoder.decode(value, { stream: true });
    }
    data = JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error.message.includes('大きすぎ')) throw error;
    throw new Error('ファイルを読めません（壊れているか、殿堂のファイルではありません）');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  return unpack(data);
}
