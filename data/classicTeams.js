import { EXTRA_CLASSIC_NAMES, EXTRA_CLASSIC_TACTICS } from './classicTeamsExtra.js';

// 歴代の名チーム。解説と戦術は ID で結ぶ。試合の値は今後の測定で見直す。
export const CLASSIC_TEAM_NAMES = {
  ...EXTRA_CLASSIC_NAMES,
  "classic-1931-wm": {
    "name": "アーセナル 1930年代（チャップマン）",
    "group": "世界",
    "why": "3人目のDFを置くWMを広め、引いて守って長いパスで逆襲する形を完成させた。",
    "how": "引いて待ち、奪ったら両ウイングへ長いパス。2人のインサイドFWが下がって中盤を四角にする。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "幅"
    ],
    "sources": [
      "si-pragmatism",
      "ars-wm",
      "wiki-formation"
    ]
  },
  "classic-1953-false9": {
    "name": "ハンガリー代表 1953（セベシュ）",
    "group": "世界",
    "why": "センターFWが中盤へ下がり、WMのマークを壊した。4-2-4の原型になった。",
    "how": "中央のFWが下がって受け、空いた場所へ両インサイドFWが出る。右の中盤ボジクも前へ上がり、左のザカリアーシュは最終ラインのそばに残る。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "失った直後",
      "自陣の守備の配置"
    ],
    "sources": [
      "wiki-golden",
      "wiki-formation",
      "p4_hun"
    ]
  },
  "classic-1958-424": {
    "name": "ブラジル代表 1958",
    "group": "世界",
    "why": "4-2-4で初優勝。最終ラインを4人にして、攻撃も守備も6人で行えるようにした。",
    "how": "余る1人を必ず残す4バック。右ウイングは張り、左のザガロは守備で中盤へ戻る。中央のFWは1人が下がって受け、左サイドバックも攻め上がる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "下がるFWの左右",
      "自陣の守備の配置",
      "ライン高さ"
    ],
    "sources": [
      "sbs-back4",
      "lance-zagallo",
      "wiki-formation",
      "wcc_bra"
    ]
  },
  "classic-1965-catenaccio": {
    "name": "インテル 1965（エレーラ）",
    "group": "世界",
    "why": "余る守備者（リベロ）を置いたカテナチオと、点を取るサイドバックを世界に見せた。",
    "how": "4人がマンツーマン、その後ろにリベロ。中盤の底から長いパスを出し、左サイドバックが一気に駆け上がる。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "コンパクトさ",
      "リスク"
    ],
    "sources": [
      "wiki-herrera"
    ]
  },
  "classic-1970-asym4231": {
    "name": "ブラジル代表 1970（ザガロ）",
    "group": "世界",
    "why": "10番タイプを5人同時に並べて優勝。監督のザガロは「4-2-3-1の先がけ」と見ている。",
    "how": "ゆっくりつなぎ、逆サイドへ振って一気に速める。右のサイドバックが大きく駆け上がる。守備はラインを上げて縦を詰め、4-4-1-1で構える。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "リスク"
    ],
    "sources": [
      "cv-zagallo",
      "br-brazil70",
      "wiki-formation"
    ]
  },
  "classic-1974-total": {
    "name": "オランダ代表 1974（ミケルス）",
    "group": "世界",
    "why": "トータルフットボール。全員が前から寄せ、縦の列で場所を入れ替えた。",
    "how": "高いラインで狭い帯に押し込み、受け手へすぐ寄せる。サイドバックが前へ出て、最前線の中央は下がる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "テンポ",
      "守り方",
      "失った直後",
      "最前線が下がる動き"
    ],
    "sources": [
      "yahoo-oranje"
    ]
  },
  "classic-1982-quartet": {
    "name": "ブラジル代表 1982（サンターナ）",
    "group": "世界",
    "why": "「黄金の中盤」。2次リーグで敗れたのに、優勝チーム以上に語り継がれている。",
    "how": "中央の4人が短いパスで入れ替わり、幅は両サイドバックが作る。守りの備えは薄く、サイドバックの裏と、寄せの甘さが弱点。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "プレス強度",
      "自陣の守備の配置",
      "ライン高さ"
    ],
    "sources": [
      "tft-brazil82",
      "wcc_bra",
      "hm_bra82"
    ]
  },
  "classic-1986-352": {
    "name": "アルゼンチン代表 1986（ビラルド）",
    "group": "世界",
    "why": "3-5-2を最高の舞台で初めて成功させ、1人の10番に自由を渡した。",
    "how": "2人のマーク役と余る1人。中盤5人で中央を固め、10番だけが自由に動く。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "攻め方",
      "余る1人を後ろに置くこと（前に置いたとする資料もある）"
    ],
    "sources": [
      "fft-arg86",
      "br-arg86",
      "wiki-formation"
    ]
  },
  "classic-1988-longball": {
    "name": "ウィンブルドン 1988（クレイジー・ギャング）",
    "group": "世界",
    "why": "4部に加わって9年で1部へ上がり、FA杯決勝でリーグ王者リバプールを倒した。長いボールの極致。",
    "how": "相手をはるか高い位置から追い回し、奪ったら最前線の的になるFWへ早く長いボール。空中戦とこぼれ球、セットプレーで点を取る。",
    "confidence": "中",
    "evidence": {
      "formation": "P",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "4-4-2（決勝は中盤3人とする資料もある）",
      "中盤2人の左右"
    ],
    "sources": [
      "fft-wimbledon",
      "wiki-wimbledon",
      "ww-facup88",
      "btb",
      "tft_wim",
      "espn88"
    ]
  },
  "classic-1989-zonepress": {
    "name": "ACミラン 1989（サッキ）",
    "group": "世界",
    "why": "ゾーンで守りながら全員で押し上げるプレス。現代の守備の出発点。",
    "how": "最終ラインから前線までを25m以内に保ち、高いラインで押しつぶす。奪われたら3人がかりですぐ奪い返す。押し込まれたら両翼も下がって横一列に守る。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "奪った直後"
    ],
    "sources": [
      "br-sacchi",
      "thb_milan",
      "tf9_milan"
    ]
  },
  "classic-1992-diamond": {
    "name": "バルセロナ 1992（クライフ）",
    "group": "世界",
    "why": "3-4-3のひし形で三角形を作り続けた「ドリームチーム」。後のバルサの原点。",
    "how": "最終ラインの中央から長短のパス。ピボットは守備で最終ラインへ下り、4バックに変わる。最前線は偽の9番。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "ライン高さ",
      "リスク"
    ],
    "sources": [
      "cv-cruyff"
    ]
  },
  "classic-1999-442wide": {
    "name": "マンチェスター・U 1999（ファーガソン）",
    "group": "世界",
    "why": "プレミア・FA杯・欧州の三冠をイングランド勢で初めて達成。両翼からの4-4-2の完成形。",
    "how": "両翼が外からクロスを入れ、時には内側にも入る。2トップは1人が下りて受ける。中央は1人が残り、1人が飛び出す。奪ったら速く逆襲する。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "テンポ",
      "2トップと中盤2人の左右",
      "自陣の守備の配置"
    ],
    "sources": [
      "sb-manutd99",
      "gwr-treble",
      "cv442",
      "tf9",
      "wis99"
    ]
  },
  "classic-2004-invincible": {
    "name": "アーセナル 2004（ベンゲル）",
    "group": "世界",
    "why": "リーグ無敗優勝。奪ってから数秒でゴールへ届く速さで時代を変えた。",
    "how": "中くらいの高さでまとまって構え、奪った瞬間に一気に攻める。最前線のアンリは左へ流れ、左MFが中へ入り、空いた外をサイドバックが駆け上がる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "自陣の守備の配置"
    ],
    "sources": [
      "tff-invincibles",
      "pdl_ars"
    ]
  },
  "classic-2004-underdog": {
    "name": "ギリシャ代表 2004（レーハーゲル）",
    "group": "世界",
    "why": "主要大会の優勝がなかった国が、マークと高さで欧州を制した。",
    "how": "深くコンパクトに守る。マーク役の後ろに1人余らせ、右からのクロスと頭で1点を取る。",
    "confidence": "中",
    "evidence": {
      "formation": "P",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "組み立て",
      "幅",
      "プレス強度",
      "中盤から前の並び",
      "奪った直後"
    ],
    "sources": [
      "tft-greece",
      "fft-greece",
      "wiki-euro04"
    ]
  },
  "classic-2010-lowblock": {
    "name": "インテル 2010（モウリーニョ）",
    "group": "世界",
    "why": "準決勝でバルセロナを止め、イタリア勢で初めて欧州と国内2冠を同じ年に取った。中央を閉じる守備の教科書。",
    "how": "幅を捨てて中央を固め、奪ったらすぐ前へ。両ワイドのFWがサイドバックの前まで戻る。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "リスク"
    ],
    "sources": [
      "sub-inter10",
      "si-inter10",
      "wiki-treble",
      "cv-inter10"
    ]
  },
  "classic-2011-tikitaka": {
    "name": "バルセロナ 2011（グアルディオラ）",
    "group": "世界",
    "why": "ティキタカと偽の9番。持つことと、失った瞬間に奪い返すことを一つにした。",
    "how": "9番が中盤へ下りて数を増やし、両ウイングが裏へ入る。左サイドバックは残り、右は高く出る。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "ライン高さ"
    ],
    "sources": [
      "sv-barca11"
    ]
  },
  "classic-2013-gegen": {
    "name": "ドルトムント 2013（クロップ）",
    "group": "世界",
    "why": "失った直後の約8秒で奪い返す「ゲーゲンプレス」を世界に知らしめた。",
    "how": "両ウイングが中へ絞り、サイドバックが高く出て6人で攻める。失ったら周りから一斉に寄せる。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "テンポ",
      "リスク",
      "ライン高さ"
    ],
    "sources": [
      "btl-dortmund"
    ]
  },
  "classic-2014-narrow442": {
    "name": "アトレティコ 2014（シメオネ）",
    "group": "世界",
    "why": "バルセロナとレアルの2強が9年続いたスペインで優勝。狭い4-4-2で外へ誘って奪う守備を広めた。",
    "how": "中盤4人は最終ラインより狭く並ぶ。外へ出させて囲み、両サイドバックの上がりと素早い連係で刺す。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "組み立て",
      "奪った直後"
    ],
    "sources": [
      "sv-atletico14",
      "br-atletico"
    ]
  },
  "classic-2016-fairytale": {
    "name": "レスター 2016（ラニエリ）",
    "group": "世界",
    "why": "支配率42%でプレミア優勝。ボールを持たなくても勝てることを示した。",
    "how": "相手に持たせ、奪った瞬間に最前線の足元ではなく裏へ。守備ではサイドバックもCBの近くに立つ。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "テンポ",
      "サイドバックが残ること"
    ],
    "sources": [
      "sky-leicester",
      "pl-leicester"
    ]
  },
  "classic-2017-343": {
    "name": "チェルシー 2017（コンテ）",
    "group": "世界",
    "why": "シーズン途中に3バックへ変えて優勝し、プレミアに3バックを流行させた。",
    "how": "ウイングバックが幅を作り、2人のシャドーは中で連係。守備は5-4-1。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "ライン高さ",
      "プレス開始位置",
      "奪った直後"
    ],
    "sources": [
      "sv-conte",
      "sky-trend"
    ]
  },
  "classic-2019-heavymetal": {
    "name": "リバプール 2019（クロップ）",
    "group": "世界",
    "why": "サイドバックが司令塔。クロスとアシストを両サイドバックが量産して欧州王者に。",
    "how": "前の3人が内側で相手を引きつけ、空いた外を両サイドバックが上がってクロスを入れる。守備も4-3-3のまま高い位置から寄せ、失ったらすぐ奪い返す。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "リスク",
      "自陣の守備の配置"
    ],
    "sources": [
      "cv-klopp",
      "cv_ars",
      "cv_bay",
      "tia"
    ]
  },
  "classic-2023-3241": {
    "name": "マンチェスター・C 2023（グアルディオラ）",
    "group": "世界",
    "why": "センターバックが中盤へ上がる3-2-4-1で三冠。配置が局面で変わる時代の象徴。",
    "how": "センターバックの1人が中盤へ上がり、攻撃は3-2-4-1、守備は4-4-2。両ウイングは大外に張り、最前線へのクロスも増やした。後ろに5人を残して逆襲に備える。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "ライン高さ"
    ],
    "sources": [
      "cv-city23",
      "cv_treble",
      "opta_city",
      "bc_city"
    ]
  },
  "classic-2023-baitpress": {
    "name": "ブライトン 2023（デ・ゼルビ）",
    "group": "世界",
    "why": "自陣でわざと止まり、相手を誘い出してから速く刺す「擬似カウンター」。",
    "how": "最終ラインと2人の中盤が短くつないで誘う。寄せてきた背後を、下がった前線経由で突く。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "ライン高さ",
      "プレス開始位置",
      "守り方",
      "奪った直後"
    ],
    "sources": [
      "tms-brighton",
      "pl-brighton"
    ]
  },
  "classic-2024-invincible3421": {
    "name": "レバークーゼン 2024（シャビ・アロンソ）",
    "group": "世界",
    "why": "ブンデスリーガを史上初の無敗で制した。短い距離でつなぐ3-4-2-1。",
    "how": "中央に2ボランチと2シャドーの箱を作り、両ウイングバックは最前線まで出る。守備は5-2-3で中央を閉じる。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "ライン高さ"
    ],
    "sources": [
      "cv-alonso",
      "bl-unbeaten"
    ]
  },
  "classic-2001-box352": {
    "name": "ジュビロ磐田 2001（N-BOX）",
    "group": "日本",
    "why": "ウイングバックを置かない3-5-2。四角形の真ん中に名波を置き、「世界でも類を見ない」と評された。",
    "how": "中盤の5人を中央に集め、外はあえて空ける。前の2人が外へ追い込み、四角形の選手が囲んで奪う。攻撃では右の前の選手がゴール前へ、右の後ろの選手も飛び出す。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "P",
      "defence": "Y"
    },
    "guessed": [
      "攻撃の配置の細部"
    ],
    "sources": [
      "sp-nbox1",
      "sp-nbox5",
      "sp_nbox15",
      "fs_nbox"
    ]
  },
  "classic-2012-415": {
    "name": "サンフレッチェ広島 2012（森保）",
    "group": "日本",
    "why": "攻撃は4-1-5、守備は5-4-1。前任者が作った可変の形に守備を足し、J1を制した。",
    "how": "守る時は自陣の深くに5-4-1のブロックを作り、すき間を消す。奪うとボランチの1人が最終ラインへ下り、前線に5人が並ぶ。中央への縦パスを合図に、連係で崩す。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "失った直後",
      "奪った直後"
    ],
    "sources": [
      "num-hiroshima",
      "sp-hiroshima",
      "fc-hiroshima",
      "fc-hiroshima2",
      "spn_hiro",
      "fbista_mori"
    ]
  },
  "classic-2014-running343": {
    "name": "湘南ベルマーレ 2014（曺貴裁）",
    "group": "日本",
    "why": "「湘南スタイル」。31勝8分3敗でJ2を独走し、走って奪う攻撃的な3バックを示した。",
    "how": "全員で前から寄せ、外されたら5-4-1で自陣を固める。攻撃では左右のセンターバックがウイングバックを追い越し、クロスまで上げる。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "奪った直後",
      "ライン高さ"
    ],
    "sources": [
      "num-shonan",
      "lab-shonan",
      "lab-shonan-col",
      "pal",
      "lab_sho",
      "sp_sho14"
    ]
  },
  "classic-2019-invertedsb": {
    "name": "横浜F・マリノス 2019（ポステコグルー）",
    "group": "日本",
    "why": "内側へ入るサイドバックと大外のウイングで、支配率63%の攻撃的な優勝。",
    "how": "サイドバックが中盤の内側に立ち、ウイングを大外で1対1にする。ボールを持って相手を押し込み、高いラインと敵陣からのプレスですぐ奪い返す。",
    "confidence": "高",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "リスク",
      "自陣の守備の配置"
    ],
    "sources": [
      "blog-marinos",
      "fc-marinos",
      "dg_fm",
      "lab_fm",
      "lab_fms"
    ]
  },
  "classic-2011-compact442": {
    "name": "なでしこジャパン 2011（佐々木則夫）",
    "group": "日本",
    "why": "女子W杯優勝。男女を通じてアジア勢で初めて。小柄でも、つなぎと連動した守備で勝てることを示した。",
    "how": "前線から連動して追い込み、中盤で奪う。奪ったら素早い逆襲と、短いパスでの組み立てを使い分ける。両サイドバックも攻め上がる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "自陣の守備の配置",
      "ライン高さ"
    ],
    "sources": [
      "num-nadeshiko",
      "num-nadeshiko2",
      "wiki-wwc11",
      "fc-nadeshiko",
      "imidas-nadeshiko",
      "spn_nade"
    ]
  },
  "classic-1997-hs-wide": {
    "name": "東福岡高校 1997（志波芳則）",
    "group": "高校",
    "why": "高校サッカー史上初の三冠。横幅68mをすべて使うサイド攻撃。",
    "how": "両翼に速い選手を張らせて横幅いっぱいに攻める。最前線の後ろに技術のある2人が並び、中央の崩しも作る。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "テンポ",
      "守備の指示と配置",
      "ライン高さ"
    ],
    "sources": [
      "num-higashi",
      "sp-higashi",
      "spn_kaneko",
      "nishi",
      "spn_higashi"
    ]
  },
  "classic-2000-hs-run": {
    "name": "国見高校 2000（小嶺忠敏）",
    "group": "高校",
    "why": "総体・国体・選手権の三冠。選手権を6度制した名門の、走力の堅守速攻。",
    "how": "組織で守りを固め、奪ったら長いボールで一気に前へ。一番走れる選手をウイングバックに置き、縦へ突破させる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "プレス強度",
      "2000年度の細かい並び"
    ],
    "sources": [
      "gk-kunimi",
      "sk-kunimi",
      "spaia-kunimi",
      "sp-kunimi",
      "spn_kunimi",
      "blog_kunimi09"
    ]
  },
  "classic-2005-hs-sexy": {
    "name": "野洲高校 2005（山本佳司）",
    "group": "高校",
    "why": "「セクシーフットボール」。ヒールやノールックでつなぎ、高校サッカーの見方を変えた。",
    "how": "底の1人が長短のパスを左右へ散らし、両ワイドがドリブルで仕掛ける。トップ下のスルーパスに、もう1人のボランチまで駆け上がる。",
    "confidence": "中",
    "evidence": {
      "formation": "P",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "奪った直後の強さ",
      "守備の配置",
      "ライン高さ"
    ],
    "sources": [
      "num-yasu",
      "num-yasu2",
      "spaia-yasu",
      "sp-yasu",
      "sp_yasu2",
      "sp_inui",
      "num_yasu3"
    ]
  },
  "classic-2021-hs-intensity": {
    "name": "青森山田高校 2021（黒田剛）",
    "group": "高校",
    "why": "三冠。決勝の相手にシュートを1本も打たせなかった強度。",
    "how": "前を向かせない出足と速い切り替え。背後へのロングボールとサイドからのクロスで押し込む。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "幅",
      "ライン高さ",
      "配置の細部"
    ],
    "sources": [
      "yahoo-aomori",
      "jfa-aomori",
      "sp-aomori"
    ]
  }
};

// 出典キー → 題名とURL。names の sources のうち URL でないものが指す（旧来のキーは未登録）。
export const CLASSIC_TEAM_SOURCES = {
  "spn_kaneko": {
    "title": "スポーツナビ（金古聖司と三冠）",
    "url": "https://sports.yahoo.co.jp/column/detail/202012100007-spnavi"
  },
  "nishi": {
    "title": "西日本スポーツ（雪の決勝）",
    "url": "https://nishispo.nishinippon.co.jp/article/789529"
  },
  "spn_higashi": {
    "title": "スポーツナビ（東福岡の超オープン攻撃）",
    "url": "https://sports.yahoo.co.jp/column/detail/200909130005-spnavi"
  },
  "btb": {
    "title": "Box to Box（ウィンブルドン、仏語）",
    "url": "https://box-to-box.be/wimbledon-fc-crazy-gang-et-kick-and-rush/"
  },
  "tft_wim": {
    "title": "These Football Times（クレイジー・ギャング）",
    "url": "https://thesefootballtimes.co/2015/02/10/remembering-wimbledons-crazy-gang/"
  },
  "espn88": {
    "title": "ESPN（1988年FA杯決勝）",
    "url": "http://en.espn.co.uk/espn/sport/story/22265.html"
  },
  "spn_kunimi": {
    "title": "スポーツナビ（小嶺監督と選ぶ国見の11人）",
    "url": "https://sports.yahoo.co.jp/column/detail/202112080003-spnavi?p=2"
  },
  "blog_kunimi09": {
    "title": "フットボールと音楽三昧（2009年の国見の試合、個人ブログ）",
    "url": "https://hatsunomio.hatenadiary.org/entry/20090214/p2"
  },
  "sp_yasu2": {
    "title": "web Sportiva（野洲が日本一になるまで 2頁）",
    "url": "https://sportiva.shueisha.co.jp/clm/football/jleague_other/2019/12/25/14_split/?page=2"
  },
  "sp_inui": {
    "title": "web Sportiva（乾貴士と野洲）",
    "url": "https://sportiva.shueisha.co.jp/clm/football/jleague_other/2025/10/07/post_129/"
  },
  "num_yasu3": {
    "title": "Number（野洲の決勝点、公開部分）",
    "url": "https://number.bunshun.jp/premier/articles/18254"
  },
  "cv442": {
    "title": "The Coaches' Voice（4-4-2）",
    "url": "https://learning.coachesvoice.com/cv/4-4-2-football-tactics-ferguson-simeone-hasenhuttl-dyche/"
  },
  "tf9": {
    "title": "The False 9（1999年のマンU）",
    "url": "https://thefalse9.com/2026/11/man-utd-1999-tactics-ferguson-treble.html"
  },
  "wis99": {
    "title": "World in Sport（1999年の三冠）",
    "url": "https://worldinsport.com/man-united-treble-1999/"
  },
  "dg_fm": {
    "title": "Daryl Gouilard（2019年の横浜FM）",
    "url": "https://darylgouilard.medium.com/how-ange-postecoglou-helped-yokohama-f-marinos-won-the-j-league-title-in-2019-a69f12da70c"
  },
  "lab_fm": {
    "title": "Football LAB（横浜FM 2019の数字）",
    "url": "https://www.football-lab.jp/y-fm?year=2019"
  },
  "lab_fms": {
    "title": "Football LAB（横浜FM 2019のスタイル指標）",
    "url": "https://www.football-lab.jp/y-fm/style/?year=2019"
  },
  "cv_ars": {
    "title": "The Coaches' Voice（2019年8月 アーセナル戦）",
    "url": "https://learning.coachesvoice.com/tactical-analysis-premier-league-liverpool-3-arsenal-1/"
  },
  "cv_bay": {
    "title": "The Coaches' Voice（2019年3月 バイエルン戦）",
    "url": "https://learning.coachesvoice.com/tactical-analysis-bayern-munich-1-liverpool-3-sadio-mane-virgil-van-dyke/"
  },
  "tia": {
    "title": "This Is Anfield（最終ラインの高さ）",
    "url": "https://www.thisisanfield.com/2019/08/analysing-liverpools-new-defensive-line-the-reasons-for-it-and-how-it-will-improve/"
  },
  "sp_nbox15": {
    "title": "web Sportiva（N-BOX 2017年2月 5頁）",
    "url": "https://sportiva.shueisha.co.jp/clm/football/jleague_other/2017/02/21/15n_box_split/?page=5"
  },
  "fs_nbox": {
    "title": "フリースタイル（N-BOXの解説）",
    "url": "https://freestyle-football.net/2026/08/20/n-box/"
  },
  "pal": {
    "title": "pal-9999のサッカーレポート（湘南2014、個人ブログ）",
    "url": "https://pal-9999.hatenablog.com/entry/2014/12/13/012052"
  },
  "lab_sho": {
    "title": "Football LAB（湘南2014の数字）",
    "url": "https://www.football-lab.jp/shon?year=2014"
  },
  "sp_sho14": {
    "title": "web Sportiva（2014年5月、湘南の開幕12連勝）",
    "url": "https://sportiva.shueisha.co.jp/clm/football/jleague_other/2014/05/10/12/"
  },
  "tonma": {
    "title": "とんま天狗は雲の上（1993年開幕戦、個人ブログ）",
    "url": "https://tonma.hatenablog.com/entry/2020/04/11/092852"
  },
  "note93": {
    "title": "note（1993年開幕戦の並び）",
    "url": "https://note.com/sakatokulife/n/nbb1f018d9c63"
  },
  "spn_hiro": {
    "title": "スポーツナビ（2012年の広島）",
    "url": "https://sports.yahoo.co.jp/column/detail/201208130009-spnavi"
  },
  "fbista_mori": {
    "title": "footballista（森保一の徹底分析）",
    "url": "https://www.footballista.jp/special/50017"
  },
  "real_shizu": {
    "title": "REAL SPORTS（静岡学園・川口監督）",
    "url": "https://real-sports.jp/page/articles/202312260/"
  },
  "sp_shizu": {
    "title": "web Sportiva（静岡学園の逆転優勝）",
    "url": "https://sportiva.shueisha.co.jp/clm/football/jleague_other/2020/01/14/___split_15/"
  },
  "sm_shizu": {
    "title": "サカママ（第98回選手権の総括）",
    "url": "https://soccermama.jp/node/2261"
  },
  "cv_treble": {
    "title": "The Coaches' Voice（2022-23年のマンC）",
    "url": "https://learning.coachesvoice.com/cv/manchester-city-pep-guardiola-treble-tactics-haaland/"
  },
  "opta_city": {
    "title": "Opta Analyst（2022-23年のマンC）",
    "url": "https://theanalyst.com/2023/02/erling-haaland-man-city-premier-league-2022-23"
  },
  "bc_city": {
    "title": "Betcity（マンCの戦術 2022-23）",
    "url": "https://betcity.co.uk/inside-pep-guardiolas-masterplan-manchester-citys-tactics-explained-2022-23/"
  },
  "spn_nade": {
    "title": "スポーツナビ（2011年のなでしこと比べて）",
    "url": "https://sports.yahoo.co.jp/official/detail/2023081000031-spnaviow"
  },
  "thb_milan": {
    "title": "The Half-Space（1989年 レアル戦の分析）",
    "url": "https://thehalfspacedotblog.wordpress.com/2019/01/09/ac-milan-vs-real-madrid-1988-89-semi-final-second-leg-tactical-analysis/"
  },
  "tf9_milan": {
    "title": "The False 9（サッキの戦術）",
    "url": "https://thefalse9.com/2026/11/arrigo-sacchi-tactics.html"
  },
  "p4_hun": {
    "title": "Passion4FM（1953年のハンガリー）",
    "url": "https://www.passion4fm.com/gusztav-sebes-hungary-1953-magical-magyars-football-manager-tactics/"
  },
  "wcc_bra": {
    "title": "WCC（ブラジルの戦術の変化、PDF）",
    "url": "https://assets.ngin.com/attachments/document/0003/1458/WCC_The_Tactical_Evolution_of_Brazilian_Soccer.pdf"
  },
  "hm_bra82": {
    "title": "Holding Midfield（1982年 ブラジル対イタリア）",
    "url": "https://www.holdingmidfield.com/retrospective-brazil-2-3-italy-1982/"
  },
  "pdl_ars": {
    "title": "Ponta de Lança（アーセナルの無敗優勝）",
    "url": "https://pontadelancafm.substack.com/p/the-invincibles"
  }
};

export const CLASSIC_TEAM_TACTICS = [
  {
    "id": "classic-1931-wm",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-3",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.2,
        -0.5
      ],
      [
        0.17,
        0
      ],
      [
        0.2,
        0.5
      ],
      [
        0.38,
        -0.25
      ],
      [
        0.38,
        0.25
      ],
      [
        0.55,
        -0.3
      ],
      [
        0.55,
        0.3
      ],
      [
        0.74,
        -0.75
      ],
      [
        0.77,
        0
      ],
      [
        0.74,
        0.75
      ]
    ],
    "tactics": {
      "build": 0.5,
      "tempo": 0,
      "width": 0.5,
      "attack": 0.5,
      "risk": 0,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "2b 2c",
          "2c 2d",
          "3a 3b 4a",
          "3c 4c",
          "3d 3e 4e"
        ],
        [
          "1b 2b",
          "1c",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b 3c 4b",
          "3c 3d 4d",
          "4a 5a 5b",
          "4c 5c",
          "4e 5d 5e"
        ],
        [
          "2b",
          "2c",
          "2d",
          "3b 3c",
          "3c 3d",
          "4b 4c",
          "4c 4d",
          "5a 5b",
          "5c",
          "5d 5e"
        ]
      ],
      "def": [
        [
          "2b 2c",
          "2c",
          "2c 2d",
          "3b 3c",
          "3c 3d",
          "3b 3c 4b",
          "3c 3d 4d",
          "4b",
          "4c",
          "4d"
        ],
        [
          "1b 2b 2c",
          "1c 2c",
          "1d 2c 2d",
          "2b 2c",
          "2c 2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "3c 4c",
          "3d 4d"
        ],
        [
          "0b 0c 1b",
          "0c 1c",
          "0c 0d 1d",
          "0c 1b 1c",
          "0c 1c 1d",
          "1b 1c 2c",
          "1c 1d 2c",
          "2b",
          "2c 3c",
          "2d"
        ]
      ]
    },
    "fallbackFormation": "3-4-3",
    "label": "3-2-2-3"
  },
  {
    "id": "classic-1953-false9",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-3",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.2,
        -0.55
      ],
      [
        0.17,
        0
      ],
      [
        0.2,
        0.55
      ],
      [
        0.38,
        -0.2
      ],
      [
        0.38,
        0.2
      ],
      [
        0.56,
        0
      ],
      [
        0.68,
        -0.76
      ],
      [
        0.77,
        -0.25
      ],
      [
        0.77,
        0.25
      ],
      [
        0.68,
        0.76
      ]
    ],
    "tactics": {
      "build": -0.5,
      "tempo": 0,
      "width": 0.5,
      "attack": 0,
      "risk": 0.5,
      "line": 0,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "2c",
          "3a",
          "3b 3c 4b",
          "3c 3d 4d",
          "3e"
        ],
        [
          "2a 2b",
          "1c",
          "2d 2e",
          "1b 2b 2c",
          "3c 3d",
          "3c 4c",
          "4a",
          "4b 5b 5c",
          "4d 5c 5d",
          "4e"
        ],
        [
          "2a 3a",
          "1c 2c",
          "2e 3e",
          "2b 2c",
          "4d",
          "4c",
          "4a 5a",
          "5b 5c",
          "5c 5d",
          "4e 5e"
        ]
      ],
      "def": [
        [
          "2b 2c",
          "2c",
          "2c 2d",
          "3b 3c",
          "3c 3d",
          "3c 4c",
          "4b",
          "4b 4c",
          "4c 4d",
          "4d"
        ],
        [
          "1b 2b 2c",
          "1c",
          "1d 2c 2d",
          "2b 2c",
          "2c 2d",
          "2c 3c",
          "2b",
          "3c 4b 4c",
          "3c 4c 4d",
          "2d"
        ],
        [
          "0b 0c 1b",
          "0c",
          "0c 0d 1d",
          "0c 1b 1c",
          "0c 1c 1d",
          "1c 2c",
          "1b 2b",
          "2b 2c 3c",
          "2c 2d 3c",
          "1d 2d"
        ]
      ]
    },
    "instrBySlot": {
      "6": {
        "free": 0.5
      }
    },
    "fallbackFormation": "3-4-3",
    "label": "3-2-1-4"
  },
  {
    "id": "classic-1958-424",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.22,
        -0.8
      ],
      [
        0.18,
        -0.25
      ],
      [
        0.18,
        0.25
      ],
      [
        0.22,
        0.8
      ],
      [
        0.42,
        -0.2
      ],
      [
        0.42,
        0.2
      ],
      [
        0.66,
        -0.75
      ],
      [
        0.74,
        -0.2
      ],
      [
        0.74,
        0.2
      ],
      [
        0.74,
        0.75
      ]
    ],
    "tactics": {
      "build": 0,
      "tempo": 0,
      "width": 0,
      "attack": 0,
      "risk": 0,
      "line": 0.5,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": -0.5,
      "compact": 0,
      "trap": 0,
      "onWin": 0,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b 1c",
          "1c 1d",
          "3a",
          "3b 3c 4b",
          "3c 3d 4d",
          "3e 4e"
        ],
        [
          "1a 2a",
          "1b 1c 2c",
          "1c 1d 2c",
          "1e 2e",
          "3b 3c",
          "3c 3d",
          "3a 4a",
          "4b 4c",
          "4c 4d 5c",
          "4e 5e"
        ],
        [
          "3a",
          "2b 2c",
          "2c 2d",
          "2e 3d 3e",
          "3b 3c 4b",
          "3c 3d 4d",
          "4a",
          "4b 4c 5c",
          "5c 5d",
          "5e"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b",
          "4b 4c",
          "4c 4d",
          "4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "2b",
          "3b 3c 4c",
          "3c 3d 4c",
          "3d 4d"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "2b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-2-4"
  },
  {
    "id": "classic-1965-catenaccio",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "5-3-2",
    "tactics": {
      "build": 0.5,
      "tempo": 0,
      "width": 0,
      "attack": 0,
      "risk": -0.5,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 1,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "1a 2a",
          "0a 0b 1b",
          "0c",
          "0d 0e 1d",
          "1e 2e",
          "2b",
          "1c 2c",
          "2d",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "3a",
          "1b 2b",
          "1c",
          "1d 2d",
          "2e 3e",
          "3b",
          "2c 3c",
          "3d",
          "4b 5b",
          "4d 5d"
        ],
        [
          "4a",
          "2b",
          "1c 2c",
          "2d",
          "2e 3e",
          "3b 4b",
          "3c",
          "3d 4d",
          "5b 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b",
          "1b 1c 2c",
          "1c",
          "1c 1d 2c",
          "2d",
          "2c 3b 3c",
          "2c 3c",
          "2c 3c 3d",
          "4c 5b 5c",
          "4c 5c 5d"
        ],
        [
          "1b 2b",
          "1b 1c",
          "0c 1c",
          "1c 1d",
          "1d 2d",
          "2b 2c 3c",
          "2c",
          "2c 2d 3c",
          "3c 4b 4c",
          "3c 4c 4d"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c 2c",
          "1c",
          "1c 1d 2c",
          "3b 3c",
          "3c 3d"
        ]
      ]
    },
    "instrBySlot": {
      "1": {
        "stay": 0.5
      }
    },
    "fallbackFormation": "5-3-2",
    "label": "5-3-2"
  },
  {
    "id": "classic-1970-asym4231",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": -0.5,
      "tempo": -0.5,
      "width": 0,
      "attack": 0,
      "risk": 0.5,
      "line": 0.5,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b 1c",
          "1c 1d",
          "2b 3a 3b",
          "2c 3c",
          "2d 3d 3e",
          "3c 4c"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "2b 3b",
          "2c",
          "3b 4a 4b",
          "3c 4c",
          "4d",
          "4c 5c"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "3e 4e",
          "3b",
          "2c 3c",
          "4a 4b 5b",
          "4c 5c",
          "4d 5d",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "3c 4c",
          "3d 4d",
          "4c"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b",
          "3c",
          "3d",
          "3c 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "instrBySlot": {
      "4": {
        "stay": 0.5
      },
      "8": {
        "free": 0.5
      }
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-1974-total",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-3-3",
    "roles": {
      "9": "AM"
    },
    "tactics": {
      "build": 0,
      "tempo": 0.5,
      "width": 0,
      "attack": 0,
      "risk": 0,
      "line": 1,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0.5,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b",
          "1c",
          "1d",
          "3a 3b 4a",
          "2c 3c",
          "3d 3e 4e"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3b",
          "2c 3c",
          "3d",
          "4a",
          "3c 4c",
          "4e"
        ],
        [
          "3a",
          "2b 2c",
          "2c 2d",
          "3e",
          "3b 4b",
          "3c",
          "3d 4d",
          "5a",
          "4c 5c",
          "5e"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c",
          "3c 3d",
          "4b",
          "4c",
          "4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c",
          "2c 2d",
          "3b 4b",
          "3c 4c",
          "3d 4d"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c",
          "1c 1d",
          "2b",
          "2c 3c",
          "2d"
        ]
      ]
    },
    "instrBySlot": {
      "5": {
        "free": 0.5
      },
      "7": {
        "free": 0.5
      },
      "9": {
        "free": 1
      }
    },
    "fallbackFormation": "4-3-3",
    "label": "4-3-3"
  },
  {
    "id": "classic-1982-quartet",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.22,
        -0.78
      ],
      [
        0.18,
        -0.27
      ],
      [
        0.18,
        0.27
      ],
      [
        0.22,
        0.78
      ],
      [
        0.39,
        -0.21
      ],
      [
        0.39,
        0.21
      ],
      [
        0.57,
        -0.29
      ],
      [
        0.57,
        0.29
      ],
      [
        0.73,
        -0.35
      ],
      [
        0.77,
        0.12
      ]
    ],
    "tactics": {
      "build": -1,
      "tempo": 0,
      "width": -0.5,
      "attack": -0.5,
      "risk": 1,
      "line": 0.5,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 0,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 0b 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0d 0e 1e",
          "1b 1c",
          "1c 1d",
          "2b 2c",
          "2c 2d",
          "3a 3b",
          "3c 4c"
        ],
        [
          "2a 3a",
          "1b 2b 2c",
          "1d 2c 2d",
          "2e 3e",
          "2b 2c 3c",
          "2c 2d 3c",
          "3b 3c 4b",
          "3c 3d 4d",
          "4a",
          "4c 5c"
        ],
        [
          "3a 3b",
          "2b 2c",
          "2c 2d",
          "3d 3e",
          "3b 3c",
          "3c 3d",
          "4b 4c",
          "4c 4d",
          "4a 5a",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 3c 4b",
          "3c 3d 4d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b 3c",
          "3c 3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b 2c",
          "1d 2c 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "instrBySlot": {
      "5": {
        "free": 0.5
      },
      "6": {
        "free": 0.5
      },
      "7": {
        "free": 0.5
      },
      "8": {
        "free": 0.5
      }
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-2-2"
  },
  {
    "id": "classic-1986-352",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-5-2",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.19,
        -0.42
      ],
      [
        0.15,
        0
      ],
      [
        0.19,
        0.42
      ],
      [
        0.43,
        -0.82
      ],
      [
        0.43,
        -0.33
      ],
      [
        0.37,
        0
      ],
      [
        0.43,
        0.33
      ],
      [
        0.43,
        0.82
      ],
      [
        0.62,
        0
      ],
      [
        0.77,
        0
      ]
    ],
    "tactics": {
      "build": 0,
      "tempo": 0,
      "width": 0,
      "attack": -0.5,
      "risk": 0,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 0.5,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1a 2a",
          "1b 1c",
          "1c",
          "1c 1d",
          "1e 2e",
          "3c",
          "3c 4c"
        ],
        [
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "3a",
          "3b 3c",
          "2c 3c",
          "3c 3d",
          "3e",
          "3c 4c",
          "4c 5c"
        ],
        [
          "2b",
          "2c",
          "2d",
          "3a 4a",
          "3b 3c 4b",
          "3c",
          "3c 3d 4d",
          "3e 4e",
          "4c",
          "5c"
        ]
      ],
      "def": [
        [
          "2b 2c",
          "2c",
          "2c 2d",
          "3b",
          "3b 3c",
          "3c",
          "3c 3d",
          "3d",
          "3c 4c",
          "4c"
        ],
        [
          "1b 2b 2c",
          "1c",
          "1d 2c 2d",
          "1a 1b 2a",
          "2b 2c 3c",
          "2c",
          "2c 2d 3c",
          "2d 2e",
          "3c",
          "3c 4c"
        ],
        [
          "0b 0c 1b",
          "0c",
          "0c 0d 1d",
          "0a 0b 1a",
          "1b 1c",
          "1c",
          "1c 1d",
          "1d",
          "1c 2c",
          "2c 3c"
        ]
      ]
    },
    "instrBySlot": {
      "9": {
        "free": 1,
        "stay": 0.5
      }
    },
    "fallbackFormation": "3-5-2",
    "label": "3-5-1-1"
  },
  {
    "id": "classic-1988-longball",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "tactics": {
      "build": 1,
      "tempo": 1,
      "width": 0,
      "attack": 0.5,
      "risk": 0.5,
      "line": 0,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a 2b",
          "1b 1c",
          "1c 1d",
          "2d 2e",
          "4c",
          "3c 3d 4d"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3a 3b 4a",
          "3b 3c",
          "2c 3c",
          "3d 3e 4e",
          "5b 5c",
          "4d 5c 5d"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "2e 3d 3e",
          "3a 4a 4b",
          "3b 4b 4c",
          "3c 3d",
          "3e 4d 4e",
          "5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-4-2"
  },
  {
    "id": "classic-1989-zonepress",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "tactics": {
      "build": 0,
      "tempo": 0.5,
      "width": 0,
      "attack": 0,
      "risk": 0,
      "line": 1,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": -1,
      "compact": 1,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 1
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a 2b",
          "1b 1c",
          "1c 1d",
          "2d 2e",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3a 3b 4a",
          "3b 3c",
          "3c 3d",
          "3d 3e 4e",
          "4b 4c",
          "4d 5c 5d"
        ],
        [
          "3a",
          "2b 2c",
          "2c 2d",
          "3e",
          "4b 4c",
          "3b 3c 4b",
          "3c 3d 4d",
          "3e 4d 4e",
          "4c 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1a 1b",
          "1b 1c",
          "1c 1d",
          "1d 1e",
          "2c",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-4-2"
  },
  {
    "id": "classic-1992-diamond",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-3",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.21,
        -0.5
      ],
      [
        0.16,
        0
      ],
      [
        0.21,
        0.5
      ],
      [
        0.36,
        0
      ],
      [
        0.46,
        -0.4
      ],
      [
        0.46,
        0.4
      ],
      [
        0.58,
        0
      ],
      [
        0.74,
        -0.72
      ],
      [
        0.77,
        0
      ],
      [
        0.74,
        0.72
      ]
    ],
    "roles": {
      "9": "AM"
    },
    "tactics": {
      "build": -1,
      "tempo": 0,
      "width": 1,
      "attack": 0,
      "risk": 0.5,
      "line": 1,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1c",
          "1b",
          "1d",
          "2c 3c",
          "3a",
          "3c",
          "3e"
        ],
        [
          "1b 2b",
          "1c",
          "1d 2d",
          "2c",
          "3b",
          "3d",
          "3c 4c",
          "4a",
          "4c",
          "4e"
        ],
        [
          "2b",
          "2c",
          "2d",
          "3c",
          "3b 4b",
          "3d 4d",
          "4c",
          "5a 5b",
          "4c 5c",
          "5d 5e"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2d",
          "2c 2d",
          "3b 3c",
          "3c 3d",
          "3c",
          "4b",
          "4c",
          "4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1d 2d",
          "1c 2c 2d",
          "2b 2c",
          "2c 2d",
          "2c",
          "3b 4b",
          "3c 4c",
          "3d 4d"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0d 1d",
          "0c 0d 1c",
          "1b 1c",
          "1c 1d",
          "1c",
          "2b",
          "2c 3c",
          "2d"
        ]
      ]
    },
    "instrBySlot": {
      "9": {
        "free": 0.5
      }
    },
    "fallbackFormation": "3-4-3",
    "label": "3-1-2-1-3"
  },
  {
    "id": "classic-1999-442wide",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "tactics": {
      "build": 0,
      "tempo": 0.5,
      "width": 0.5,
      "attack": 0.5,
      "risk": 0,
      "line": 0.5,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a 2b",
          "1b 1c",
          "1c 1d",
          "2d 2e",
          "3b 3c 4b",
          "3c 3d"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3a 4a",
          "3b 3c",
          "2c 3c",
          "3e 4e",
          "4b 5b 5c",
          "4c 4d"
        ],
        [
          "3a",
          "2b 2c",
          "2c 2d",
          "3e",
          "4a 4b",
          "4b 4c",
          "3c",
          "4d 4e",
          "5b 5c",
          "4c 4d 5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-4-2",
    "instrBySlot": {
      "10": {
        "free": 0.5
      }
    }
  },
  {
    "id": "classic-2004-invincible",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-1-1",
    "tactics": {
      "build": 0,
      "tempo": 1,
      "width": 0,
      "attack": 0,
      "risk": 0,
      "line": 0,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a",
          "2b",
          "2d",
          "2e",
          "3c",
          "3c 4c"
        ],
        [
          "2a 3a",
          "1b 2b",
          "1d 2d",
          "2e 3e",
          "3b",
          "2c 3c",
          "3d",
          "3e",
          "4c",
          "4b 5b"
        ],
        [
          "3a 4a",
          "2b 2c",
          "2c 2d",
          "3e 4e",
          "4b",
          "3b 3c",
          "3d 4d",
          "4d 4e",
          "4c 5c",
          "5b"
        ]
      ],
      "def": [
        [
          "1b 2b",
          "1b 1c 2c",
          "1c 1d 2c",
          "1d 2d",
          "3b",
          "2c 3b 3c",
          "2c 3c 3d",
          "3d",
          "3c 4c",
          "4c"
        ],
        [
          "1b",
          "1b 1c",
          "1c 1d",
          "1d",
          "2b 3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d 3d",
          "3c",
          "4c"
        ],
        [
          "0b",
          "0b 0c",
          "0c 0d",
          "0d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2c",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-1-1",
    "label": "4-4-1-1",
    "instrBySlot": {
      "9": {
        "free": 0.5
      },
      "10": {
        "free": 0.5
      }
    }
  },
  {
    "id": "classic-2004-underdog",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-1-4-1",
    "tactics": {
      "build": 0.5,
      "tempo": 0,
      "width": 0.5,
      "attack": 0.5,
      "risk": -0.5,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0.5,
      "defStyle": 1,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 1b",
          "0d 1d",
          "0e 1e",
          "1c 2c",
          "2a",
          "2b",
          "2d",
          "2e",
          "3c 4c"
        ],
        [
          "1a 2a",
          "1b 2b",
          "1d 2d",
          "1e 2e",
          "2c 3c",
          "3a 4a",
          "3b",
          "3d",
          "3e 4e",
          "5c"
        ],
        [
          "2a 3a",
          "2b 2c",
          "2c 2d",
          "3e",
          "3c",
          "4a",
          "4b",
          "4d",
          "4e",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 2b",
          "1b 1c 2c",
          "1c 1d",
          "1d 2d",
          "2c",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "5c"
        ],
        [
          "1b",
          "1b 1c",
          "0c 1c",
          "1d",
          "2c",
          "3b",
          "2c 3b 3c",
          "2c 3c 3d",
          "3d",
          "4c"
        ],
        [
          "0b",
          "0b 0c 1c",
          "0c 0d",
          "0d",
          "1c",
          "1b 2b",
          "1b 1c 2c",
          "1c 1d 2c",
          "1d 2d",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "4-1-4-1",
    "label": "4-1-4-1"
  },
  {
    "id": "classic-2010-lowblock",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": 0.5,
      "tempo": 0,
      "width": -0.5,
      "attack": 0,
      "risk": -0.5,
      "line": -0.5,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0.5,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b 1c",
          "1c 1d",
          "2b 3a 3b",
          "2c 3c",
          "2d 3d 3e",
          "3c 4c"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "2e 3e",
          "2b 2c",
          "2c 2d",
          "3b 4a 4b",
          "3c 4c",
          "3d 4d 4e",
          "4c 5c"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "3e 4e",
          "3b 3c",
          "3c 3d",
          "4a 4b 5b",
          "4c 5c",
          "5d",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "3c 4c",
          "3d 4d",
          "4c"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "2a 2b",
          "3c",
          "2d 2e",
          "3c 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-2011-tikitaka",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-3-3",
    "roles": {
      "9": "AM"
    },
    "tactics": {
      "build": -1,
      "tempo": 0,
      "width": 0.5,
      "attack": -0.5,
      "risk": 0,
      "line": 1,
      "pressZone": 1,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1e 2e",
          "2b",
          "1c 2c",
          "2d",
          "3a 3b 4a",
          "2c 3c",
          "3d 3e 4e"
        ],
        [
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "3e",
          "3b",
          "2c 3c",
          "3d",
          "4a 4b",
          "3c 4c",
          "4d 4e"
        ],
        [
          "2b",
          "2c",
          "2d",
          "4e",
          "3b 4b",
          "3c",
          "3d",
          "5b",
          "4c 4d",
          "5d"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c",
          "3c 3d",
          "4b",
          "4c",
          "4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c",
          "2c 2d",
          "3b 4b",
          "3c 4c",
          "3d 4d"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c",
          "1c 1d",
          "2b",
          "2c 3c",
          "2d"
        ]
      ]
    },
    "instrBySlot": {
      "9": {
        "free": 1
      }
    },
    "fallbackFormation": "4-3-3",
    "label": "4-3-3"
  },
  {
    "id": "classic-2013-gegen",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": 0,
      "tempo": 1,
      "width": -0.5,
      "attack": 0,
      "risk": 0.5,
      "line": 0.5,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 1,
      "trap": 0,
      "onWin": 1,
      "onLose": 1
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b 1c",
          "1c 1d",
          "2b 3a 3b",
          "2c 3c",
          "2d 3d 3e",
          "3c 4c"
        ],
        [
          "3a",
          "1b 2b 2c",
          "1d 2c 2d",
          "3e",
          "2b 2c",
          "2c 2d",
          "3b 4b",
          "3c 4c",
          "3d 4d",
          "4c 5c"
        ],
        [
          "4a",
          "2b 2c",
          "2c 2d",
          "4e",
          "3b 3c",
          "3c 3d",
          "4b 5b",
          "4c",
          "4d 5d",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "4b 4c",
          "3d 4d",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b",
          "3c",
          "3d",
          "3c 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-2014-narrow442",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "tactics": {
      "build": 0.5,
      "tempo": 0,
      "width": -0.5,
      "attack": 0,
      "risk": 0,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a 2b",
          "1b 1c",
          "1c 1d",
          "2d 2e",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "3a",
          "2b 2c",
          "2c 2d",
          "3e",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "4d",
          "5b 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2a 2b",
          "2b 2c",
          "2c 2d",
          "2d 2e",
          "3b",
          "2c 3b 3c",
          "2c 3c 3d",
          "3d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1a 1b",
          "1b 1c",
          "1c 1d",
          "1d 1e",
          "2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "2d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0a 0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 0e 1d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-4-2"
  },
  {
    "id": "classic-2016-fairytale",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-1-1",
    "tactics": {
      "build": 1,
      "tempo": 0.5,
      "width": 0,
      "attack": 0,
      "risk": 0,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a",
          "2b",
          "2d",
          "2e",
          "3c",
          "3c 4c"
        ],
        [
          "1a 2a",
          "1b 2b",
          "1d 2d",
          "1e 2e",
          "3a",
          "3b",
          "3d",
          "3d 3e",
          "4c",
          "5c"
        ],
        [
          "2a 3a",
          "2b 2c",
          "2c 2d",
          "2e 3e",
          "4a",
          "3b 4b",
          "3d 4d",
          "4d",
          "4c 5c",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 2b",
          "1b 1c 2c",
          "1c 1d 2c",
          "1d 2d",
          "3b",
          "2c 3b 3c",
          "2c 3c 3d",
          "3d",
          "3c 4c",
          "4c"
        ],
        [
          "1b",
          "1b 1c",
          "1c 1d",
          "1d",
          "2b 3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d 3d",
          "3c",
          "4c"
        ],
        [
          "0b",
          "0b 0c",
          "0c 0d",
          "0d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2c",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-1-1",
    "label": "4-4-1-1"
  },
  {
    "id": "classic-2017-343",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-2-1",
    "tactics": {
      "build": 0,
      "tempo": 0,
      "width": 0.5,
      "attack": 0,
      "risk": 0,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "0a 0b",
          "0c",
          "0d 0e",
          "2a",
          "1b 2b",
          "1d 2d",
          "2e",
          "2c 3b 3c",
          "2c 3c 3d",
          "3c 4c"
        ],
        [
          "1b 2b",
          "1c",
          "1d 2d",
          "3a",
          "3b",
          "3d",
          "3e",
          "4b",
          "4d",
          "5c"
        ],
        [
          "2b 3b",
          "2c",
          "2d 3d",
          "4a",
          "3b 4b",
          "3d 4d",
          "4e",
          "4b",
          "4d",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 1c 2c",
          "1c",
          "1c 1d 2c",
          "2b 3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d 3d",
          "4b 4c 5c",
          "4c 4d 5c",
          "5c"
        ],
        [
          "1b 1c",
          "1c",
          "1c 1d",
          "1a 1b",
          "2b 2c",
          "2c 2d",
          "1d 1e",
          "2a 2b",
          "2d 2e",
          "4c"
        ],
        [
          "0b 0c",
          "0c",
          "0c 0d",
          "0a 0b 1b",
          "1b 1c",
          "1c 1d",
          "0d 0e 1d",
          "1a 1b",
          "1d 1e",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "3-4-2-1",
    "label": "3-4-2-1"
  },
  {
    "id": "classic-2019-heavymetal",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-3-3",
    "tactics": {
      "build": 0,
      "tempo": 0.5,
      "width": 0,
      "attack": 0.5,
      "risk": 0.5,
      "line": 0.5,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 1
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b",
          "1c",
          "1d",
          "3b",
          "3c 4c",
          "3d"
        ],
        [
          "3a",
          "1b 2b 2c",
          "1d 2c 2d",
          "3e",
          "3b",
          "2c 3c",
          "3d",
          "4b",
          "3c 4c",
          "4d"
        ],
        [
          "3a 4a",
          "2b 2c",
          "2c 2d",
          "3e 4e",
          "3b",
          "3c",
          "3d",
          "5b",
          "4c 5c",
          "5d"
        ]
      ],
      "def": [
        [
          "2b 3b",
          "2b 2c",
          "2c 2d",
          "2d 3d",
          "3b 3c",
          "3c",
          "3c 3d",
          "4b",
          "4c",
          "4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c",
          "2c 2d",
          "3b 4b",
          "3c 4c",
          "3d 4d"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c",
          "1c 1d",
          "2b",
          "2c 3c",
          "2d"
        ]
      ]
    },
    "fallbackFormation": "4-3-3",
    "label": "4-3-3"
  },
  {
    "id": "classic-2023-3241",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": -0.5,
      "tempo": -0.5,
      "width": 0.5,
      "attack": 0,
      "risk": -0.5,
      "line": 1,
      "pressZone": 1,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "1c 1d 2c",
          "0d 1d",
          "2b",
          "1b 1c 2c",
          "3a",
          "2d",
          "3e",
          "3c 4c"
        ],
        [
          "1b 2b",
          "1c 2c",
          "2c 2d",
          "1d 2d",
          "3b",
          "2b 2c",
          "4a",
          "3d",
          "4e",
          "5c"
        ],
        [
          "2b",
          "2c",
          "3c 3d",
          "2d",
          "4b",
          "3b 3c",
          "4a 5a",
          "4d",
          "4e 5e",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "4b 4c",
          "3d 4d",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b",
          "3b 3c 4c",
          "3d",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-2023-baitpress",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": -1,
      "tempo": -0.5,
      "width": 0.5,
      "attack": 0,
      "risk": 1,
      "line": 0.5,
      "pressZone": 1,
      "pressPower": 0.5,
      "defStyle": 0.5,
      "compact": 0,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1b 1c",
          "1c 1d",
          "3a",
          "3c 3d",
          "3e",
          "3b 3c"
        ],
        [
          "3a",
          "1b 2b 2c",
          "1d 2c 2d",
          "2d",
          "2b",
          "2c",
          "4a",
          "3d 4d",
          "4e",
          "3c 4c"
        ],
        [
          "3a 4a",
          "2b 2c",
          "2c 2d",
          "3d",
          "3b",
          "3c",
          "4b 5b",
          "4c 4d",
          "4e",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "3c 4c",
          "3d 4d",
          "4c"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b",
          "3c",
          "3d",
          "3c 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-2024-invincible3421",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-2-1",
    "tactics": {
      "build": -1,
      "tempo": 0,
      "width": 0.5,
      "attack": 0,
      "risk": 0,
      "line": 0.5,
      "pressZone": 0.5,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 0,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 0b",
          "0c",
          "0d 0e",
          "2a",
          "1b 2b",
          "1d 2d",
          "2e",
          "2c 3b 3c",
          "2c 3c 3d",
          "3c 4c"
        ],
        [
          "1b 2b",
          "1c",
          "1d 2d",
          "3a",
          "3b",
          "3d",
          "4e",
          "3c 4b 4c",
          "3c 4c 4d",
          "5c"
        ],
        [
          "2b",
          "2c",
          "2d",
          "4a",
          "3b 4b",
          "3d 4d",
          "4e 5e",
          "4b 4c 5c",
          "4c 4d 5c",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 1c 2c",
          "1c",
          "1c 1d 2c",
          "2b 3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d 3d",
          "4b",
          "4d",
          "4c"
        ],
        [
          "1b 1c",
          "1c",
          "1c 1d",
          "2b 3b",
          "2b 2c",
          "2c 2d",
          "2d 3d",
          "3b",
          "3d",
          "3c 4c"
        ],
        [
          "0b 0c",
          "0c",
          "0c 0d",
          "1b",
          "1b 1c",
          "1c 1d",
          "1d",
          "2b 2c",
          "2c 2d",
          "3c"
        ]
      ]
    },
    "instrBySlot": {
      "8": {
        "free": 0.5
      }
    },
    "fallbackFormation": "3-4-2-1",
    "label": "3-4-2-1"
  },
  {
    "id": "classic-2001-box352",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-5-2",
    "shape": [
      [
        0.03,
        0
      ],
      [
        0.18,
        -0.45
      ],
      [
        0.16,
        0
      ],
      [
        0.18,
        0.45
      ],
      [
        0.38,
        -0.36
      ],
      [
        0.38,
        0.36
      ],
      [
        0.48,
        0
      ],
      [
        0.59,
        -0.38
      ],
      [
        0.59,
        0.38
      ],
      [
        0.76,
        -0.2
      ],
      [
        0.76,
        0.2
      ]
    ],
    "tactics": {
      "build": 0,
      "tempo": 0,
      "width": -0.5,
      "attack": 0,
      "risk": 0,
      "line": 0.5,
      "pressZone": 0.5,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 1,
      "trap": 0,
      "onWin": 0,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1b",
          "1d",
          "1c",
          "3b",
          "3d",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "1b 2b",
          "1c",
          "1d 2d",
          "2b",
          "2d 3d",
          "3c",
          "3b 4b",
          "3d 4d",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "2b",
          "2c",
          "2d",
          "3b",
          "3d 4d",
          "3c 4c",
          "4b 5b",
          "5d",
          "5b 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b 2c",
          "2c",
          "2c 2d",
          "3b 3c",
          "3c 3d",
          "3c 4c",
          "3b 3c 4b",
          "3c 3d 4d",
          "4b 4c 5c",
          "4c 4d 5c"
        ],
        [
          "1b 2b 2c",
          "1c 2c",
          "1d 2c 2d",
          "2b 2c",
          "2c 2d",
          "2c 3c",
          "3b 3c",
          "3c 3d",
          "3c 4b 4c",
          "3c 4c 4d"
        ],
        [
          "0b 0c 1b",
          "0c 1c",
          "0c 0d 1d",
          "0c 1b 1c",
          "0c 1c 1d",
          "1c",
          "1b 2b 2c",
          "1d 2c 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "instrBySlot": {
      "6": {
        "free": 0.5
      }
    },
    "fallbackFormation": "3-5-2",
    "label": "3-2-1-2-2"
  },
  {
    "id": "classic-2012-415",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-2-1",
    "tactics": {
      "build": -0.5,
      "tempo": -0.5,
      "width": 0,
      "attack": 0,
      "risk": 0,
      "line": 0,
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0c 0d 1c",
          "0e 1e",
          "2a",
          "0b 0c 1b",
          "1c 2c",
          "2e",
          "2c 3b 3c",
          "2c 3c 3d",
          "3c 4c"
        ],
        [
          "1a 2a 2b",
          "1c 2c 2d",
          "1e 2d 2e",
          "3a 4a",
          "1b 2b 2c",
          "2c 3c",
          "3e 4e",
          "4b",
          "4d",
          "5c"
        ],
        [
          "2a 2b",
          "2c 2d",
          "2d 2e",
          "4a 5a",
          "3b",
          "3c",
          "4e 5e",
          "4b 5b",
          "4d 5d",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 1c 2c",
          "1c",
          "1c 1d 2c",
          "2b 3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d 3d",
          "4b 4c 5c",
          "4c 4d 5c",
          "5c"
        ],
        [
          "1b 1c",
          "1c",
          "1c 1d",
          "2b 3b",
          "2b 2c",
          "2c 2d",
          "2d 3d",
          "3b 3c",
          "3c 3d",
          "4c"
        ],
        [
          "0b 0c",
          "0c",
          "0c 0d",
          "1b",
          "1b 1c",
          "1c 1d",
          "1d",
          "2b 2c",
          "2c 2d",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "3-4-2-1",
    "label": "3-4-2-1"
  },
  {
    "id": "classic-2014-running343",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-2-1",
    "tactics": {
      "build": 0,
      "tempo": 1,
      "width": 0,
      "attack": 0.5,
      "risk": 1,
      "line": 0.5,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 1
    },
    "zones": {
      "att": [
        [
          "0a 0b",
          "0c",
          "0d 0e",
          "2a",
          "1b 2b",
          "1d 2d",
          "2e",
          "2c 3b 3c",
          "2c 3c 3d",
          "3c 4c"
        ],
        [
          "2b",
          "1c",
          "2d",
          "3a",
          "3b",
          "3d",
          "3e",
          "3c 4b 4c",
          "3c 4c 4d",
          "5c"
        ],
        [
          "3a 3b",
          "2c",
          "3d 3e",
          "4a",
          "3b 4b",
          "3d 4d",
          "4e",
          "4b 4c 5c",
          "4c 4d 5c",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 1c 2c",
          "1c",
          "1c 1d 2c",
          "2b 3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "2d 3d",
          "4b 4c 5c",
          "4c 4d 5c",
          "5c"
        ],
        [
          "1b 1c",
          "1c",
          "1c 1d",
          "2b 3b",
          "2b 2c",
          "2c 2d",
          "2d 3d",
          "3b 3c",
          "3c 3d",
          "4c"
        ],
        [
          "0b 0c",
          "0c",
          "0c 0d",
          "1b",
          "1b 1c",
          "1c 1d",
          "1d",
          "2b 2c",
          "2c 2d",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "3-4-2-1",
    "label": "3-4-2-1"
  },
  {
    "id": "classic-2019-invertedsb",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": -0.5,
      "tempo": 0.5,
      "width": 1,
      "attack": 0.5,
      "risk": 0.5,
      "line": 1,
      "pressZone": 1,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 0,
      "onLose": 0.5
    },
    "zones": {
      "att": [
        [
          "1b",
          "0b",
          "0d",
          "1d",
          "0c 1c",
          "2c 2d",
          "3a",
          "2b 2c",
          "3e",
          "3c 4c"
        ],
        [
          "2b",
          "1b 1c",
          "1c 1d",
          "2d",
          "2c",
          "3d",
          "4a",
          "3b",
          "4e",
          "4c 5c"
        ],
        [
          "3b",
          "2b 2c",
          "2c 2d",
          "3d",
          "3c",
          "4d",
          "4a 5a",
          "4b",
          "4e 5e",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "3c 4c",
          "3d 4d",
          "4c"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b",
          "3c",
          "3d",
          "3c 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-2011-compact442",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "tactics": {
      "build": -1,
      "tempo": 0,
      "width": 0,
      "attack": 0,
      "risk": 0.5,
      "line": 0.5,
      "pressZone": 0.5,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 0.5,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a 2b",
          "1b 1c",
          "1c 1d",
          "2d 2e",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3a 3b 4a",
          "3b 3c",
          "3c 3d",
          "3d 3e 4e",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "3a",
          "2b 2c",
          "2c 2d",
          "3e",
          "3a 4a 4b",
          "3b 3c 4b",
          "3c 3d 4d",
          "3e 4d 4e",
          "5b 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-4-2"
  },
  {
    "id": "classic-1997-hs-wide",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-1-4-1",
    "tactics": {
      "build": -0.5,
      "tempo": 0.5,
      "width": 1,
      "attack": 1,
      "risk": 0,
      "line": 1,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 0,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 1b",
          "0d 1d",
          "0e 1e",
          "1c 2c",
          "3a",
          "2b",
          "2d",
          "3e",
          "3c 4c"
        ],
        [
          "1a 2a",
          "1b 2b",
          "1d 2d",
          "1e 2e",
          "2c 3c",
          "4a",
          "3b 4b",
          "3d 4d",
          "4e",
          "5c"
        ],
        [
          "2a 3a",
          "2b 2c",
          "2c 2d",
          "2e 3e",
          "3c",
          "4a 5a",
          "4b 4c 5b",
          "4c 4d 5d",
          "4e 5e",
          "5c"
        ]
      ],
      "def": [
        [
          "1b 2b",
          "1b 1c 2c",
          "1c 1d 2c",
          "1d 2d",
          "2c",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "5c"
        ],
        [
          "1b",
          "1b 1c",
          "1c 1d",
          "1d",
          "2c",
          "3b",
          "2c 3b 3c",
          "2c 3c 3d",
          "3d",
          "4c"
        ],
        [
          "0b",
          "0b 0c",
          "0c 0d",
          "0d",
          "1c",
          "1b 2b",
          "1b 1c 2c",
          "1c 1d 2c",
          "1d 2d",
          "3c"
        ]
      ]
    },
    "fallbackFormation": "4-1-4-1",
    "label": "4-1-4-1"
  },
  {
    "id": "classic-2000-hs-run",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-5-2",
    "tactics": {
      "build": 1,
      "tempo": 1,
      "width": 0.5,
      "attack": 0,
      "risk": 0,
      "line": 0,
      "pressZone": 0,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0b 1b",
          "0c 1c",
          "0d 1d",
          "1a 2a",
          "1b",
          "1c",
          "1d",
          "1e 2e",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "3a 4a",
          "3b",
          "2c 3c",
          "3d",
          "3e 4e",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "2b",
          "2c",
          "2d",
          "4a 5a",
          "3b 4b",
          "3c",
          "3d 4d",
          "4e 5e",
          "5b 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b 2c",
          "2c",
          "2c 2d",
          "3b",
          "3b 3c",
          "3c",
          "3c 3d",
          "3d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b 2c",
          "1c 2c",
          "1d 2c 2d",
          "2b 3b",
          "2b 2c",
          "2c",
          "2c 2d",
          "2d 3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 0c 1b",
          "0c 1c",
          "0c 0d 1d",
          "1b",
          "1b 1c",
          "1c",
          "1c 1d",
          "1d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "fallbackFormation": "3-5-2",
    "label": "3-5-2"
  },
  {
    "id": "classic-2005-hs-sexy",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-2-3-1",
    "tactics": {
      "build": -0.5,
      "tempo": 1,
      "width": 0,
      "attack": 0.5,
      "risk": 1,
      "line": 0.5,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 1,
      "onLose": 0
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "1c 2c",
          "1c 1d",
          "2b 3a 3b",
          "2c 3c",
          "2d 3d 3e",
          "3c 4c"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "2b 2c",
          "2c 2d",
          "3b 4a 4b",
          "3c 4c",
          "3d 4d 4e",
          "4c 5c"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "2e 3d 3e",
          "2c 3c",
          "3d 4d",
          "4b",
          "4c 5c",
          "4d 4e 5d",
          "5c"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 3c",
          "3c 3d",
          "3b 4b",
          "3c 4c",
          "3d 4d",
          "4c"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3b",
          "3c",
          "3d",
          "3c 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 1c",
          "1c 1d",
          "1b 2b",
          "1c 2c",
          "1d 2d",
          "2c 3c"
        ]
      ]
    },
    "instrBySlot": {
      "7": {
        "free": 1
      },
      "8": {
        "free": 1
      },
      "9": {
        "free": 1
      }
    },
    "fallbackFormation": "4-2-3-1",
    "label": "4-2-3-1"
  },
  {
    "id": "classic-2021-hs-intensity",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "4-4-2",
    "tactics": {
      "build": 0.5,
      "tempo": 1,
      "width": 0.5,
      "attack": 1,
      "risk": 0,
      "line": 1,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0,
      "trap": 0,
      "onWin": 1,
      "onLose": 1
    },
    "zones": {
      "att": [
        [
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a 2b",
          "1b 1c",
          "1c 1d",
          "2d 2e",
          "3b 3c 4b",
          "3c 3d 4d"
        ],
        [
          "1a 2a 2b",
          "1b 2b 2c",
          "1d 2c 2d",
          "1e 2d 2e",
          "3a 4a",
          "3b 3c",
          "3c 3d",
          "3e 4e",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "2e 3d 3e",
          "4a",
          "3b 3c 4b",
          "3c 3d 4d",
          "4e",
          "5b 5c",
          "5c 5d"
        ]
      ],
      "def": [
        [
          "2b",
          "2b 2c",
          "2c 2d",
          "2d",
          "3b 4b",
          "3b 3c",
          "3c 3d",
          "3d 4d",
          "4b 4c",
          "4c 4d"
        ],
        [
          "1b 2b",
          "1c 2b 2c",
          "1c 2c 2d",
          "1d 2d",
          "3b",
          "2b 2c 3c",
          "2c 2d 3c",
          "3d",
          "3b 3c 4c",
          "3c 3d 4c"
        ],
        [
          "0b 1b",
          "0b 0c 1c",
          "0c 0d 1c",
          "0d 1d",
          "1b 2b",
          "1b 1c",
          "1c 1d",
          "1d 2d",
          "2b 2c 3c",
          "2c 2d 3c"
        ]
      ]
    },
    "fallbackFormation": "4-4-2",
    "label": "4-4-2"
  },
  ...EXTRA_CLASSIC_TACTICS,
];
