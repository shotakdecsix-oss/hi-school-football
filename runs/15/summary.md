# 測定 tring-r1（実行 #15）

https://github.com/shotakdecsix-oss/hi-school-football/actions/runs/51754020835

## mu-spdF

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"spdF":0.04}}'`
- 分割: 1/1
- 1分割の所要: 359〜359 秒

```
balance 対 balance  n=400 勝点率 47.5 得 1.29 失 1.36 S 11.53 被S 12.52
```

## mu-spdB

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"spdB":0.04}}'`
- 分割: 1/1
- 1分割の所要: 632〜632 秒

```
balance 対 balance  n=400 勝点率 51.4 得 1.31 失 1.31 S 12.34 被S 12.08
```

## mu-touchP

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"touch":0.3}}'`
- 分割: 1/1
- 1分割の所要: 610〜610 秒

```
balance 対 balance  n=400 勝点率 58.8 得 1.73 失 1.29 S 14.71 被S 11.19
```

## mu-touchM

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"touch":-0.3}}'`
- 分割: 1/1
- 1分割の所要: 655〜655 秒

```
balance 対 balance  n=400 勝点率 37.5 得 0.84 失 1.34 S 9.09 被S 13.52
```

## mu-reach

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"reach":0.15}}'`
- 分割: 1/1
- 1分割の所要: 619〜619 秒

```
balance 対 balance  n=400 勝点率 57.3 得 1.49 失 1.21 S 13.37 被S 11.23
```

## mu-air

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"air":2}}'`
- 分割: 1/1
- 1分割の所要: 494〜494 秒

```
balance 対 balance  n=400 勝点率 51.4 得 1.43 失 1.35 S 18.20 被S 10.71
```

## mu-shot

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{"shot":2}}'`
- 分割: 1/1
- 1分割の所要: 440〜440 秒

```
balance 対 balance  n=400 勝点率 52.6 得 1.47 失 1.32 S 12.77 被S 12.01
```

## mu-zero

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 balance balance 10 1 '{"mu":{}}'`
- 分割: 1/1
- 1分割の所要: 365〜365 秒

```
balance 対 balance  n=400 勝点率 50.0 得 1.45 失 1.45 S 12.02 被S 12.02
```

## c1

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"line":-0.5,"pressZone":-0.5,"compact":0.5,"onWin":1,"build":0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 366〜366 秒

```
{"line":-0.5,"pressZone":-0.5,"compact":0.5,"onWin":1,"build":0.5,"risk":-0.5} 対 balance  n=400 勝点率 64.5 得 1.01 失 0.53 S 8.50 被S 6.75
```

## c2

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"line":-0.5,"pressZone":-0.5,"compact":0.5,"onWin":1,"build":0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 362〜362 秒

```
{"line":-0.5,"pressZone":-0.5,"compact":0.5,"onWin":1,"build":0.5} 対 balance  n=400 勝点率 51.0 得 0.81 失 0.79 S 7.60 被S 8.78
```

## c3

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"line":-0.5,"pressZone":-0.5,"onWin":1,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 684〜684 秒

```
{"line":-0.5,"pressZone":-0.5,"onWin":1,"risk":-0.5} 対 balance  n=400 勝点率 61.8 得 1.18 失 0.72 S 9.29 被S 8.18
```

## p1

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"build":-0.5,"tempo":-0.5,"width":0.5,"onLose":0.5,"compact":0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 436〜436 秒

```
{"build":-0.5,"tempo":-0.5,"width":0.5,"onLose":0.5,"compact":0.5,"risk":-0.5} 対 balance  n=400 勝点率 43.4 得 0.94 失 1.14 S 8.39 被S 9.88
```

## p2

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"build":-0.5,"tempo":-0.5,"onLose":0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 438〜438 秒

```
{"build":-0.5,"tempo":-0.5,"onLose":0.5,"risk":-0.5} 対 balance  n=400 勝点率 53.9 得 1.11 失 1.03 S 9.32 被S 10.15
```

## p3

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"build":-0.5,"tempo":-0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 516〜516 秒

```
{"build":-0.5,"tempo":-0.5,"risk":-0.5} 対 balance  n=400 勝点率 51.0 得 1.10 失 1.05 S 9.85 被S 9.88
```

## w1

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"width":1,"attack":1,"tempo":0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 491〜491 秒

```
{"width":1,"attack":1,"tempo":0.5} 対 balance  n=400 勝点率 29.3 得 0.77 失 1.63 S 9.71 被S 12.35
```

## w2

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"width":1,"attack":1,"tempo":1,"onWin":0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 698〜698 秒

```
{"width":1,"attack":1,"tempo":1,"onWin":0.5,"risk":-0.5} 対 balance  n=400 勝点率 45.3 得 0.94 失 1.11 S 10.65 被S 10.07
```

## w3

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"width":0.5,"attack":0.5,"tempo":0.5,"onWin":0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 697〜697 秒

```
{"width":0.5,"attack":0.5,"tempo":0.5,"onWin":0.5,"risk":-0.5} 対 balance  n=400 勝点率 51.8 得 1.15 失 1.06 S 11.29 被S 9.14
```

## g1

- 対象: 872c3dd5a888eedb12327c580b8fec5f8686a635
- コマンド: `node tools/matchup.mjs 200 '{"line":0.5,"pressZone":1,"pressPower":1,"compact":1,"onLose":1,"onWin":0.5,"tempo":0.5,"risk":-0.5}' balance 10 1`
- 分割: 1/1
- 1分割の所要: 492〜492 秒

```
{"line":0.5,"pressZone":1,"pressPower":1,"compact":1,"onLose":1,"onWin":0.5,"tempo":0.5,"risk":-0.5} 対 balance  n=400 勝点率 53.5 得 1.27 失 1.10 S 13.30 被S 14.64
```
