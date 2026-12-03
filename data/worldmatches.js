// B39: 大会・チーム・選手の表示名はこのファイルで置き換える。
// 選手は陣形のスロット順に [背番号, 表示名, 突出した能力]。実測能力ではなく比較観戦用。
export const WORLD_MATCHES = [
  {
    id: 'world-1', title: '2022 ワールドカップ決勝風', teams: [
      {
        name: 'アルゼンチン', formation: '4-3-3',
        kit: {main:'#ffffff', mainPat:'v', mainSub:'#71bde9', alt:'#5144a5'},
        tactics: {build:-.55, width:.4, pressPower:.45, onWin:.65},
        players: [
          [23,'E. マルティネス','GK1 GKR'], [3,'タグリアフィコ','TCK WRK'], [19,'オタメンディ','HED MRK'],
          [13,'ロメロ','TCK ANT'], [26,'モリーナ','ACC OFF'], [20,'マクアリスター','PAS VIS'],
          [24,'E. フェルナンデス','LNG PAS'], [7,'デ・パウル','WRK STM'], [11,'ディ・マリア','DRI CRS'],
          [9,'J. アルバレス','OFF WRK'], [10,'メッシ','DEC VIS PAS DRI'],
        ],
      }, {
        name: 'フランス', formation: '4-2-3-1',
        kit: {main:'#192951', alt:'#ffffff'},
        tactics: {tempo:.55, width:.4, onWin:.85, onLose:-.4, line:-.15},
        players: [
          [1,'ロリス','GKR GK1'], [22,'T. エルナンデス','ACC SPD'], [18,'ウパメカノ','STR SPD'],
          [4,'ヴァラン','ANT HED'], [5,'クンデ','TCK MRK'], [14,'ラビオ','WRK STM'],
          [8,'チュアメニ','POS TCK'], [10,'エムバペ','SPD ACC OFF'], [7,'グリーズマン','VIS PAS WRK'],
          [11,'デンベレ','DRI ACC'], [9,'ジルー','HED STR'],
        ],
      },
    ],
  }, {
    id: 'world-2', title: '2023 チャンピオンズリーグ決勝風', teams: [
      {
        name: 'マンチェスター・シティ', formation: '3-4-2-1',
        kit: {main:'#83c9ee', alt:'#ffffff'},
        tactics: {build:-.8, width:.55, tempo:.2, pressZone:.45, onLose:.65},
        players: [
          [31,'エデルソン','GKD LNG'], [6,'アケ','MRK TCK'], [3,'R. ディアス','POS LDR'],
          [25,'アカンジ','SPD ANT'], [10,'グリーリッシュ','TRP DRI'], [16,'ロドリ','DEC PAS POS'],
          [5,'ストーンズ','PAS DEC'], [20,'B. シウバ','DRI WRK'], [8,'ギュンドアン','OFF CMP'],
          [17,'デ・ブライネ','VIS PAS CRS'], [9,'ハーランド','OFF SHT STR'],
        ],
      }, {
        name: 'インテル', formation: '3-5-2',
        kit: {main:'#23489a', mainPat:'v', mainSub:'#171922', alt:'#ffffff'},
        tactics: {width:.75, compact:.7, onWin:.6, pressPower:.6, defStyle:.35},
        players: [
          [24,'オナナ','GKD GKR'], [95,'バストーニ','LNG PAS'], [15,'アチェルビ','POS HED'],
          [36,'ダルミアン','TCK ANT'], [32,'ディマルコ','CRS SET'], [20,'チャルハノール','LNG SET'],
          [77,'ブロゾヴィッチ','STM POS'], [23,'バレッラ','PAS WRK'], [2,'ダンフリース','SPD OFF'],
          [10,'L. マルティネス','SHT OFF'], [9,'ジェコ','HED CMP'],
        ],
      },
    ],
  }, {
    id: 'world-3', title: '2020 チャンピオンズリーグ決勝風', teams: [
      {
        name: 'パリ・サンジェルマン', formation: '4-3-3',
        kit: {main:'#182649', alt:'#ffffff'},
        tactics: {tempo:.55, onWin:.85, compact:.5, line:-.15},
        players: [
          [1,'ナバス','GKR GK1'], [14,'ベルナト','TRP OFF'], [3,'キンペンベ','STR TCK'],
          [2,'チアゴ・シウバ','ANT POS'], [4,'ケーラー','SPD TCK'], [21,'エレーラ','WRK PAS'],
          [5,'マルキーニョス','ANT POS'], [8,'パレデス','PAS LNG'], [7,'エムバペ','SPD ACC OFF'],
          [10,'ネイマール','DRI VIS TRP'], [11,'ディ・マリア','DRI CRS'],
        ],
      }, {
        name: 'バイエルン', formation: '4-2-3-1',
        kit: {main:'#d22240', alt:'#ffffff'},
        tactics: {line:.75, pressZone:.75, pressPower:.75, onLose:.75, tempo:.5},
        players: [
          [1,'ノイアー','GK1 GKD GKR'], [19,'デイヴィス','SPD ACC'], [27,'アラバ','LNG PAS'],
          [17,'ボアテング','LNG STR'], [32,'キミッヒ','PAS VIS CRS'], [6,'チアゴ','TRP PAS DEC'],
          [18,'ゴレツカ','STR STM'], [29,'コマン','ACC DRI'], [25,'ミュラー','OFF ANT'],
          [22,'ニャブリ','SHT ACC'], [9,'レヴァンドフスキ','SHT HED CMP'],
        ],
      },
    ],
  }, {
    id: 'world-4', title: '2024 EURO決勝風', teams: [
      {
        name: 'スペイン', formation: '4-3-3',
        kit: {main:'#c62132', alt:'#f1e779'},
        tactics: {build:-.75, width:.8, attack:.55, onLose:.5},
        players: [
          [23,'ウナイ・シモン','GKC GKD'], [24,'ククレジャ','WRK TCK'], [14,'ラポルト','LNG POS'],
          [3,'ル・ノルマン','HED MRK'], [2,'カルバハル','ANT CRS'], [8,'ファビアン・ルイス','VIS PAS'],
          [16,'ロドリ','DEC PAS POS'], [10,'ダニ・オルモ','TRP OFF'], [17,'N. ウィリアムズ','ACC DRI'],
          [7,'モラタ','OFF HED'], [19,'ヤマル','DRI VIS CRS'],
        ],
      }, {
        name: 'イングランド', formation: '4-2-3-1',
        kit: {main:'#ffffff', alt:'#53266c'},
        tactics: {compact:.8, defStyle:.55, onWin:.45, line:-.35},
        players: [
          [1,'ピックフォード','GKR LNG'], [3,'ショー','CRS TRP'], [6,'グエイ','TCK MRK'],
          [5,'ストーンズ','PAS DEC'], [2,'ウォーカー','SPD ACC'], [4,'ライス','TCK POS'],
          [26,'メイヌー','TRP CMP'], [11,'フォーデン','TRP DRI'], [10,'ベリンガム','OFF WRK'],
          [7,'サカ','DRI CRS'], [9,'ケイン','SHT VIS HED'],
        ],
      },
    ],
  },
];
