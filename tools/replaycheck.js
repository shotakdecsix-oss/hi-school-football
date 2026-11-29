// 記録の再生の決定性: 公式戦 prepareOfficial→MatchSession→completeOfficial→保存/読込→replayInput→MatchSession の digest と入力の差を調べる。
// 使い方: node tools/replaycheck.js [自校の試合数=6] [種=32026]  環境変数 LATE=closing|power で75分に終盤の戦い方、TAC=1 で試合中の戦術変更・交代も入れる
import { newGame } from '../sim/state.js';
import { createSeason, isOwnMatch, prepareOfficial, completeOfficial } from '../sim/competitions.js';
import { baseSetup, replayInput } from '../sim/friendly.js';
import { MatchSession } from '../sim/matchSession.js';
import { serialize, deserialize } from '../sim/save.js';
const N = +process.argv[2] || 6, SEED = +process.argv[3] || 32026;
function diff(a, b, path = '', out = []) {
  if (a === b) return out;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) { out.push(path + ': ' + JSON.stringify(a)?.slice(0,60) + ' → ' + JSON.stringify(b)?.slice(0,60)); return out; }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 'bySlot' && k !== 'pos') diff(a[k], b[k], path + '.' + k, out);
  return out;
}
const world = createSeason(newGame(SEED));
const fixtures = Object.values(world.matches).filter(m => isOwnMatch(world, m)).sort((a, b) => a.day - b.day).slice(0, N);
let bad = 0;
for (const f of fixtures) {
  const w = structuredClone(world); w.clock.day = f.day;
  const session = prepareOfficial(w, baseSetup(w), f.id), m = new MatchSession(session.input);
  if (process.env.TAC) { m.advance(20 * 60 * 20); m.tactics({ ...session.input.teams[0].tactics, press: 1 }); m.substitute(9, 0); }
  if (process.env.LATE) { const {lateGameTactics}=await import('../data/lateGame.js'); m.advance(75 * 60 * 20); m.tactics(lateGameTactics(session.input.teams[0].tactics, process.env.LATE)); } // LATE=closing|power: 75分に終盤の戦い方
  m.advance(Infinity); const r = m.result();
  const done = deserialize(serialize(completeOfficial(w, session, r))), rec = done.matches[f.id];
  const rin = replayInput(rec), rep = new MatchSession(rin); rep.advance(Infinity);
  const ok = rep.result().check === rec.own.check;
  const d = diff(JSON.parse(JSON.stringify(m.input)), JSON.parse(JSON.stringify(rin)));
  if (!ok) bad++;
  console.log(f.id, 'day', f.day, ok ? 'OK' : 'NG', r.score.join('-'), ok ? '' : rec.own.check + ' vs ' + rep.result().check);
  if (d.length) console.log('  入力の差:', d.slice(0, 8).join(' | '));
}
console.log(bad ? `NG ${bad}/${fixtures.length}` : `全一致 ${fixtures.length}`); process.exit(bad ? 1 : 0);
