# 測定 stayback2（実行 #27）

https://github.com/shotakdecsix-oss/hi-school-football/actions/runs/52093630036

## none

- 対象: 5d8ba38b55615a952af05d1fa13f06ceb55990a3
- コマンド: `node tools/stayback.mjs 500 none balance 1`
- 分割: 1/1
- 1分割の所要: 1240〜1240 秒

```
none 対 balance  n=1000 勝点率 82.8 得 1.86 失 0.38 S 17.80 被S 6.19 オフサイド 1.75 FW体力 0.35
```

## stay

- 対象: 5d8ba38b55615a952af05d1fa13f06ceb55990a3
- コマンド: `node tools/stayback.mjs 500 stay balance 1`
- 分割: 1/1
- 1分割の所要: 1712〜1712 秒

```
stay 対 balance  n=1000 勝点率 91.2 得 2.81 失 0.39 S 26.11 被S 6.35 オフサイド 2.41 FW体力 0.56
```

## slowRun

- 対象: 5d8ba38b55615a952af05d1fa13f06ceb55990a3
- コマンド: `node tools/stayback.mjs 500 slowRun balance 1`
- 分割: 1/1
- 1分割の所要: 1573〜1573 秒

```
slowRun 対 balance  n=1000 勝点率 82.3 得 1.95 失 0.47 S 18.37 被S 6.89 オフサイド 1.80 FW体力 0.38
```

## safeRun

- 対象: 5d8ba38b55615a952af05d1fa13f06ceb55990a3
- コマンド: `node tools/stayback.mjs 500 safeRun balance 1`
- 分割: 1/1
- 1分割の所要: 1501〜1501 秒

```
safeRun 対 balance  n=1000 勝点率 76.7 得 1.45 失 0.42 S 13.67 被S 5.63 オフサイド 1.33 FW体力 0.35
```
