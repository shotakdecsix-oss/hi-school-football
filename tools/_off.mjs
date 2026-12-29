// B282 の測定用: node tools/_off.mjs --offv 変種 （残りは sens.js の引数）
const i = process.argv.indexOf('--offv'); process.env.OFFV = i < 0 ? '' : process.argv[i + 1];
await import('./sens.js');
