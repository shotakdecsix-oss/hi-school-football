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
    "how": "中央の選手が下がって受け、空いた場所へ両インサイドFWが出る。ウイングは守備で中盤まで戻る。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "テンポ",
      "幅",
      "リスク",
      "奪った直後"
    ],
    "sources": [
      "wiki-golden",
      "wiki-formation"
    ]
  },
  "classic-1958-424": {
    "name": "ブラジル代表 1958",
    "group": "世界",
    "why": "4-2-4で初優勝。最終ラインを4人にして、攻撃も守備も6人で行えるようにした。",
    "how": "余る1人を必ず残す4バック。右ウイングは張り、左ウイングは守備で中盤へ戻る（4-3-3の入口）。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "幅",
      "攻め方",
      "奪った直後"
    ],
    "sources": [
      "sbs-back4",
      "lance-zagallo",
      "wiki-formation"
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
    "how": "中央の4人が短いパスで入れ替わり、幅はサイドバックが作る。守備の右側が空く弱点も本物。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "リスク"
    ],
    "sources": [
      "tft-brazil82"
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
    "how": "3本以内のパスで敵陣へ。こぼれ球を拾い、クロスとセットプレーを重ねる。",
    "confidence": "低",
    "evidence": {
      "formation": "P",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "幅",
      "ライン高さ",
      "プレス開始位置",
      "プレス強度",
      "失った直後",
      "4-4-2（決勝は中盤3人とする資料もある）"
    ],
    "sources": [
      "fft-wimbledon",
      "wiki-wimbledon",
      "ww-facup88"
    ]
  },
  "classic-1989-zonepress": {
    "name": "ACミラン 1989（サッキ）",
    "group": "世界",
    "why": "ゾーンで守りながら全員で押し上げるプレス。現代の守備の出発点。",
    "how": "最終ラインから前線までを25m以内に保ち、高いラインで真ん中へ押しつぶす。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "N",
      "defence": "Y"
    },
    "guessed": [
      "テンポ",
      "奪った直後",
      "失った直後"
    ],
    "sources": [
      "br-sacchi"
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
      "テンポ",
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
    "how": "両翼を広く使い、クロスから2トップが決める。",
    "confidence": "低",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "テンポ",
      "リスク",
      "奪った直後"
    ],
    "sources": [
      "sb-manutd99",
      "gwr-treble"
    ]
  },
  "classic-2004-invincible": {
    "name": "アーセナル 2004（ベンゲル）",
    "group": "世界",
    "why": "リーグ無敗優勝。奪ってから数秒でゴールへ届く速さで時代を変えた。",
    "how": "最前線は左へ流れ、左MFが中へ入る。空いた外をサイドバックが駆け上がる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "組み立て",
      "リスク"
    ],
    "sources": [
      "tff-invincibles"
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
      "中盤から前の並び"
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
      "テンポ",
      "ライン高さ",
      "奪った直後"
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
    "how": "3トップは狭く並び、中央の1人が下がる。空いた外を両サイドバックが上がり、中盤3人が穴を埋める。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "テンポ",
      "幅",
      "リスク",
      "ライン高さ",
      "奪った直後"
    ],
    "sources": [
      "cv-klopp"
    ]
  },
  "classic-2023-3241": {
    "name": "マンチェスター・C 2023（グアルディオラ）",
    "group": "世界",
    "why": "センターバックが中盤へ上がる3-2-4-1で三冠。配置が局面で変わる時代の象徴。",
    "how": "攻撃は3-2-4-1、守備は4-4-2。右のセンターバックが中盤へ入り、両ウイングは大外に張る。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "テンポ",
      "ライン高さ",
      "プレス強度",
      "失った直後",
      "奪った直後"
    ],
    "sources": [
      "cv-city23"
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
      "守り方"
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
      "テンポ",
      "ライン高さ",
      "失った直後"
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
    "how": "前の2人が外へ追い込み、四角形の選手が左右で挟む。中央の1人がどこへでも加勢する。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "P",
      "defence": "Y"
    },
    "guessed": [
      "組み立て",
      "テンポ",
      "幅",
      "ライン高さ",
      "失った直後"
    ],
    "sources": [
      "sp-nbox1",
      "sp-nbox5"
    ]
  },
  "classic-2012-415": {
    "name": "サンフレッチェ広島 2012（森保）",
    "group": "日本",
    "why": "攻撃は4-1-5、守備は5-4-1。前任者が作った可変の形に守備を足し、J1を制した。",
    "how": "ボランチの1人が最終ラインへ下り、左右のCBが外へ開く。前線は5人が横いっぱいに並ぶ。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "幅",
      "ライン高さ",
      "プレス開始位置",
      "コンパクトさ"
    ],
    "sources": [
      "num-hiroshima",
      "sp-hiroshima",
      "fc-hiroshima",
      "fc-hiroshima2"
    ]
  },
  "classic-2014-running343": {
    "name": "湘南ベルマーレ 2014（曺貴裁）",
    "group": "日本",
    "why": "「湘南スタイル」。31勝8分3敗でJ2を独走し、走って奪う攻撃的な3バックを示した。",
    "how": "全員で前から寄せ、奪ったら人数をかけて前へ。3バックの1人も攻撃に加わる。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "組み立て",
      "ライン高さ",
      "コンパクトさ",
      "奪った直後",
      "失った直後"
    ],
    "sources": [
      "num-shonan",
      "lab-shonan",
      "lab-shonan-col"
    ]
  },
  "classic-2019-invertedsb": {
    "name": "横浜F・マリノス 2019（ポステコグルー）",
    "group": "日本",
    "why": "内側へ入るサイドバックと大外のウイングで、支配率63%の攻撃的な優勝。",
    "how": "サイドバックが中盤の内側に立ち、ウイングを大外で1対1にする。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "テンポ",
      "リスク",
      "ライン高さ",
      "プレス開始位置",
      "失った直後"
    ],
    "sources": [
      "blog-marinos",
      "fc-marinos"
    ]
  },
  "classic-2011-compact442": {
    "name": "なでしこジャパン 2011（佐々木則夫）",
    "group": "日本",
    "why": "女子W杯優勝。男女を通じてアジア勢で初めて。小柄でも、つなぎと連動した守備で勝てることを示した。",
    "how": "前線がパスコースを限定し、ボランチのところで奪う。中盤から人数をかけてつなぐ。",
    "confidence": "中",
    "evidence": {
      "formation": "Y",
      "attack": "Y",
      "defence": "Y"
    },
    "guessed": [
      "守り方",
      "コンパクトさ",
      "失った直後"
    ],
    "sources": [
      "num-nadeshiko",
      "num-nadeshiko2",
      "wiki-wwc11",
      "fc-nadeshiko",
      "imidas-nadeshiko"
    ]
  },
  "classic-1997-hs-wide": {
    "name": "東福岡高校 1997（志波芳則）",
    "group": "高校",
    "why": "高校サッカー史上初の三冠。横幅68mをすべて使うサイド攻撃。",
    "how": "両翼を大外に張らせ、内側の2人が前へ出る4-1-4-1。",
    "confidence": "低",
    "evidence": {
      "formation": "P",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "組み立て",
      "テンポ",
      "リスク",
      "奪った直後",
      "1997年度の並び（4-1-4-1は同校の伝統としての記述）"
    ],
    "sources": [
      "num-higashi",
      "sp-higashi"
    ]
  },
  "classic-2000-hs-run": {
    "name": "国見高校 2000（小嶺忠敏）",
    "group": "高校",
    "why": "総体・国体・選手権の三冠。選手権を6度制した名門の、走力の堅守速攻。",
    "how": "堅く守り、前線へのロングボールに全員が走って追いつく。",
    "confidence": "低",
    "evidence": {
      "formation": "N",
      "attack": "Y",
      "defence": "P"
    },
    "guessed": [
      "テンポ",
      "幅",
      "プレス強度",
      "守り方",
      "陣形",
      "配置"
    ],
    "sources": [
      "gk-kunimi",
      "sk-kunimi",
      "spaia-kunimi",
      "sp-kunimi"
    ]
  },
  "classic-2005-hs-sexy": {
    "name": "野洲高校 2005（山本佳司）",
    "group": "高校",
    "why": "「セクシーフットボール」。ヒールやノールックでつなぎ、高校サッカーの見方を変えた。",
    "how": "サイドで仕掛ける2人とトップ下が近い距離で絡み、ボランチも前線へ駆け上がる。止めずに裏やサイドへ出す。",
    "confidence": "低",
    "evidence": {
      "formation": "N",
      "attack": "Y",
      "defence": "N"
    },
    "guessed": [
      "組み立て",
      "奪った直後",
      "陣形",
      "配置"
    ],
    "sources": [
      "num-yasu",
      "num-yasu2",
      "spaia-yasu",
      "sp-yasu"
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
      "コンパクトさ",
      "配置の細部"
    ],
    "sources": [
      "yahoo-aomori",
      "jfa-aomori",
      "sp-aomori"
    ]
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
      "tempo": 0.5,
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
          "1b 2b",
          "1c",
          "1d 2d",
          "2b 2c",
          "2c 2d",
          "3c 4c",
          "4a",
          "4b 5b 5c",
          "4d 5c 5d",
          "4e"
        ],
        [
          "2b",
          "2c",
          "2d",
          "3b 3c",
          "3c 3d",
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
          "1c 2c",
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
          "0c 1c",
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
      "width": 0.5,
      "attack": 0.5,
      "risk": 0,
      "line": 0,
      "pressZone": 0,
      "pressPower": 0,
      "defStyle": -0.5,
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
          "4b 4c 5c",
          "4c 4d 5c",
          "4e 5e"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "2e 3d 3e",
          "3b 3c 4b",
          "3c 3d 4d",
          "4a",
          "5b 5c",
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
      "tempo": 0.5,
      "width": -0.5,
      "attack": -0.5,
      "risk": 1,
      "line": 0,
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
          "1e 2d 2e",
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
          "2e 3d 3e",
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
      "width": 0.5,
      "attack": 0.5,
      "risk": 0.5,
      "line": 0.5,
      "pressZone": 0.5,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0,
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
          "3a 3b 4a",
          "3b 3c",
          "3c 3d",
          "3d 3e 4e",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "2a 3a 3b",
          "2b 2c",
          "2c 2d",
          "2e 3d 3e",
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
      "tempo": -0.5,
      "width": 1,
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
      "width": 1,
      "attack": 1,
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
          "0a 1a",
          "0b 0c 1b",
          "0c 0d 1d",
          "0e 1e",
          "2a",
          "1b 1c",
          "1c 1d",
          "2e",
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
      "build": -0.5,
      "tempo": 1,
      "width": 0,
      "attack": 0,
      "risk": 0.5,
      "line": 0,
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
    "label": "4-4-1-1"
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
      "attack": 1,
      "risk": -0.5,
      "line": -0.5,
      "pressZone": -0.5,
      "pressPower": 0.5,
      "defStyle": 1,
      "compact": 0.5,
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
      "pressZone": -0.5,
      "pressPower": 0,
      "defStyle": 0.5,
      "compact": 1,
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
      "tempo": -0.5,
      "width": 0.5,
      "attack": -0.5,
      "risk": 0,
      "line": 1,
      "pressZone": 1,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": -0.5,
      "onLose": 1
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
      "compact": 1,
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
      "width": 0.5,
      "attack": 0.5,
      "risk": 0.5,
      "line": 1,
      "pressZone": 0.5,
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
      "build": -1,
      "tempo": -0.5,
      "width": 1,
      "attack": 0,
      "risk": 0,
      "line": 0.5,
      "pressZone": 0.5,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": -0.5,
      "onLose": 1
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
      "tempo": -0.5,
      "width": 0.5,
      "attack": 0,
      "risk": 0,
      "line": 0.5,
      "pressZone": 0.5,
      "pressPower": 0.5,
      "defStyle": 0,
      "compact": 1,
      "trap": 0,
      "onWin": 0,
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
      "build": -0.5,
      "tempo": 0.5,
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
          "2d",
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
          "3d",
          "3c 4c",
          "4b 5b",
          "4d 5d",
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
      "build": -1,
      "tempo": -0.5,
      "width": 1,
      "attack": 0,
      "risk": 0,
      "line": -0.5,
      "pressZone": -0.5,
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
          "0c 0d 1c",
          "0e 1e",
          "3a",
          "0b 0c 1b",
          "1c 2c",
          "3e",
          "3b",
          "3d",
          "3c 4c"
        ],
        [
          "1a 2a 2b",
          "1c 2c 2d",
          "1e 2d 2e",
          "4a",
          "1b 2b 2c",
          "2c 3c",
          "4e",
          "4b",
          "4d",
          "5c"
        ],
        [
          "2a 2b",
          "2c 2d",
          "2d 2e",
          "4a 5a",
          "2b 2c",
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
    "id": "classic-2014-running343",
    "version": 1,
    "modes": [
      "school",
      "national",
      "pro"
    ],
    "formation": "3-4-2-1",
    "tactics": {
      "build": 0.5,
      "tempo": 1,
      "width": 0,
      "attack": 0,
      "risk": 1,
      "line": 1,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0.5,
      "trap": 0,
      "onWin": 1,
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
          "1b 2b",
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
          "2b",
          "2c",
          "3d",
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
      "build": -1,
      "tempo": 0.5,
      "width": 1,
      "attack": 0.5,
      "risk": 0.5,
      "line": 1,
      "pressZone": 0.5,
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
      "line": 0,
      "pressZone": 0.5,
      "pressPower": 0.5,
      "defStyle": -0.5,
      "compact": 1,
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
          "3b",
          "3d",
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
          "4b",
          "4d",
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
      "pressPower": 1,
      "defStyle": 1,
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
          "3a",
          "3b",
          "2c 3c",
          "3d",
          "3e",
          "4b 5b 5c",
          "4d 5c 5d"
        ],
        [
          "2b",
          "2c",
          "2d",
          "3a 4a",
          "3b 4b",
          "3c",
          "3d 4d",
          "3e 4e",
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
      "build": -1,
      "tempo": 1,
      "width": 0,
      "attack": 0.5,
      "risk": 1,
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
          "3b 3c",
          "3c 3d 4d",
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
      "line": 0.5,
      "pressZone": 1,
      "pressPower": 1,
      "defStyle": 0,
      "compact": 0.5,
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
