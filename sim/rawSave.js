// 3 の倍数で区切り、末尾以外に base64 のパディングが入らないようにする。
const blockSize = 24 * 1024;

function encodeBytes(bytes) {
  const parts = [];
  for (let start = 0; start < bytes.length; start += blockSize) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(start, start + blockSize))));
  }
  return parts.join('');
}

function collectBlobs(value, blobs) {
  if (!value || typeof value !== 'object' || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return;
  if (value instanceof Blob) blobs.add(value);
  else for (const child of Object.values(value)) collectBlobs(child, blobs);
}

export async function encodeRaw(data) {
  const sources = new Set(), blobs = new Map();
  collectBlobs(data, sources);
  for (const value of sources) {
    const parts = [];
    for (let start = 0; start < value.size; start += blockSize) {
      const block = await value.slice(start, start + blockSize).arrayBuffer();
      parts.push(encodeBytes(new Uint8Array(block)));
    }
    blobs.set(value, { $blob: parts.join(''), type: value.type });
  }
  return JSON.stringify(data, (_, value) => {
    // IndexedDB に残っている値を JSON.stringify の省略・丸めから守る。
    if (value === undefined) return { $undefined: true };
    if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) {
      return { $number: Object.is(value, -0) ? '-0' : String(value) };
    }
    if (value instanceof Blob) return blobs.get(value);
    if (value instanceof ArrayBuffer) return { $ab: encodeBytes(new Uint8Array(value)) };
    if (ArrayBuffer.isView(value)) {
      const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      return { $u8: encodeBytes(bytes), t: value.constructor.name };
    }
    return value;
  });
}

const viewTypes = new Map([
  DataView, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
  Int32Array, Uint32Array, Float32Array, Float64Array, BigInt64Array, BigUint64Array, globalThis.Float16Array,
].filter(Boolean).map(Type => [Type.name, Type]));

function decodeBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// Node の診断ツールでも利用できる。ゲームへの取り込み処理は経由しない。
export function decodeRaw(json) {
  const undefinedValue = Symbol();
  return JSON.parse(json, (_, value) => {
    if (!value || typeof value !== 'object') return value;
    if (value.$undefined === true) return undefinedValue;
    if (typeof value.$number === 'string') return Number(value.$number);
    if (typeof value.$blob === 'string') return new Blob([decodeBytes(value.$blob)], { type: value.type });
    if (typeof value.$ab === 'string') return decodeBytes(value.$ab);
    if (typeof value.$u8 === 'string') {
      const Type = viewTypes.get(value.t);
      if (!Type) throw new Error(`未対応のバイナリ型: ${value.t}`);
      return new Type(decodeBytes(value.$u8));
    }
    // reviver から直接 undefined を返すとプロパティが削除される。
    for (const key of Object.keys(value)) if (value[key] === undefinedValue) value[key] = undefined;
    return value;
  });
}
