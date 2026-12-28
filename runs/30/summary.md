# 測定 rundiag1（実行 #30）

https://github.com/shotakdecsix-oss/hi-school-football/actions/runs/52188405709

## base

- 対象: c37b19b51e50aece4d0efb7054e549412304daee
- コマンド: `node tools/rundiag.mjs 500 base 1`
- 分割: 1/1
- 1分割の所要: 1871〜1871 秒

```
base  n=1000 勝点率 81.6 得 2.14 失 0.61 S 18.80 xG 2.04 被S 9.10 FW体力 0.47
```

## stay

- 対象: c37b19b51e50aece4d0efb7054e549412304daee
- コマンド: `node tools/rundiag.mjs 500 stay 1`
- 分割: 1/1
- 1分割の所要: 1329〜1329 秒

```
stay  n=1000 勝点率 88.0 得 2.73 失 0.63 S 24.56 xG 3.06 被S 9.23 FW体力 0.59
```

## stay-deep6

- 対象: c37b19b51e50aece4d0efb7054e549412304daee
- コマンド: `node tools/rundiag.mjs 500 stay+deep6 1`
- 分割: 1/1
- 1分割の所要: 1149〜1149 秒

```
stay+deep6  n=1000 勝点率 78.2 得 1.89 失 0.61 S 16.34 xG 1.83 被S 8.99 FW体力 0.59
```

## noSup-burst8

- 対象: c37b19b51e50aece4d0efb7054e549412304daee
- コマンド: `node tools/rundiag.mjs 500 noSup+burst8 1`
- 分割: 1/1
- 1分割の所要: 1325〜1325 秒

```
noSup+burst8  n=1000 勝点率 88.5 得 2.95 失 0.63 S 25.53 xG 3.27 被S 9.58 FW体力 0.54
```

## sup1-burst8

- 対象: c37b19b51e50aece4d0efb7054e549412304daee
- コマンド: `node tools/rundiag.mjs 500 sup1+burst8 1`
- 分割: 1/1
- 1分割の所要: 934〜934 秒

```
sup1+burst8  n=1000 勝点率 85.3 得 2.53 失 0.61 S 21.81 xG 2.53 被S 9.15 FW体力 0.52
```
