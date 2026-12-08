// 代表の相手国の架空の選手名の素材（B93）。言語圏ごと、カタカナ。実在の選手・監督の名前は入れない。
// 2つの形: { s, e } は姓だけ（語幹×語尾で作る）。{ f, a, b } は「姓 名」の順の言語圏（姓 × 名の前半＋後半）。
// 1チーム25人なので、どの言語圏も25通り以上が要る。名札は8文字まで（sim/test/ntNames.js が検査）。
const sur = (s, e) => ({ s: s.split(' '), e: e.split(' ') });
const full = (f, a, b) => ({ f: f.split(' '), a: a.split(' '), b: b.split(' ') });

export const NAME_POOLS = {
  korea: full('キム イ パク チェ チョン カン チョ ユン チャン イム ハン オ', 'ドン ソン ジェ ミン ヒョン テ', 'ギュ ファン ウォン ビン チャン ソプ'),
  china: full('ワン リー チャン リウ チェン ヤン ホアン チャオ ウー ジョウ シュー スン', 'ジー ズー ユー ハオ ミン ジュン', 'ホン ルイ ポン シュエン タオ カイ'),
  vietnam: full('グエン チャン レ ファム ホアン ヴー ダン ブイ ドー ゴー', 'ミン ヴァン ドゥック クアン タイン フー', 'カイン ロック タット ヒエウ ビン キエン'),
  thailand: sur('スリ ウィチャ チャイヤ ポンサ タナ キッティ ソムバ ナロン', 'ワット ポーン チャイ ラット ウォン シット'),
  indonesia: sur('ウィジャ サプト ヌグロ プラタ ハルヨ スティア クルニア フィルマ', 'ント ノ ワン ディ ユダ サリ'),
  philippines: sur('バルサ マカラ ダリサ ルマン カバル サロン パグダ タンガ', 'モス ン ヤン ガン リオ ノ'),
  india: sur('ラジェ ヴィクラ スレン ナレシュ プラカ ディネ アナン ハリ', 'ワル ナート デーヴ パル カント ジート'),
  arabic: sur('ハルビ ザフラ ナッサ サイダ ラシェ カリム マンス ファリ', 'ニー ウィ ディ ーン ティ ミー'),
  maghreb: sur('ベンサ ベンカ ベンラ ブーザ ブーラ アムラ ザルー ハッダ', 'ディ ウィ ニ ミ ジ リ'),
  persian: sur('ラヒム カリム ジャファ ホセイ ナザリ サーデ ミルザ ファルハ', 'ザーデ ネジャド ニア ヴァンド プール マンド'),
  centralasia: sur('トゥルス ラフマ ユルダ アブドゥ イスマ ノルマ エルガ サイド', 'ノフ リエフ ベコフ ハノフ トフ ムラトフ'),
  turkey: sur('ヤルチュ オズギュ アクビュ デニズ ギュン トプラ カラベ エルディ', 'カヤ ソイ カン オウル テキン バシュ'),
  english: sur('アッシュ ブラム ウィン ハーロ ソーン レイヴン ケンド マール', 'クロフト ウェル ミア ストウ ゲート モント'),
  french: sur('ボーヴ シャルメ ドゥヴォ モンテル ルヴェ ジョス ペルネ ヴォクラ', 'ール ニエ ロー ディエ ック ランジュ'),
  dutch: sur('ファンホル ブルー ハーゲ デ・ウィン フェル スタイ クライ モール', 'ベルフ マンス ホーフ ダイク スト ヴェン'),
  german: sur('アイヘン ブラント リンデ シュタイ ヴァイス グリュン ローゼン ケルン', 'ホルツ バウム フェルト ドルフ ハーゲン ベック'),
  italian: sur('ベルガ マルヴェ フェッロ カスタ ロンコ ヴィゴ サルト グリゾ', 'リーニ ゼッティ ロッティ ネッリ ンツィ ヴァーニ'),
  spanish: sur('アルボ ベンタ モルデ サルダ オルビ ペニャ ロデス カンベ', 'ーラ ネーロ ステス ビオ ランテ ーダス'),
  portuguese: sur('カルミ ロウザ ファジェ ペイナ ヴェロ サンディ トリゴ モンサ', 'ーリャ ンテス ドーゾ ネイロ ヴァン シーラ'),
  balkan: sur('ゴルバ ミリュ ラドミ スタニ ヴェセ ブラド ドラゴ トミス', 'リッチ ニッチ ヴァツ シェク ロヴィチ ンチッチ'),
  nordic: sur('フィエル トルネ ヴェスト ソルヴェ グラン ミュル ラーネ ハウグ', 'クヴィン ストレム ホルト ルンド ヴィーク ダール'),
  polish: sur('ヴェルボ ノヴァル ザレフ ドンブロ ヴィシニ ソコウォ グラボ ヤブウォ', 'スキ フスキ チク ヴィチ ニク レク'),
  ukrainian: sur('ホロデ ベレゾ ヤヴォレ ドロシェ クリメ ストリレ パヴレ ザイチェ', 'ンコ ツキー ヴィチ ンチュク ヴェツ ンシキー'),
  westafrica: sur('ドゥンベ ファトゥ マンサ ケバ ソリ ヤタ バンゴ ニャマ', 'ンベレ ガロ ッセ ディオ マン ンテ'),
  anglowestafrica: sur('オビナ アデク チュクウ エゼン アキン クワベ オフォル イベ', 'ンナ レイェ メカ ソン ディメ ワレ'),
  southafrica: sur('マディ ンクベ ゼラ シボ モタ ホロ ンドレ ラデ', 'ペラ ンドラ ニャネ ベコ ザネ ングワ'),
  fiji: sur('ラトゥ ナイカ ヴァカ タウラ セル ワンガ ブリ コロイ', 'ヴ ンガ ナウ レヴ タンギ ドゥア'),
};

// data/nations.js の id → 言語圏（日本以外の全ての国）
const groups = {
  korea: 'kor prk', china: 'chn', vietnam: 'vie', thailand: 'tha', indonesia: 'idn', philippines: 'phi', india: 'ind',
  arabic: 'ksa qat jor irq uae oma bhr kuw syr pal lbn egy', maghreb: 'mar alg tun', persian: 'irn tjk', centralasia: 'uzb kgz', turkey: 'tur',
  english: 'aus eng sco usa can nzl jam', french: 'fra hai', dutch: 'ned bel', german: 'ger aut sui', italian: 'ita',
  spanish: 'esp arg uru col ecu par per chi ven bol mex crc pan hon slv', portuguese: 'por bra', balkan: 'cro srb', nordic: 'den swe nor',
  polish: 'pol', ukrainian: 'ukr', westafrica: 'sen civ mli cmr cod', anglowestafrica: 'nga gha', southafrica: 'rsa', fiji: 'fij',
};
export const NATION_LANG = Object.fromEntries(Object.entries(groups).flatMap(([lang, ids]) => ids.split(' ').map((id) => [id, lang])));
