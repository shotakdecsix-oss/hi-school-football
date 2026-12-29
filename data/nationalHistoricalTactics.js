import { normTactics } from './tactics.js';

// 日本代表 W杯8大会の戦術。docs/design/B23_歴代戦術.md。zones は6局面の配置、instrBySlot は持ち場ごとの個人指示。
// guessed は資料に記載がなく推定した項目。sources は根拠にした資料。
export const NATIONAL_HISTORICAL_TACTICS = [
  {
    year: 1998,
    label: "フランス（岡田）",
    formation: "3-5-2",
    shape: [
      [0.03, 0],
      [0.18, -0.45],
      [0.13, 0],
      [0.18, 0.45],
      [0.46, -0.85],
      [0.4, -0.3],
      [0.59, 0],
      [0.4, 0.3],
      [0.46, 0.85],
      [0.72, -0.2],
      [0.72, 0.2]
    ],
    tactics: {
      build: 0,
      tempo: 0.5,
      width: 0,
      attack: 0.5,
      risk: -0.5,
      line: -0.5,
      pressZone: -0.5,
      pressPower: 0,
      defStyle: 1,
      compact: 0,
      trap: 0,
      onWin: 1,
      onLose: 0
    },
    zones: {
      att: [
        ["0b 1b", "0c", "0d 1d", "1a 2a", "1b 1c", "2c 3c", "1c 1d", "1e 2e", "3b 3c 4c", "3c 3d 4c"],
        ["1b 2b", "1c", "1d 2d", "2a 3a", "3b 3c", "3c 4c", "3c 3d", "2e 3e", "4b 4c 5c", "4c 4d 5c"],
        ["2b", "1c 2c", "2d", "3a 4a", "3b 3c 4b", "4c 5c", "3c 3d 4d", "3e 4e", "5b 5c", "5c 5d"]
      ],
      def: [
        ["2b 2c", "1c 2c", "2c 2d", "3b", "3b 3c", "3c 4c", "3c 3d", "3d", "4b 4c", "4c 4d"],
        ["1b 2b", "1c", "1d 2d", "1a 2a", "2b 2c", "3c", "2c 2d", "1e 2e", "3b 3c 4c", "3c 3d 4c"],
        ["0b 1b", "0c", "0d 1d", "0a 1a", "1b 1c", "1c 2c", "1c 1d", "0e 1e", "2b 2c 3c", "2c 2d 3c"]
      ]
    },
    instrBySlot: {
      "2": {
        stay: -0.5
      },
      "6": {
        free: 0.5
      }
    },
    confidence: "中",
    feature: "井原が最後尾で余り、秋田と中西が相手のエースにつく。サイドも下がって5人で守り、奪ったら中田英寿から逆襲。",
    note: "アルゼンチン戦とクロアチア戦が基準。相手ボールの時間が長かった。",
    evidence: {
      formation: "Y",
      attack: "P",
      defence: "Y"
    },
    guessed: [
      "守備の開始位置の細かい高さ",
      "名波を左、山口を右に置くこと"
    ],
    sources: [
      "https://www.irishtimes.com/sport/batistuta-strike-overrides-lapses-1.163285",
      "https://ussoccerhistory.org/wp-content/uploads/2025/01/c1bvf4qaz3xyckdrpt51-compressed.pdf",
      "https://soccersystem.client.jp/1998_3-4-1-2.html",
      "https://jleagueregista.com/?p=12917",
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/01/13/post_2/?page=3",
      "https://footwall.club/surgerytowatchfootball/13022",
      "https://www.footballchannel.jp/2020/04/06/post369637/2/"
    ]
  },
  {
    year: 2002,
    label: "日韓（トルシエ）",
    formation: "3-5-2",
    shape: [
      [0.03, 0],
      [0.18, -0.42],
      [0.18, 0],
      [0.18, 0.42],
      [0.46, -0.85],
      [0.38, -0.25],
      [0.59, 0],
      [0.38, 0.25],
      [0.46, 0.85],
      [0.72, -0.2],
      [0.72, 0.2]
    ],
    tactics: {
      build: 0.5,
      tempo: 0.5,
      width: 0,
      attack: 0,
      risk: 0,
      line: 0.5,
      pressZone: 0.5,
      pressPower: 0.5,
      defStyle: -0.5,
      compact: 0.5,
      trap: 0,
      onWin: 0.5,
      onLose: 0
    },
    zones: {
      att: [
        ["0b 1b", "0c 1c", "0d 1d", "1a 2a", "1b 1c", "2c 3c", "1c 1d", "1e", "3b 3c 4c", "3c 3d 4c"],
        ["1b 2b", "1c 2c", "1d 2d", "2a 2b 3a", "2b 2c", "3c 4c", "2c 2d 3d", "2e", "4b 4c 5c", "4c 4d 5c"],
        ["2b", "2c", "2d", "3a 3b 4a", "2c 3c", "4c 5c", "3c 3d 4d", "2e 3e", "5b 5c", "5c 5d"]
      ],
      def: [
        ["2b", "2c", "2d", "3b", "3b 3c", "3c 4c", "3c 3d", "3d", "4b 4c", "4c 4d"],
        ["1b 2b", "1c 2c", "1d 2d", "2b", "2b 2c", "3c", "2c 2d", "2d", "3b 3c 4c", "3c 3d 4c"],
        ["0b 1b", "0c 1c", "0d 1d", "1b", "0c 1b 1c", "1c 2c", "0c 1c 1d", "1d", "2b 2c 3c", "2c 2d 3c"]
      ]
    },
    instrBySlot: {
      "6": {
        free: 0.5
      },
      "7": {
        stay: 0.5
      }
    },
    confidence: "中",
    feature: "3人が横一列で並ぶフラット3。前から追って中盤で奪い、すぐ裏へ。左の小野がボールを持ち、稲本が飛び出す。",
    note: "ロシア戦の終盤は5バックで守った。右の先発は初戦だけ市川。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "Y"
    },
    guessed: [
      "戸田を左、稲本を右に置くこと",
      "攻撃の細かい立ち位置"
    ],
    sources: [
      "https://soccersystem.client.jp/2002_3-5-2.html",
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/01/14/02/?page=2",
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/06/04/202002/?page=2",
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/06/04/202002/?page=3",
      "https://dime.jp/genre/2125809/2/",
      "https://www.footballchannel.jp/2016/08/17/post169624/4/",
      "https://number.bunshun.jp/articles/-/830943",
      "https://footwall.club/surgerytowatchfootball/13022",
      "https://www.sportinglife.com/football/live/57422/japan-vs-belgium/stats"
    ]
  },
  {
    year: 2006,
    label: "ドイツ（ジーコ）",
    formation: "4-3-1-2",
    shape: [
      [0.03, 0],
      [0.22, -0.8],
      [0.18, -0.27],
      [0.18, 0.27],
      [0.22, 0.8],
      [0.38, -0.25],
      [0.38, 0.25],
      [0.58, -0.24],
      [0.58, 0.24],
      [0.72, -0.22],
      [0.72, 0.22]
    ],
    tactics: {
      build: -0.5,
      tempo: 0.5,
      width: 0,
      attack: 0,
      risk: 0.5,
      line: -0.5,
      pressZone: 0,
      pressPower: -0.5,
      defStyle: 0,
      compact: -0.5,
      trap: 0,
      onWin: 0,
      onLose: 0
    },
    zones: {
      att: [
        ["0a 1a", "0b 0c 1b", "0c 0d 1d", "0e 1e", "1b 1c", "1c 1d", "2b 2c", "2c 2d", "3b 3c 4b", "3c 3d 4d"],
        ["2a 3a", "1b 2b 2c", "1d 2c 2d", "2e 3e", "2b 2c", "2c 2d", "3b 3c", "3c 3d", "4b 5b 5c", "4d 5c 5d"],
        ["3a 4a", "2b 2c", "2c 2d", "3e 4e", "3b 3c", "3c 3d", "4b 4c", "4c 4d", "5b 5c", "5c 5d"]
      ],
      def: [
        ["2b", "2b 2c", "2c 2d", "2d", "3b 3c", "3c 3d", "3c 4b 4c", "3c 4c 4d", "4b 4c", "4c 4d"],
        ["1b 2b", "1c 2b 2c", "1c 2c 2d", "1d 2d", "2b 2c", "2c 2d", "3b 3c", "3c 3d", "3b 3c 4c", "3c 3d 4c"],
        ["0b 1b", "0b 0c 1c", "0c 0d 1c", "0d 1d", "1b 1c", "1c 1d", "2b 2c", "2c 2d", "2b 2c 3c", "2c 2d 3c"]
      ]
    },
    instrBySlot: {
      "8": {
        free: 0.5
      }
    },
    confidence: "中",
    feature: "中村と小笠原が中央に寄り、パスで崩す。幅を作るのは両サイドバックだけ。守りは下がりがちで、外と中盤の裏が空く。",
    note: "初戦のオーストラリア戦は3-5-2。守りの弱点も当時のまま再現。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "Y"
    },
    guessed: [
      "パスの速さ（弱くしないための調整）",
      "中村を右に置くこと",
      "守備の配置の一部"
    ],
    sources: [
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/01/15/post_3/",
      "https://www.ussoccerhistory.org/wp-content/uploads/2025/01/ddjn8odoi3vcgscxqds3-compressed.pdf",
      "https://zico.cocolog-nifty.com/news/relatorio/re060612.html",
      "https://soccersystem.client.jp/2006_4-4-2.html",
      "https://note.com/bossizm/n/n0acf3249dd0d",
      "https://footwall.club/surgerytowatchfootball/13022",
      "https://kazu-works.com/football_blog/blog_detail/?id=307",
      "https://japantimes.co.jp/sports/2005/12/15/soccer/world-cup/brazil-analysts-focus-on-japan",
      "https://www.espn.co.uk/football/match/_/gameId/191945/croacia-japao"
    ]
  },
  {
    year: 2010,
    label: "南アフリカ（岡田）",
    formation: "4-1-4-1",
    tactics: {
      build: 1,
      tempo: 0,
      width: 0,
      attack: 0,
      risk: 0,
      line: -0.5,
      pressZone: -0.5,
      pressPower: 0.5,
      defStyle: -0.5,
      compact: 0,
      trap: 0,
      onWin: 1,
      onLose: -0.5
    },
    zones: {
      att: [
        ["0a 1a", "0b 1b", "0d 1d", "0e 1e", "1c", "2a", "1b 2b", "1d 2d", "2e", "3c"],
        ["1a 2a", "1b 1c 2b", "1c 1d 2d", "1e 2e", "1c 2c", "3a", "2b 3b", "2d 3d", "3e", "4c"],
        ["2a", "2b 2c", "2c 2d", "2e", "2c 3c", "4a", "3b", "3d", "4e", "4c 5c"]
      ],
      def: [
        ["1b 2b", "1b 1c 2c", "1c 1d 2c", "1d 2d", "2c", "3b", "3b 3c", "3c 3d", "3d", "4c"],
        ["1b", "1b 1c", "1c 1d", "1d", "1c 2c", "2b", "2c 3b 3c", "2c 3c 3d", "2d", "3c 4c"],
        ["0b", "0b 0c 1c", "0c 0d 1c", "0d", "1c", "1a 1b", "1b 1c 2c", "1c 1d 2c", "1d 1e", "2c 3c"]
      ]
    },
    instrBySlot: {
      "1": {
        stay: -0.5
      },
      "4": {
        stay: -0.5
      }
    },
    confidence: "高",
    feature: "自陣に4人と4人の列を作り、間を阿部が埋める。奪ったら本田が前で収め、大久保と松井が外から仕掛ける。",
    note: "デンマーク戦は4-2-3-1で始め、15分ほどで元に戻した。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "Y"
    },
    guessed: [
      "組み立ての立ち位置",
      "ロングボールの強さ（弱くしないための調整）"
    ],
    sources: [
      "https://sports.yahoo.co.jp/column/detail/201008190003-spnavi",
      "https://number.bunshun.jp/articles/-/32419",
      "https://number.bunshun.jp/articles/-/32338",
      "https://number.bunshun.jp/articles/-/29767",
      "https://ballverliebt.substack.com/p/day-14-e-disziplin-schlagt-planlosigkeit",
      "https://extratime.com/articles/3723/tactics-board-day-4",
      "https://bleacherreport.com/articles/412963-paraguay-versus-japan-world-cup-2010-match-preview",
      "https://soccersystem.client.jp/2010_4-3-3.html",
      "https://www.espn.com/soccer/team-stats/_/gameId/264056"
    ]
  },
  {
    year: 2014,
    label: "ブラジル（ザッケローニ）",
    formation: "4-2-3-1",
    tactics: {
      build: -0.5,
      tempo: 0,
      width: 0,
      attack: 0.5,
      risk: 0.5,
      line: 0.5,
      pressZone: 0.5,
      pressPower: 0.5,
      defStyle: 0,
      compact: 0,
      trap: 0,
      onWin: 0.5,
      onLose: 0
    },
    zones: {
      att: [
        ["0a 1a", "0b 0c 1b", "0c 0d 1d", "0e 1e", "1b 1c", "1c 1d", "2b 3b", "2c 3c", "2d 3d", "3c 4c"],
        ["2a 3a", "1b 2b 2c", "1d 2c 2d", "2e", "2b", "2c 2d", "3b 3c", "3c 4c", "3d 4d", "4c 5c"],
        ["4a", "2b 2c", "2c 2d", "3e", "3b", "2d 3c 3d", "4b 4c", "4c", "5d", "5c"]
      ],
      def: [
        ["2b", "2b 2c", "2c 2d", "2d", "3b 3c", "3c 3d", "3b 4b", "4b 4c", "3d 4d", "4c 4d"],
        ["1b 2b", "1c 2b 2c", "1c 2c 2d", "1d 2d", "2b 2c", "2c 2d", "3b", "3b 3c 4c", "3d", "3c 3d 4c"],
        ["0b 1b", "0b 0c 1c", "0c 0d 1c", "0d 1d", "1b 1c", "1c 1d", "1b 2b", "2b 2c 3c", "1d 2d", "2c 2d 3c"]
      ]
    },
    instrBySlot: {
      "1": {
        stay: 0.5
      },
      "7": {
        free: 0.5
      },
      "8": {
        free: 0.5
      }
    },
    confidence: "中",
    feature: "左に集まって短くつなぎ、中へ入る香川の外を長友が駆け上がる。仕上げは右から走り込む岡崎。",
    note: "初戦は押し込まれて支配率42%。残る2試合は6割以上持ったが、逆襲に弱かった。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "Y"
    },
    guessed: [
      "寄せの強さ",
      "ラインの高さ（狙いと実際が違う）"
    ],
    sources: [
      "https://sports.yahoo.co.jp/column/detail/201407080004-spnavi?p=2",
      "https://www.nippon.com/ja/column/g00178/",
      "https://www.fourfourtwo.com/features/aurier-goes-zero-hero-how-stats-zone-saw-ivory-coast-2-1-japan",
      "https://pal-9999.hatenablog.com/entry/2014/06/06/042031",
      "https://www.rrr3k.com/entry/2020/05/13/100023",
      "https://www.soccer-king.jp/news/japan/national/20140616/201077.html",
      "https://www.fourfourtwo.com/features/party-poopers-greece-grind-out-draw-how-stats-zone-saw-japan-0-0-greece",
      "https://www.fourfourtwo.com/us/features/rodriguez-martinez-send-blue-samurai-home-how-stats-zone-saw-japan-1-4-colombia",
      "https://number.bunshun.jp/articles/-/821027"
    ]
  },
  {
    year: 2018,
    label: "ロシア（西野）",
    formation: "4-2-3-1",
    tactics: {
      build: -0.5,
      tempo: 0,
      width: 0,
      attack: 0.5,
      risk: 0,
      line: 0.5,
      pressZone: 0,
      pressPower: 0.5,
      defStyle: 0,
      compact: 0.5,
      trap: 0,
      onWin: 1,
      onLose: 0
    },
    zones: {
      att: [
        ["0a 1a", "0b 0c 1b", "0c 0d 1d", "0e 1e", "0c 1c", "1c 1d", "2b 3a 3b", "2c 3c", "2d 3d 3e", "3c"],
        ["2a 3a", "1b 2b 2c", "1d 2c 2d", "2e 3e", "1c 2c", "2c 2d 3c", "3b 4b", "4c", "3d 4d", "4c 5c"],
        ["3a 4a", "2b 2c", "2c 2d", "3e 4e", "2c 3c", "3c 3d", "4b", "4c 5c", "4d", "5c"]
      ],
      def: [
        ["2b", "2b 2c", "2c 2d", "2d", "3b 3c", "3c 3d", "3b 4b", "4b 4c", "3d 4d", "4c 4d"],
        ["1b 2b", "1c 2b 2c", "1c 2c 2d", "1d 2d", "2b 2c", "2c 2d", "2b 3b", "3b 3c 4c", "2d 3d", "3c 3d 4c"],
        ["0b 1b", "0b 0c 1c", "0c 0d 1c", "0d 1d", "1b 1c", "1c 1d", "1b 2b", "2b 2c 3c", "1d 2d", "2c 2d 3c"]
      ]
    },
    instrBySlot: {
      "1": {
        stay: 0.5
      },
      "4": {
        stay: 0.5
      },
      "8": {
        free: 0.5
      }
    },
    confidence: "高",
    feature: "長谷部が下りて組み立て、柴崎が縦へ。乾と原口が中に入ると、サイドバックが外を追い越す。奪えば速攻。",
    note: "ポーランド戦は先発6人を替えて4-4-2。ベルギー戦はリード後に下がった。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "Y"
    },
    guessed: [
      "長谷部を左、柴崎を右に置くこと"
    ],
    sources: [
      "https://learning.coachesvoice.com/?p=7338",
      "https://learning.coachesvoice.com/classic-matches-belgium-3-japan-2/",
      "https://totalfootballanalysis.com/match-analysis/fifa-world-cup-2018-japan-v-senegal",
      "https://www.hakuhodo.co.jp/magazine/48738/"
    ]
  },
  {
    year: 2022,
    label: "カタール（森保）",
    formation: "3-4-2-1",
    tactics: {
      build: 0,
      tempo: 0.5,
      width: 0.5,
      attack: 0,
      risk: 0,
      line: -0.5,
      pressZone: -0.5,
      pressPower: 0,
      defStyle: 0,
      compact: 0.5,
      trap: 0,
      onWin: 1,
      onLose: 0
    },
    zones: {
      att: [
        ["0b 1b", "0c", "0d 1d", "1a 2a", "1b 1c", "1c 1d", "1e 2e", "2b 3b", "2d 3d", "3c 4c"],
        ["1b 2b", "1c", "1d 2d", "3a", "2b 2c", "2c 2d", "3e", "3b 4b", "3d 4d", "4c 5c"],
        ["2b", "2c", "2d", "4a 5a", "3b 3c", "3c 3d", "4e 5e", "4b 5b", "4d 5d", "5c"]
      ],
      def: [
        ["1b 2b", "1c", "1d 2d", "3a 3b", "3b 3c", "3c 3d", "3d 3e", "4b", "4d", "4c 5c"],
        ["1b 1c 2b", "1c", "1c 1d 2d", "1a 1b", "2b 2c", "2c 2d", "1d 1e", "2b 3b", "2d 3d", "3c"],
        ["0b 0c 1b", "0c", "0c 0d 1d", "0a 0b", "1b 1c", "1c 1d", "0d 0e", "1b 2b", "1d 2d", "2c 3c"]
      ]
    },
    instrBySlot: {
      "4": {
        stay: 0.5
      },
      "7": {
        stay: 0.5
      }
    },
    confidence: "高",
    feature: "5-4-1で狭く守り、奪ったら伊東と三笘の外へ一気に出る。ボールは相手に持たせる。",
    note: "ドイツ戦の前半とコスタリカ戦の前半は4-2-3-1。後半の入りの激しいプレスは短時間。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "Y"
    },
    guessed: [
      "時間帯で変わる守り方を1つにまとめたこと"
    ],
    sources: [
      "https://totalfootballanalysis.com/match-analysis/fifa-world-cup-2022-how-japan-tamed-spain-to-reach-the-round-of-16-tactical-analysis",
      "https://learning.coachesvoice.com/cv/germany-japan-world-cup-2022-tactics/",
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/12/06/post_203/?page=2",
      "https://sportiva.shueisha.co.jp/clm/football/jfootball/2022/11/29/post_189/?page=3",
      "https://supersport.com/football/fifa-world-cup-2022/news/f865d4d6-7110-49af-9af9-2c7d7a81754a/japan-v-croatia-what-the-stats-say"
    ]
  },
  {
    year: 2026,
    label: "北中米（森保）",
    formation: "3-4-2-1",
    tactics: {
      build: -0.5,
      tempo: 0.5,
      width: 0,
      attack: 0,
      risk: 0,
      line: -0.5,
      pressZone: -0.5,
      pressPower: 0,
      defStyle: 0,
      compact: 0,
      trap: 0,
      onWin: 0.5,
      onLose: 0
    },
    zones: {
      att: [
        ["1a 1b", "0c", "0d 1d", "2a", "0b 0c", "1c", "2e", "2b 3b 3c", "2d 3c 3d", "3c"],
        ["2a 2b", "1c", "1d 2d", "3a 4a", "1b 1c", "2c 2d", "3e 4e", "4b", "4d", "4c"],
        ["2b 3b", "2c", "2d", "4a", "3c", "3d", "4e", "5b", "5d", "5c"]
      ],
      def: [
        ["1b 1c 2c", "1c", "1c 1d 2c", "3b", "2b 2c 3c", "2c 2d 3c", "3d", "3b 3c 4b", "3c 3d 4d", "4c"],
        ["1b 1c", "1c", "1c 1d", "2b", "2b 2c", "2c 2d", "2d", "3b 3c", "3c 3d", "3c 4c"],
        ["0b 0c", "0c", "0c 0d", "1a 1b", "1b 1c", "1c 1d", "1d 1e", "2b 2c", "2c 2d", "3c"]
      ]
    },
    instrBySlot: {
      "1": {
        stay: 0.5
      }
    },
    confidence: "中",
    feature: "ボランチが下りて4人で組み立て、左CBの伊藤が前へ。両サイドが幅を取る。守りは低い位置で待ち、奪ったら速く前へ。",
    note: "オランダ戦とブラジル戦は低く守って速攻、チュニジア戦は支配率66%で前から奪った。",
    evidence: {
      formation: "Y",
      attack: "Y",
      defence: "P"
    },
    guessed: [
      "パスの速さ（弱くしないための調整）",
      "下りるボランチを左に置くこと",
      "守備の配置の一部"
    ],
    sources: [
      "https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M76-BRA-V-JPN.pdf",
      "https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M36-TUN-V-JPN.pdf",
      "https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M57-JPN-V-SWE.pdf",
      "https://www.espn.com/soccer/team-stats/_/gameId/760425",
      "https://trymso.substack.com/p/playiq-world-cup-japans-offensive",
      "https://www.foxsports.com/stories/soccer/japan-tunisia-world-cup-4-takeaways",
      "https://footballdatalab.jp/japan-sweden-analysis-2026/",
      "https://www.tv-tokyo.co.jp/sports/articles/2026/06/042004.html",
      "https://www.fotmob.com/ja/leagues/77/stats/season/24254/teams/possession_percentage_team/team/6715/japan"
    ]
  }
].map(({ year, label, tactics, ...entry }) => ({
  ...entry, year, id: `jpn-wc-${year}`, name: `${year} ${label}`, mode: 'national', modes: ['national'], version: 1, tactics: normTactics(tactics),
}));
