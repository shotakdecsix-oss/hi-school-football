// 球の描画位置（見た目だけ。エンジンの球の位置・判定・試合の結果には触らない）。
// エンジンは保持中の球を、持ち主の「行き先の向き」0.45m 前の地面に貼り付ける。行き先が近いと向きが飛び、球が1コマで約0.5m跳ねる
// （1試合 約2,500回。docs/log/2026-12-01_Claude-3d_3Dモーションの調査と提案.md）。受けた瞬間・奪った瞬間も1コマで足元へ移る。
// ここでは:
// - 保持中: 球を持ち主の足元（走る向き）になめらかに置き、走りの歩調に合わせてドリブルのタッチ（前へ押し出して追いつく）を作る。
//   相手が近い・ラインが近いときは押し出しを弱め、球を相手の体の中やラインの向こうに描かない。エンジンの位置からのずれは最大 MAX_DEV。
// - 保持の始まり（受ける・奪う）と終わり（蹴る・離れる）: 直前の描画位置からつなぎ、差を短い時間で消す（瞬間移動しない）。
//   浮いた球を受けたときは、重力で足元へ落とす。胸・もも・頭で受けるとき（持ち主の rcvAt。view3d.js の rcvPoint）は、
//   先に体の当たる所へ運んでから（受けた球の勢いのまま）、そこから跳ね返して落とす（体の中・頭の後ろを通らない）。
// - 自由な球（飛ぶ・転がる）: つなぎの差が消えたあとはエンジンの位置そのもの（シュート・セーブ・カット・ブロック・ラインは結果どおり）。
// three・DOM に触らない純粋な部品。座標はエンジンと同じ（x・y=横・h=球の中心の高さ。地面で BALL_R）。
export const BV = {
  CARRY_R: 0.42,    // 足元の球の、持ち主の中心からの距離（m）
  SIDE: 0.07,       // 足元の球の、タッチする足（右）の側への寄り（m）
  PUSH_V0: 2.2,     // 押し出しが始まる走る速さ（m/s）
  PUSH_V1: 5.7,     // 押し出しが最大 PUSH_MAX になる速さ
  PUSH_MAX: 0.55,   // ドリブルで前へ押し出す距離（m。足元から）
  PUSH_SPRINT: 0.2, // 全力（7.7m/s）でさらに足す分
  SPRINT_V: 5.5,    // これより速いと、2歩調に1回のタッチ（大きく蹴り出して追う）
  OPP_NEAR: 1.3, OPP_FAR: 3.5, // 相手がこれより近いと押し出しなし・遠いと最大
  OPP_MIN: 0.55,    // 球の中心を相手の足元からこれ以上離す（近いときはエンジンの位置へ寄せる）
  MAX_DEV: 0.8,     // エンジンの位置からのずれの上限（m・水平）
  TAU_FREE: 0.06,   // 自由な球: つなぎの差が消える時定数（秒）
  TAU_HOLD: 0.05,   // 保持中: 足元の目標の位置へ寄る時定数（秒）。受けた球もこれで足元へ収まる
  VREL: 6,          // 保持中の球が持ち主に対して動く速さの上限（m/s）。エンジンの球の跳ね（1コマで約0.5m）をなめらかにする
  VFIX: 10,         // ずれの上限・相手の足元から離す直しの速さの上限（m/s）
  TAU_AIR: 0.16,    // 浮いた球を受けたとき（横の収まり。縦は重力）
  OMEGA: 7,         // 足元の球が持ち主のまわりを回る速さの上限（rad/s）
  OMEGA_RECV: 12,   // 受けた直後（0.3秒）の回る速さの上限（受けて向きを変える）
  JUMP: 3,          // 1回の描画でエンジンの球がこれ以上動いたら置き直し（再開・前後半）として、つながずにそのまま描く
  SNAP: 2.5,        // 保持の始まりに足元までこれ以上離れていたら、つながずに置く
  PH0: Math.PI,     // タッチする瞬間の歩調の位相（右足が着く直前。footwork.js の歩調）
  TAP: 0.16,        // タッチの足の動きの長さ（秒）
  // GK が手で持つとき（p.hands）: 胸の前に持つ。配球（p.rel）の前に、転がす・投げる手の位置／パントキックで落とす高さへ
  HAND_F: 0.40,     // 胸の前の球の、体の中心からの前への距離（m）
  HAND_H: 1.06,     // 胸の前の球の高さ（エンジンと同じ基準の中心の高さ。描画の中心は +0.09m）
  VREL_H: 9,        // 手へ収まる・手から離す球の速さの上限（m/s）
  T_REL: 0.3,       // 配球の前に、手から放す点へ寄せる時間（秒）
  T_DROP: 0.35,     // パントキック: 手から落としてから蹴るまで（秒）
  // 胸・もも・頭で受けるとき（p.rcvAt）: 体の当たる所へ運ぶ速さ（受けた球の速さを、この範囲に収める）・運ぶ時間の上限
  VHIT0: 6, VHIT1: 14, T_HIT: 0.15,
  H_KEEP: 0.95,     // 体から跳ね返った球は、この高さ（中心）より下へ落ちるまで横へ動かさない
};
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - TAU * Math.round(a / TAU);

// HL・HW: ピッチの半分の長さ・幅。BALL_R: エンジンの球の半径（地面の球の中心の高さ）
export function createBallView({ HL, HW, BALL_R }) {
  const s = { ok: false, mode: 0, holder: -1, x: 0, y: 0, h: BALL_R, vx: 0, vy: 0, vh: 0, ex: 0, ey: 0, ox: 0, oy: 0, oh: 0, air: 0, fall: 0, hit: 0, hv: 0, ang: 0, r: 0.42, rx: 0, ry: 0, t0: 0, A: 0, n: 0, cyc: 1 };
  const out = { x: 0, y: 0, h: BALL_R, vx: 0, vy: 0, vh: 0, tap: -1, dev: 0 };
  function reset() { s.ok = false; s.mode = 0; s.holder = -1; s.air = 0; s.hit = 0; s.A = 0; }
  // 足元の球の位置（持ち主 p の向き・速さ・歩調から）。外から tap（タッチの瞬間）を受け取る
  // fx, fy: 保持の始まりに、球がいまある位置（そこから持ち主のまわりを回って足元へ収まる。体を突き抜けない）
  function carry(p, i, team, pl, ex, ey, dt, time, fresh, fx, fy) { // ex, ey: 保持しているコマのエンジンの球（貼り付けの位置）
    if (p.hands) { // 手の中: 地面の上ではエンジンの球から MAX_DEV 以内（高さは胸）。相手がすぐ前にいるときは体へ引き寄せる（相手の体に球が入らない）
      const c = handsSpot(p, time);
      let near = 9; for (let j = 0; j < pl.length; j++) if (team(j) !== team(i)) near = Math.min(near, Math.hypot(pl[j].x - c[0], pl[j].z - c[1]));
      if (near < BV.OPP_MIN) { const k = Math.max(0.3, near / BV.OPP_MIN); c[0] = p.x + (c[0] - p.x) * k; c[1] = p.z + (c[1] - p.z) * k; }
      const dx = c[0] - ex, dy = c[1] - ey, d = Math.hypot(dx, dy);
      if (d > BV.MAX_DEV) { c[0] = ex + dx * BV.MAX_DEV / d; c[1] = ey + dy * BV.MAX_DEV / d; }
      return c;
    }
    // 向きと距離: 走っている（1.2m/s 超）ときは走る向きの足元、遅いときはエンジンの球の向き・距離（再開の止まった球はその位置に収まる）。急に回らない
    const slow = p.spd <= 1.2;
    const tA = slow ? Math.atan2(ey - p.z, ex - p.x) : Math.atan2(p.vz, p.vx), tR = slow ? clamp(Math.hypot(ex - p.x, ey - p.z), 0.2, 1.5) : BV.CARRY_R;
    if (fresh) { s.ang = fx === undefined ? tA : Math.atan2(fy - p.z, fx - p.x); s.r = fx === undefined ? tR : clamp(Math.hypot(fx - p.x, fy - p.z), 0.2, 2.5); }
    else { const om = time - s.t0 < 0.3 ? BV.OMEGA_RECV : BV.OMEGA; s.ang += clamp(wrap(tA - s.ang), -om * dt, om * dt); s.r += (tR - s.r) * (1 - Math.exp(-dt / (time - s.t0 < 0.3 ? 0.06 : 0.1))); }
    // 押し出しの大きさ: 走る速さ・相手の近さ。蹴る直前（振りかぶり）・トラップなどの姿勢の間は押し出さない
    let oppD = 99;
    for (let j = 0; j < pl.length; j++) if (team(j) !== team(i)) { const d = Math.hypot(pl[j].x - p.x, pl[j].z - p.z); if (d < oppD) oppD = d; }
    let A = clamp((p.spd - BV.PUSH_V0) / (BV.PUSH_V1 - BV.PUSH_V0), 0, 1) * BV.PUSH_MAX + clamp((p.spd - BV.PUSH_V1) / 2, 0, 1) * BV.PUSH_SPRINT;
    A *= clamp((oppD - BV.OPP_NEAR) / (BV.OPP_FAR - BV.OPP_NEAR), 0, 1);
    const busy = !!(p.strike || p.kick > 0 || p.pose);
    if (busy) A = 0;
    s.A = fresh ? A : s.A + (A - s.A) * (1 - Math.exp(-dt / 0.15));
    // 歩調に合わせたタッチ: 右足が着く直前（位相 PH0）ごとに、球を足元から前へ押し出し、追いついたところで次のタッチ。
    // 足の動き（tap）は球に届く TAP/2 秒前から始める
    const per = TAU * s.cyc, ph = p.ph - BV.PH0, Tc = s.cyc * (1.05 + 0.24 * Math.min(10, Math.max(0, p.spd))) / Math.max(0.5, p.spd);
    const lead = clamp(BV.TAP / 2 / Tc, 0, 0.4), n = Math.floor(ph / per + lead), phi = ph / per - Math.floor(ph / per);
    if (fresh) s.n = n;
    else if (n !== s.n) { s.n = n; if (s.A > 0.06 && !busy) out.tap = i; s.cyc = p.spd > BV.SPRINT_V ? 2 : 1; }
    const run = clamp((p.spd - 1.2) / 1.5, 0, 1), d = s.r + s.A * Math.sin(Math.PI * Math.pow(phi, 0.75)), c = Math.cos(s.ang), sn = Math.sin(s.ang);
    let cx = p.x + c * d - sn * BV.SIDE * run, cy = p.z + sn * d + c * BV.SIDE * run;
    // 蹴る直前: 振りかぶりの間に、蹴る瞬間のエンジンの球の位置（足が当たる所）へ寄せる
    const st = p.strike;
    if (st && time < st.time) { const w = clamp(1 - (st.time - time) / 0.22, 0, 1); cx += (st.bx - cx) * w; cy += (st.bz - cy) * w; }
    // 相手の体の中に描かない: 相手の足元から OPP_MIN 未満なら、エンジンの位置へ寄せる
    let w = 0;
    for (let j = 0; j < pl.length; j++) if (team(j) !== team(i)) { const d2 = Math.hypot(pl[j].x - cx, pl[j].z - cy); if (d2 < BV.OPP_MIN) w = Math.max(w, (BV.OPP_MIN - d2) / BV.OPP_MIN); }
    if (w > 0) { cx += (ex - cx) * Math.min(1, 2 * w); cy += (ey - cy) * Math.min(1, 2 * w); }
    // ラインの向こうに描かない（エンジンの球が場内のとき）
    if (Math.abs(ex) <= HL && Math.abs(ey) <= HW) { cx = clamp(cx, -HL + 0.02, HL - 0.02); cy = clamp(cy, -HW + 0.02, HW - 0.02); }
    // ずれの上限
    const dx = cx - ex, dy = cy - ey, dd = Math.hypot(dx, dy);
    if (dd > BV.MAX_DEV) { cx = ex + dx * BV.MAX_DEV / dd; cy = ey + dy * BV.MAX_DEV / dd; }
    return [cx, cy];
  }
  // GK が手で持つ球の位置（胸の前）。配球の前（p.rel = { time: 放す/蹴る時刻, bx, bz: その時のエンジンの球, rh: 放す高さ, punt }）は、放す点へ寄せる。
  // パントキックは、蹴る T_DROP 秒前に手から落とし、重力で蹴る高さへ
  function handsSpot(p, time) {
    let cx = p.x + Math.cos(p.h) * BV.HAND_F, cy = p.z + Math.sin(p.h) * BV.HAND_F, ch = BV.HAND_H;
    const r = p.rel;
    if (r && time < r.time + 0.05) {
      const t0 = Math.max(r.t0 ?? -1e9, r.time - (r.punt ? BV.T_DROP : BV.T_REL)), w = clamp((time - t0) / Math.max(0.05, r.time - t0), 0, 1); // 知ってから（先読み）放すまでの割合
      if (r.punt) { ch = r.rh + (ch - r.rh) * (1 - w * w); cx += (r.bx - cx) * w; cy += (r.bz - cy) * w; } // 手から落とす（だんだん速く）
      else { const e = w * w * (3 - 2 * w); cx += (r.bx - cx) * e; cy += (r.bz - cy) * e; ch += (r.rh - ch) * e; }
    }
    return [cx, cy, ch];
  }
  // 1回の描画。ex, ey, eh = エンジンの球（補間した位置。eh は中心の高さ）・gx, gy = 保持しているコマのエンジンの球（受ける瞬間は、足元へ移ったあとの位置）
  // holder = 表示の保持者（-1 なし）・pl = 選手（x, z, spd, vx, vz, ph, strike, kick, pose）・team(i) = 選手のチーム
  // dt = 試合の秒（前の描画から）・time = 表示の時刻（試合の秒）・fine = 細かく進めている（早送り・時刻の飛びでない）
  function update(ex, ey, eh, gx, gy, holder, pl, team, dt, time, fine) {
    out.tap = -1;
    const jump = s.ok && Math.hypot(ex - s.ex, ey - s.ey) > BV.JUMP;
    const px = s.x, py = s.y, ph = s.h;
    s.ex = ex; s.ey = ey;
    if (!fine || !s.ok || jump) { // つながない: エンジンの位置（保持中は足元）へ置く
      s.ok = true; s.air = 0; s.hit = 0; s.ox = s.oy = s.oh = 0;
      if (holder >= 0 && fine) { const c = carry(pl[holder], holder, team, pl, gx, gy, 0, time, true); s.x = c[0]; s.y = c[1]; s.rx = c[0] - pl[holder].x; s.ry = c[1] - pl[holder].z; s.h = BALL_R; s.mode = 1; s.holder = holder; }
      else { s.x = ex; s.y = ey; s.h = eh; s.mode = 0; s.holder = -1; }
      s.vx = s.vy = s.vh = 0;
    } else if (holder >= 0) {
      const fresh = s.mode !== 1 || s.holder !== holder, P = pl[holder];
      const far = fresh && Math.hypot(px - P.x, py - P.z) > BV.SNAP; // 遠ければつながずに置く（再開など）
      if (fresh) s.t0 = time;
      const c = carry(P, holder, team, pl, gx, gy, dt, time, fresh, far ? undefined : px, far ? undefined : py);
      if (fresh) { // 保持の始まり（受ける・奪う・再開）: いまの描画位置からつなぐ
        if (far) { s.rx = c[0] - P.x; s.ry = c[1] - P.z; s.air = 0; s.hit = 0; s.h = P.hands ? c[2] : BALL_R; }
        else {
          s.rx = px - P.x; s.ry = py - P.z; s.air = !P.hands && ph > BALL_R + 0.25 ? 1 : 0; s.fall = Math.min(0, s.vh) * 0.2;
          // 胸・もも・頭で受ける: 球が体の前の側（向きから約100°以内）から来るときだけ、当たる所へ運ぶ
          s.hit = s.air && P.rcvAt && s.rx * Math.cos(P.h || 0) + s.ry * Math.sin(P.h || 0) > -0.2 * Math.hypot(s.rx, s.ry) ? 1 : 0;
          if (s.hit) s.hv = clamp(Math.hypot(s.vx, s.vy, s.vh), BV.VHIT0, BV.VHIT1);
        }
        s.mode = 1; s.holder = holder;
      }
      if (P.hands) { // GK が手で持つ: 胸の前（配球の前は放す点）へ、高さも含めて寄せる。配球の間は目標そのもの（いまの位置から滑らかに動く）を追う
        const k = P.rel ? 1 : 1 - Math.exp(-dt / BV.TAU_HOLD);
        let mx = (c[0] - P.x - s.rx) * k, my = (c[1] - P.z - s.ry) * k, mh = (c[2] - s.h) * k;
        const L = Math.hypot(mx, my, mh), Lm = BV.VREL_H * dt;
        if (L > Lm) { mx *= Lm / L; my *= Lm / L; mh *= Lm / L; }
        s.rx += mx; s.ry += my; s.h += mh; s.air = 0;
        s.x = P.x + s.rx; s.y = P.z + s.ry;
      } else if (s.hit) { // 胸・もも・頭で受ける: 体の当たる所（P.rcvAt）へ、受けた球の勢いで運ぶ。着いたら跳ね返って落ちる（次から s.air）
        const R = P.rcvAt;
        if (!R) { s.hit = 0; s.x = P.x + s.rx; s.y = P.z + s.ry; }
        else {
          let mx = R[0] - s.x, my = R[1] - s.y, mh = R[2] - s.h; const L = Math.hypot(mx, my, mh), Lm = s.hv * dt;
          if (L > Lm) { mx *= Lm / L; my *= Lm / L; mh *= Lm / L; }
          s.x += mx; s.y += my; s.h += mh; s.rx = s.x - P.x; s.ry = s.y - P.z;
          if (L <= Lm + 0.02 || time - s.t0 > BV.T_HIT) { s.hit = 0; s.air = 2; s.fall = R[3]; } // air=2: 体から跳ね返った球（高いうちは横へ寄せない）
        }
      } else {
        // 持ち主から見た球の位置を、目標（足元・タッチ・蹴る位置）へ寄せる。速さに上限（跳ねは滑らかに・受けた球は勢いを殺して足元へ）
        const k = s.air === 2 && s.h > BV.H_KEEP ? 0 : 1 - Math.exp(-dt / (s.air ? BV.TAU_AIR : BV.TAU_HOLD)); // 頭・胸から落ちる球は、胸の高さより下へ落ちるまで足元へ寄せない（顔・体の中を通らない）
        let mx = (c[0] - P.x - s.rx) * k, my = (c[1] - P.z - s.ry) * k;
        const L = Math.hypot(mx, my), Lm = BV.VREL * dt;
        if (L > Lm) { mx *= Lm / L; my *= Lm / L; }
        s.rx += mx; s.ry += my;
        s.x = P.x + s.rx; s.y = P.z + s.ry;
        // 最後の守り: 受けた直後（足元へ移る間）を過ぎたら、エンジンの位置から MAX_DEV を超えない・相手の足元へ寄らない。
        // 直す量は1回の描画で VFIX×dt まで（瞬間移動しない）
        let fx = 0, fy = 0;
        if (time - s.t0 > 0.12) { const dx = s.x - gx, dy = s.y - gy, dd = Math.hypot(dx, dy); if (dd > BV.MAX_DEV) { fx -= dx * (1 - BV.MAX_DEV / dd); fy -= dy * (1 - BV.MAX_DEV / dd); } }
        for (let j = 0; j < pl.length; j++) {
          if (team(j) === team(holder)) continue;
          const d = Math.hypot(s.x - pl[j].x, s.y - pl[j].z);
          if (d < BV.OPP_MIN && d < Math.hypot(gx - pl[j].x, gy - pl[j].z)) { fx = gx - s.x; fy = gy - s.y; break; }
        }
        const fl = Math.hypot(fx, fy), fm = BV.VFIX * dt;
        if (fl > fm) { fx *= fm / fl; fy *= fm / fl; }
        s.x += fx; s.y += fy;
        s.rx = s.x - P.x; s.ry = s.y - P.z;
        if (s.air) { // 浮いた球を受けた: 重力で足元へ落ち、小さく弾む。すぐ蹴るときは、蹴る瞬間までに足元へ落とす
          s.fall -= 9.8 * dt;
          const st = P.strike, rem = st ? st.time - 0.03 - time : 0;
          if (rem > 0.005 && s.h > BALL_R) s.fall = Math.min(s.fall, -(s.h - BALL_R) / rem);
          s.h += s.fall * dt;
          if (s.h <= BALL_R) { s.h = BALL_R; if (s.fall < -1.2) s.fall = -s.fall * 0.3; else { s.fall = 0; s.air = 0; } }
          const R = P.rcvAt; // 体から跳ね返った球: 当たった部分（頭・胸・もも）の中に入れない（体が動いても、横へ押し出す。1コマの動きは VHIT1 まで）
          if (s.air === 2 && R && R.length > 7) {
            const ddx = s.x - R[4], ddy = s.y - R[5], dz = s.h - R[6], hd = Math.hypot(ddx, ddy);
            if (Math.abs(dz) < R[7]) {
              const need = Math.sqrt(R[7] * R[7] - dz * dz);
              if (hd < need) {
                const ux = hd > 1e-3 ? ddx / hd : Math.cos(P.h || 0), uy = hd > 1e-3 ? ddy / hd : Math.sin(P.h || 0);
                let mx = R[4] + ux * need - s.x, my = R[5] + uy * need - s.y; const L = Math.hypot(mx, my), Lm = BV.VHIT1 * dt;
                if (L > Lm) { mx *= Lm / L; my *= Lm / L; }
                s.x += mx; s.y += my; s.rx = s.x - P.x; s.ry = s.y - P.z;
              }
            }
          }
        } else s.h = BALL_R;
      }
    } else {
      if (s.mode !== 0) { s.ox = px - ex; s.oy = py - ey; s.oh = ph - eh; s.mode = 0; s.holder = -1; s.air = 0; s.hit = 0; } // 離れる: いまの描画位置からつなぐ
      const k = 1 - Math.exp(-dt / BV.TAU_FREE);
      s.ox -= s.ox * k; s.oy -= s.oy * k; s.oh -= s.oh * k;
      s.x = ex + s.ox; s.y = ey + s.oy; s.h = Math.max(BALL_R, eh + s.oh);
    }
    if (Math.abs(ex) <= HL && Math.abs(ey) <= HW && Math.abs(gx) <= HL && Math.abs(gy) <= HW) { s.x = clamp(s.x, -HL, HL); s.y = clamp(s.y, -HW, HW); } // ラインの向こうに描かない
    if (dt > 0 && !jump && fine) { s.vx = (s.x - px) / dt; s.vy = (s.y - py) / dt; s.vh = (s.h - ph) / dt; }
    out.x = s.x; out.y = s.y; out.h = s.h; out.vx = s.vx; out.vy = s.vy; out.vh = s.vh; out.dev = holder >= 0 ? Math.hypot(s.x - gx, s.y - gy) : Math.hypot(s.x - ex, s.y - ey);
    return out;
  }
  // 描画の球を、ここへ置く（再開の演出: 中断中の置き直し・スローインで頭の上へ。つながずに置く）。エンジンの球 (ex, ey, eh) との差を覚え、
  // 演出が終わった次の update が、自由な球としてその差を消してエンジンの位置へつなぐ（瞬間移動しない）
  function place(ex, ey, eh, x, y, h) {
    s.ok = true; s.mode = 0; s.holder = -1; s.air = 0; s.hit = 0; s.ex = ex; s.ey = ey;
    s.vx = (x - s.x) * 0; s.vy = 0; s.vh = 0;
    s.x = x; s.y = y; s.h = h; s.ox = x - ex; s.oy = y - ey; s.oh = h - eh;
    out.x = x; out.y = y; out.h = h; out.vx = out.vy = out.vh = 0; out.tap = -1; out.dev = Math.hypot(x - ex, y - ey);
    return out;
  }
  return { update, place, reset, state: s };
}
