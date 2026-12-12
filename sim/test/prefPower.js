// B92 N6 7回目〜: 県データの強さの点数化（tools/prefPower.js）。材料は石川・福井・滋賀の csv（tools/data/prefPower/）。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseCsv, shortName, scoreRow, powerOf, lowBand, buildSchools, summarize} from '../../tools/prefPower.js';

const read = f => parseCsv(readFileSync(new URL(`../../tools/data/prefPower/${f}.csv`, import.meta.url), 'utf8'));
const build = p => buildSchools(read(`${p}_all`), read(`${p}_best8`));

// csv: 引用符の中のカンマ・改行・二重引用符
assert.deepEqual(parseCsv('a,b\n"x,1","y\n""z"""\r\n'), [{a: 'x,1', b: 'y\n"z"'}]);
// 校名の短縮
assert.equal(shortName('福井県立丸岡高等学校'), '丸岡');
assert.equal(shortName('日本航空高等学校石川'), '日本航空石川');
assert.equal(shortName('金沢市立工業高等学校'), '金沢市立工業');
assert.equal(shortName('石川県立工業高等学校'), '石川県立工業');
assert.equal(shortName('近江高等学校'), '近江');
// N6 11回目: 道立は「北海道」を外す（私立は残す）・県立大学附属は県名を残す・SHO 決定の表示名
assert.equal(shortName('北海道札幌南高等学校', 'public'), '札幌南');
assert.equal(shortName('北海道栄高等学校', 'private'), '北海道栄');
assert.equal(shortName('奈良県立大学附属高等学校', 'public'), '奈良県立大学附属');
assert.equal(shortName('神村学園高等部', 'private'), '神村学園');
// 点数: 優勝4・準優勝3・ベスト4 2・ベスト8 1、全国+1、R7 1.0〜R3 0.2
const one = (y, cup, res, nat = 'なし') => ({校名: 't', [`${y}_${cup}_県予選成績`]: res, [`${y}_${cup}_全国出場`]: nat});
assert.equal(scoreRow(one('R7', '選手権', '優勝', 'あり')).total, 5);
assert.equal(scoreRow(one('R3', '総体', '準優勝')).total, 0.6);
assert.equal(scoreRow(one('R5', '総体', 'ベスト4')).total, 1.2);
assert.equal(scoreRow(one('R6', '選手権', 'ベスト8')).total, 0.8);
assert.equal(scoreRow(one('R4', '選手権', 'ベスト8外')).total, 0);
assert.throws(() => scoreRow(one('R7', '総体', '3位')));
assert.throws(() => scoreRow(one('R7', '総体', '優勝', '出場')));
assert.equal(powerOf(0), 6.6); assert.equal(powerOf(26.4), 9.2); assert.equal(powerOf(99), 9.8);
assert.deepEqual(lowBand(1), [6.5]); assert.deepEqual(lowBand(5), [6.5, 6, 5.5, 5, 4.5]);

// 3県: 校数・除外・上位・範囲・cls・決定性
for (const [p, n, excl, unmatched, top] of [
  ['ishikawa', 34, ['石川工業高等専門学校'], [], [['金沢学院大学附属', 8.7], ['星稜', 8.5], ['鵬学園', 8.3]]],
  ['fukui', 24, ['福井工業高等専門学校'], ['福井県立奥越明成高等学校'], [['丸岡', 9.2], ['福井商業', 8.5], ['北陸', 7.8]]],
  ['shiga', 48, ['滋賀県立北大津高等養護学校'], [], [['近江', 8.7], ['草津東', 8.1], ['立命館守山', 7.9]]],
  // N6 8回目: 中等教育学校は入れる・高知の閉校2校は入れない（SHO 2026-12-11）
  ['kagawa', 33, [], [], [['高松商業', 8.3], ['尽誠学園', 8.1], ['寒川', 8]]],
  ['ehime', 50, [], [], [['今治東中等教育学校', 8.3], ['帝京第五', 8.3], ['新田', 8]]],
  ['kochi', 26, [], ['高知県立高知西高等学校', '高知県立高知南高等学校'], [['高知', 8.7], ['明徳義塾', 8.2], ['高知中央', 8.1]]],
  // N6 9回目: 長崎は地区予選のみの11校を含む・熊本の上天草は含める（SHO 2026-12-11）
  ['saga', 32, [], [], [['佐賀東', 9.2], ['龍谷', 8.4], ['佐賀商業', 7.9]]],
  ['nagasaki', 46, [], [], [['長崎総合科学大学附属', 8.6], ['国見', 8.3], ['九州文化学園', 7.7]]],
  ['kumamoto', 54, [], [], [['大津', 9.6], ['ルーテル学院', 7.9], ['熊本国府', 7.7]]],
  // N6 10回目: 宮崎は五ヶ瀬中等を追加・飯野は含める・沖縄の鹿島朝日と KBC は私立・所在地空欄、ウェルネスと KBC未来は入れない（SHO 2026-12-11）
  ['oita', 36, [], [], [['大分鶴崎', 8.6], ['大分', 8.5], ['柳ヶ浦', 8]]],
  ['miyazaki', 38, [], [], [['日章学園', 9.4], ['宮崎日本大学', 8.1], ['鵬翔', 7.9]]],
  ['kagoshima', 63, [], [], [['神村学園', 9.4], ['鹿児島城西', 8.5], ['鹿児島実業', 7.7]]],
  ['okinawa', 50, [], ['ウェルネス（大会表記のまま）', 'KBC未来（大会表記のまま）'], [['那覇西', 9], ['西原', 7.7], ['名護', 7.6]]],
  // N6 11回目: 北海道は取れた地区だけ・B だけの3校を含む・水農八上は外す、奈良女子大附属中等は公立扱い、和歌山の新翔は入れない（SHO 2026-12-11）
  ['hokkaido', 120, [], [], [['札幌大谷', 8.4], ['旭川実業', 8.3], ['北海', 8.2]]],
  ['nara', 32, [], [], [['奈良育英', 9.2], ['生駒', 8], ['畝傍', 7.5]]],
  ['wakayama', 27, [], ['和歌山県立新翔高等学校'], [['近畿大学附属和歌山', 8.9], ['初芝橋本', 8.8], ['和歌山北', 8]]]
]) {
  const r = build(p);
  assert.equal(r.rows.length, n, `${p}: 校数`);
  assert.deepEqual(r.excluded, excl); assert.deepEqual(r.unmatched, unmatched);
  assert.deepEqual(r.rows.slice(0, 3).map(x => [x[0], x[3]]), top, `${p}: 上位`);
  assert.equal(new Set(r.rows.map(x => x[0])).size, n, `${p}: 校名の重複なし`);
  assert.ok(r.rows.every(x => x[3] >= 4.5 && x[3] <= 9.8 && ['public', 'private'].includes(x[2])));
  for (let i = 1; i < n; i++) assert.ok(r.rows[i - 1][3] >= r.rows[i][3], `${p}: 強い順`);
  const scored = r.detail.filter(d => d.total !== null).length, low = r.rows.slice(scored);
  assert.ok(r.rows.slice(0, scored).every(x => x[3] >= 6.6) && low.every(x => x[3] <= 6.5));
  assert.equal(low[0][3], 6.5); assert.equal(low.at(-1)[3], 4.5);
  const kinds = low.map(x => x[2]).join(','); assert.ok(!/public.*private/.test(kinds), `${p}: 下位帯は私立が先`);
  const cls = c => r.rows.filter(x => x[4] === c).length;
  assert.deepEqual([cls('◎'), cls('○'), cls('△'), cls('-')], [2, 6, 7, n - 15]);
  assert.deepEqual(build(p), r, `${p}: 決定性`);
  assert.equal(summarize(r.rows.map(x => x[3])).n, n);
}
// 地域名の指定（既存の県データは地域を県名1つにしている）
assert.ok(buildSchools(read('fukui_all'), read('fukui_best8'), {area: '福井'}).rows.every(x => x[1] === '福井'));
// 県データが道具の出力と一致（N6 8回目。#480 の3県もここで作り直した）
for (const [p, name] of [['ishikawa', '石川'], ['fukui', '福井'], ['shiga', '滋賀'], ['kagawa', '香川'], ['ehime', '愛媛'], ['kochi', '高知'], ['saga', '佐賀'], ['nagasaki', '長崎'], ['kumamoto', '熊本'], ['oita', '大分'], ['miyazaki', '宮崎'], ['kagoshima', '鹿児島'], ['okinawa', '沖縄'], ['hokkaido', '北海道'], ['nara', '奈良'], ['wakayama', '和歌山']]) {
  const {PREF} = await import(`../../data/prefs/${p}.js`);
  assert.deepEqual(PREF.schools.map(x => [...x]), buildSchools(read(`${p}_all`), read(`${p}_best8`), {area: name}).rows, `${p}: 県データ＝prefPower の出力`);
}
console.log('ok prefPower');
