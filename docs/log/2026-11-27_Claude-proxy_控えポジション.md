# 2026-11-27 Claude(機能代行) P2 控え7枠のポジション選択（ブランチ ai/claude-proxy-benchpos）
- 保存: club.lineup.benchPos（長さ7・各 null か GK/CB/LB/RB/DM/CM/LW/RW/AM/FW）。任意。旧データはそのまま。sim/check.js に形の検査。
- sim/friendly.js: BENCH_POSITIONS・normBenchPos・placeBench（枠のポジション変更で適性最上位をスタメン外から置く。他の控え枠にいれば入れ替え）。automaticLineup（第5引数 benchPos）・repairLineup（第6引数）が枠のポジション順に補充。GK枠はGK優先・非GK枠は非GK優先。ポジション無し枠と控えGK1人のルールは従来。baseSetup・saveBaseSetup・validateSetup が benchPos を扱う。
- ui/tactics.js: 控え枠ごとに小さなポジション選択。候補リストはその枠のポジション適性順。「能力・適性で選出」も benchPos を使う。
- テスト: sim/test/benchPos.js（run.js に登録）、handoffScreens view=bench-pos（667/844/932）。
