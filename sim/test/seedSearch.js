// 試験用: 「ある出来事が起きる試合」を、シードを順に試して見つける。
// エンジンの版が変わると同じシードでも試合の流れが変わる（v41 で退場・負傷が出る試合が入れ替わった）ので、
// 試験は特定のシードで退場・負傷が起きることに頼らない。preferred から順に試し、最初に条件を満たしたシードを返す。
// 最初の候補で満たせば試合を1回回すだけ。外れたときだけ次のシードを試す。
export function seedWhere(preferred, ok, { max = 60, label = '' } = {}) {
  for (let i = 0; i < max; i++) {
    const seed = preferred + i;
    if (ok(seed)) return seed;
  }
  throw new Error(`条件を満たす試合が ${max} 試合のなかに無い（${label}。シード ${preferred}〜${preferred + max - 1}）`);
}
