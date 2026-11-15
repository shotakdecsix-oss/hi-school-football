// I/Oはここだけ。生成関数そのものはブラウザ・ファイルシステムに触れない。
const url = new URL('../data/person-name-materials.json', import.meta.url);
async function load() {
  if (globalThis.process?.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error('名前データを読み込めません。再読み込みしてください');
  return response.json();
}
const materials = await load();
for (const key of ['surnames', 'givenNames']) {
  if (!Array.isArray(materials[key]) || !materials[key].length ||
      materials[key].some(x => !x.name || !x.kana)) throw new Error('名前データの形式が不正です');
  materials[key].forEach(Object.freeze); Object.freeze(materials[key]);
}
export const NAME_MATERIALS = Object.freeze(materials);
