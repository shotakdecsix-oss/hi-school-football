// トップ画面の背景（9幕）。docs/design/gemini/14_シネマティックトップ画面案.html の描画部分を移植した（元のHTMLは変えない）。
// DOM・タイマーは持たない。呼ぶ側（titleCinema.js）が canvas と経過秒を渡す。論理サイズは 844×390。
export const CINEMA_W = 844, CINEMA_H = 390, CINEMA_ACT_SEC = 4, CINEMA_ACTS = 9;

export function createCinemaScene(target, buffer, accent) {
  /* =========================================================
     定数・チャプター定義
  ========================================================= */
  const W = 844;
  const H = 390;
  const ACT_SEC = 4.0;
  const ACTS = [
    { tag: 'STAGE 01｜HIGH SCHOOL',    text: '薄茶色の土で仲間と笑い、追いかけた日々' },
    { tag: 'STAGE 01｜RETIREMENT',     text: '雨の土に膝をつき──頬を伝う、涙の引退' },
    { tag: 'STAGE 02｜J.LEAGUE',       text: '立ちはだかるプロの壁、悔しさを噛みしめる夜' },
    { tag: 'STAGE 02｜AWAKENING',      text: '限界の先へ。泥臭く走り抜き、覚醒する' },
    { tag: 'STAGE 02｜OVERSEAS',       text: '日本から世界へ。覚悟を胸に海を渡る' },
    { tag: 'STAGE 02｜EUROPE BATTLE',  text: '世界の強豪との激闘。己の技を叩きつけろ' },
    { tag: 'STAGE 03｜JAPAN NATIONAL', text: '再び集う誇り。胸のエンブレムに誓う' },
    { tag: 'STAGE 03｜JAPAN GOAL',     text: '歓声が爆発する──渾身の一撃、ゴール！' },
    { tag: 'STAGE 03｜WORLD GLORY',    text: '歓喜の頂点へ──世界一を掴み取れ' }
  ];
  const TOTAL_SEC = ACT_SEC * ACTS.length; // 36.0s

  const state = {
    theme: 'pop',
    accent: '#1d4ed8',
    playing: true,
    reducedMotion: false,
    cinemaBars: true,
    elapsed: 0.9,
    lastTs: 0,
    fpsFrames: 0,
    fpsLastTs: 0,
    dragX: 0,
    dragY: 0,
    targetDragX: 0,
    targetDragY: 0,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0
  };

  let canvas = null;
  let ctx = null;
  let viewportBox = null;
  let charBuffer = null;
  let charBufCtx = null;

  /* =========================================================
     事前生成パーティクル＆地形データ
  ========================================================= */
  function seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  const rand = seededRand(20261221);

  const dustParticles = Array.from({ length: 42 }, () => ({
    x: (rand() - 0.5) * 900,
    y: rand() * 220,
    z: 80 + rand() * 520,
    r: 1.5 + rand() * 3.8,
    sp: 18 + rand() * 38,
    ph: rand() * Math.PI * 2
  }));

  const rainDrops = Array.from({ length: 130 }, () => ({
    x: (rand() - 0.5) * 1100,
    y: rand() * 500,
    z: 40 + rand() * 480,
    len: 14 + rand() * 24,
    sp: 340 + rand() * 280
  }));

  const turfChips = Array.from({ length: 48 }, () => ({
    x: (rand() - 0.5) * 420,
    y: rand() * 110,
    z: 40 + rand() * 320,
    vx: -140 - rand() * 220,
    vy: -40 - rand() * 90,
    sz: 2.5 + rand() * 4.5,
    ph: rand() * Math.PI * 2
  }));

  // 紙吹雪（金・虹は不使用：白・氷青・スカイ・ロイヤルブルー・差し色の赤のみ）
  const confettiColors = ['#f8fafc', '#f8fafc', '#bae6fd', '#38bdf8', '#1d4ed8', '#e11d48'];
  const confetti = Array.from({ length: 145 }, (_, i) => ({
    x: (rand() - 0.5) * 920,
    y: -120 + rand() * 540,
    z: 50 + rand() * 520,
    w: 5 + rand() * 7,
    h: 3 + rand() * 4.5,
    spY: 46 + rand() * 68,
    spRot: (rand() - 0.5) * 7,
    ph: rand() * Math.PI * 2,
    sway: 18 + rand() * 34,
    col: confettiColors[i % confettiColors.length === 5 && rand() > 0.52 ? 0 : i % confettiColors.length]
  }));

  const crowdLights = Array.from({ length: 180 }, () => ({
    u: (rand() - 0.5) * 2.1,
    row: Math.floor(rand() * 5),
    ph: rand() * Math.PI * 2,
    kind: rand()
  }));

  const dirtPatches = Array.from({ length: 46 }, () => ({
    x: (rand() - 0.5) * 860,
    z: 60 + rand() * 480,
    w: 60 + rand() * 110,
    d: 32 + rand() * 64,
    tone: rand() > 0.5 ? 1 : -1
  }));

  const dirtPuddles = [
    { x: -165, z: 215, rx: 68, rz: 24 },
    { x: 145,  z: 248, rx: 82, rz: 28 },
    { x: -45,  z: 350, rx: 94, rz: 26 },
    { x: 255,  z: 335, rx: 58, rz: 20 }
  ];

  // 地球儀用 大陸ポリゴン（[緯度, 経度]）
  const CONTINENT_POLYS = [
    [[70,-9],[68,28],[62,55],[72,95],[70,138],[62,162],[52,142],[44,135],[36,126],[28,121],[21,108],[10,104],[15,96],[22,88],[10,77],[25,64],[20,56],[14,43],[24,37],[35,34],[42,26],[40,14],[44,0],[50,-5],[58,5]],
    [[44,145],[41,142],[37,141],[33,132],[31,130],[34,131],[36,136],[40,140],[43,141]],
    [[35,-6],[37,10],[32,32],[20,38],[10,50],[-5,40],[-20,35],[-34,18],[-15,12],[4,9],[6,-8],[15,-17],[28,-12]],
    [[-12,130],[-14,143],[-26,153],[-38,146],[-34,115],[-22,114]],
    [[68,-160],[70,-125],[60,-95],[50,-62],[35,-76],[25,-81],[18,-96],[12,-86],[20,-105],[32,-117],[48,-124],[58,-138]],
    [[10,-75],[5,-52],[-8,-35],[-24,-43],[-42,-64],[-54,-69],[-40,-73],[-18,-71],[-4,-80]]
  ];

  /* =========================================================
     数学・色・3D透視投影エンジン
  ========================================================= */
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOut = (t) => {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  };

  function hexToRgb(hex) {
    const c = (hex || '#1d4ed8').replace('#', '');
    if (c.length !== 6) return { r: 29, g: 78, b: 216 };
    return { r: parseInt(c.slice(0, 2), 16), g: parseInt(c.slice(2, 4), 16), b: parseInt(c.slice(4, 6), 16) };
  }

  function rgba(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
  }

  function shadeHex(hex, factor) {
    const { r, g, b } = hexToRgb(hex);
    return `rgb(${clamp(Math.round(r * factor), 0, 255)},${clamp(Math.round(g * factor), 0, 255)},${clamp(Math.round(b * factor), 0, 255)})`;
  }

  function project3D(wx, wy, wz, cam) {
    const dx = wx - cam.x;
    const dy = wy - cam.y;
    const dz = wz - cam.z;
    const cy = Math.cos(cam.yaw || 0);
    const sy = Math.sin(cam.yaw || 0);
    const x1 = dx * cy - dz * sy;
    const z1 = dx * sy + dz * cy;
    const cp = Math.cos(cam.pitch || 0);
    const sp = Math.sin(cam.pitch || 0);
    const y2 = dy * cp - z1 * sp;
    const z2 = dy * sp + z1 * cp;
    if (z2 < 10) return null;
    const f = cam.fov || 460;
    const s = f / z2;
    let sx = x1 * s;
    let sy2 = -y2 * s;
    if (cam.roll) {
      const cr = Math.cos(cam.roll);
      const sr = Math.sin(cam.roll);
      const rx = sx * cr - sy2 * sr;
      const ry = sx * sr + sy2 * cr;
      sx = rx; sy2 = ry;
    }
    return { x: W * 0.5 + sx, y: H * 0.56 + sy2, s, z: z2 };
  }

  function poly3D(pts, cam) {
    const projected = [];
    for (let i = 0; i < pts.length; i++) {
      const p = project3D(pts[i][0], pts[i][1], pts[i][2], cam);
      if (!p) return false;
      projected.push(p);
    }
    ctx.beginPath();
    ctx.moveTo(projected[0].x, projected[0].y);
    for (let i = 1; i < projected.length; i++) {
      ctx.lineTo(projected[i].x, projected[i].y);
    }
    ctx.closePath();
    return true;
  }

  /* =========================================================
     背景・グラウンド・スタジアム共通描画
  ========================================================= */
  function drawSkyGradient(top, mid, bot) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawSunRays(cx, cy, col, count = 10, spread = Math.PI * 1.4, alpha = 0.14) {
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < count; i++) {
      const a = -spread * 0.5 + (i / Math.max(1, count - 1)) * spread;
      const w = 0.045 + (i % 2) * 0.03;
      const g = ctx.createLinearGradient(0, 0, Math.cos(a) * 520, Math.sin(a) * 520);
      g.addColorStop(0, rgba(col, alpha));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - w) * 520, Math.sin(a - w) * 520);
      ctx.lineTo(Math.cos(a + w) * 520, Math.sin(a + w) * 520);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 高校背景（校舎・時計・体育館・防球ネット・校旗・遠山）を3D透視空間で描画
   */
  function drawSchoolBuildings3D(cam, accentCol, opts = {}) {
    const rainy = !!opts.rainy;
    const t = opts.t || 0;

    // 遠景の山並み
    const hillPts = [
      [-860, 0, 790], [-640, 128, 790], [-420, 76, 790], [-180, 146, 790],
      [60, 88, 790], [280, 152, 790], [540, 92, 790], [860, 134, 790], [860, 0, 790]
    ];
    if (poly3D(hillPts, cam)) {
      ctx.fillStyle = rainy ? '#3d4f63' : '#6c9c8c';
      ctx.fill();
    }

    // 校舎本体（左〜中央）
    const wallMain = rainy ? '#8e98a6' : '#f1ebd9';
    const wallSide = rainy ? '#6d7887' : '#d8d0ba';
    const roofCol  = rainy ? '#5a6573' : '#b4aa95';
    const winCol   = rainy ? '#4a647d' : '#7cb0d4';

    if (poly3D([[-470, 0, 635], [-70, 0, 635], [-70, 124, 635], [-470, 124, 635]], cam)) {
      ctx.fillStyle = wallMain;
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 1.4;
      ctx.fill();
      ctx.stroke();
    }
    // 屋上パラペット・手すり
    if (poly3D([[-478, 124, 630], [-62, 124, 630], [-62, 136, 630], [-478, 136, 630]], cam)) {
      ctx.fillStyle = roofCol;
      ctx.fill();
    }
    // 校舎の塔屋（時計）
    if (poly3D([[-170, 134, 635], [-92, 134, 635], [-92, 168, 635], [-170, 168, 635]], cam)) {
      ctx.fillStyle = wallSide;
      ctx.fill();
    }
    const clk = project3D(-131, 151, 630, cam);
    if (clk) {
      const cr = clamp(clk.s * 11, 3.5, 16);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(clk.x, clk.y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(clk.x, clk.y);
      ctx.lineTo(clk.x, clk.y - cr * 0.62);
      ctx.moveTo(clk.x, clk.y);
      ctx.lineTo(clk.x + cr * 0.45, clk.y + cr * 0.16);
      ctx.stroke();
    }
    // 校舎の窓列（3階建て）
    ctx.fillStyle = winCol;
    for (let row = 0; row < 3; row++) {
      const wy0 = 26 + row * 32;
      for (let col = 0; col < 7; col++) {
        const wx0 = -445 + col * 51;
        if (poly3D([[wx0, wy0, 631], [wx0 + 34, wy0, 631], [wx0 + 34, wy0 + 18, 631], [wx0, wy0 + 18, 631]], cam)) {
          ctx.fill();
        }
      }
    }

    // 体育館（右側・アーチ屋根）
    const gymArc = [];
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      const wx = 175 + f * 310;
      const wy = 92 + Math.sin(f * Math.PI) * 38;
      gymArc.push([wx, wy, 640]);
    }
    if (poly3D(gymArc, cam)) {
      ctx.fillStyle = rainy ? '#5b6878' : '#8fa6b5';
      ctx.fill();
    }
    if (poly3D([[180, 0, 640], [480, 0, 640], [480, 92, 640], [180, 92, 640]], cam)) {
      ctx.fillStyle = rainy ? '#7e8999' : '#dfe5e8';
      ctx.strokeStyle = 'rgba(15,23,42,0.4)';
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
    }
    if (poly3D([[208, 64, 636], [452, 64, 636], [452, 82, 636], [208, 82, 636]], cam)) {
      ctx.fillStyle = winCol;
      ctx.fill();
    }
    if (poly3D([[304, 0, 636], [356, 0, 636], [356, 42, 636], [304, 42, 636]], cam)) {
      ctx.fillStyle = rainy ? '#475569' : '#64748b';
      ctx.fill();
    }

    // 樹木
    const treeData = [
      [-555, 58, 610], [-20, 44, 622], [32, 36, 620],
      [118, 52, 618], [520, 56, 612], [600, 46, 618]
    ];
    for (const [tx, tr, tz] of treeData) {
      const trunk = project3D(tx, 0, tz, cam);
      const crown = project3D(tx, tr * 0.95, tz, cam);
      if (!trunk || !crown) continue;
      ctx.fillStyle = rainy ? '#433e3c' : '#6b513e';
      const tw = clamp(trunk.s * 8, 2, 12);
      ctx.fillRect(trunk.x - tw * 0.5, crown.y, tw, Math.max(4, trunk.y - crown.y));
      const cr = clamp(crown.s * tr, 8, 70);
      ctx.fillStyle = rainy ? '#365047' : '#3f7d58';
      ctx.beginPath();
      ctx.arc(crown.x, crown.y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rainy ? '#46635a' : '#5ea373';
      ctx.beginPath();
      ctx.arc(crown.x - cr * 0.22, crown.y - cr * 0.22, cr * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }

    // 校旗ポール（自校アクセントカラー反映）
    const poleB = project3D(78, 0, 596, cam);
    const poleT = project3D(78, 178, 596, cam);
    if (poleB && poleT) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = clamp(poleB.s * 3.8, 1.5, 4);
      ctx.beginPath();
      ctx.moveTo(poleB.x, poleB.y);
      ctx.lineTo(poleT.x, poleT.y);
      ctx.stroke();

      const wave = Math.sin(t * 4.4) * 5;
      const fw = clamp(poleT.s * 54, 18, 62);
      const fh = fw * 0.58;
      ctx.save();
      ctx.fillStyle = accentCol || '#1d4ed8';
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(poleT.x, poleT.y + 2);
      ctx.quadraticCurveTo(poleT.x + fw * 0.5, poleT.y + 2 + wave, poleT.x + fw, poleT.y + 4 - wave * 0.4);
      ctx.lineTo(poleT.x + fw, poleT.y + fh + 4 - wave * 0.4);
      ctx.quadraticCurveTo(poleT.x + fw * 0.5, poleT.y + fh + 2 + wave, poleT.x, poleT.y + fh + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 白アクセントライン
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(poleT.x + 2, poleT.y + fh * 0.44, fw * 0.85, Math.max(2, fh * 0.14));
      ctx.restore();
    }

    // 防球ネット & コンクリート擁壁
    if (poly3D([[-760, 0, 586], [760, 0, 586], [760, 18, 586], [-760, 18, 586]], cam)) {
      ctx.fillStyle = rainy ? '#4c5966' : '#a8a295';
      ctx.fill();
    }
    ctx.save();
    ctx.strokeStyle = rainy ? 'rgba(203,213,225,0.22)' : 'rgba(51,65,85,0.22)';
    ctx.lineWidth = 0.9;
    for (let ny = 36; ny <= 120; ny += 28) {
      const a = project3D(-720, ny, 586, cam);
      const b = project3D(720, ny, 586, cam);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = rainy ? '#475569' : '#64748b';
    ctx.lineWidth = 2.0;
    for (let nx = -600; nx <= 600; nx += 150) {
      const a = project3D(nx, 0, 586, cam);
      const b = project3D(nx, 128, 586, cam);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (rainy) {
      ctx.fillStyle = 'rgba(30, 44, 64, 0.28)';
      ctx.fillRect(0, 0, W, H * 0.72);
    }
  }

  /**
   * 薄茶色（マサ土／雨湿り薄茶）の高校グラウンドと白石灰ライン・水たまりを描画
   */
  function drawDirtPitch(cam, t, opts = {}) {
    const wet = !!opts.wet;
    const zFar = opts.zFar || 580;
    const zNear = 68;

    // ベース土面（奥から手前のグラデーション）
    const pFar = project3D(0, 0, zFar, cam);
    const pNear = project3D(0, 0, zNear, cam);
    if (poly3D([[-820, 0, zNear], [820, 0, zNear], [820, 0, zFar], [-820, 0, zFar]], cam)) {
      if (pFar && pNear) {
        const dg = ctx.createLinearGradient(0, pFar.y, 0, pNear.y);
        if (wet) {
          dg.addColorStop(0, '#78624a');
          dg.addColorStop(0.5, '#8c7255');
          dg.addColorStop(1, '#6f5942');
        } else {
          dg.addColorStop(0, '#c8a679');
          dg.addColorStop(0.45, '#d8ba8f');
          dg.addColorStop(1, '#bf9c6d');
        }
        ctx.fillStyle = dg;
      } else {
        ctx.fillStyle = wet ? '#7e664d' : '#cfaF82';
      }
      ctx.fill();
    }

    // マサ土の自然な色ムラ
    for (let i = 0; i < dirtPatches.length; i++) {
      const dp = dirtPatches[i];
      if (dp.z > zFar - 20) continue;
      if (poly3D([
        [dp.x - dp.w * 0.5, 0, dp.z - dp.d * 0.5],
        [dp.x + dp.w * 0.5, 0, dp.z - dp.d * 0.5],
        [dp.x + dp.w * 0.5, 0, dp.z + dp.d * 0.5],
        [dp.x - dp.w * 0.5, 0, dp.z + dp.d * 0.5]
      ], cam)) {
        ctx.fillStyle = wet
          ? (dp.tone > 0 ? 'rgba(176,149,116,0.14)' : 'rgba(66,49,34,0.20)')
          : (dp.tone > 0 ? 'rgba(247,232,205,0.22)' : 'rgba(145,108,66,0.16)');
        ctx.fill();
      }
    }

    // 白石灰ライン
    ctx.save();
    ctx.strokeStyle = wet ? 'rgba(235,230,220,0.42)' : 'rgba(255,252,245,0.78)';
    ctx.lineWidth = 2.4;
    const drawLine3D = (x1, z1, x2, z2) => {
      const a = project3D(x1, 0, z1, cam);
      const b = project3D(x2, 0, z2, cam);
      if (!a || !b) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    drawLine3D(-340, 120, -340, 540);
    drawLine3D( 340, 120,  340, 540);
    drawLine3D(-340, 540,  340, 540);
    drawLine3D(-340, 290,  340, 290);
    drawLine3D(-190, 415,  190, 415);
    drawLine3D(-190, 415, -190, 540);
    drawLine3D( 190, 415,  190, 540);

    // センターサークル
    const cPts = [];
    for (let i = 0; i <= 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      cPts.push([Math.cos(ang) * 92, 0, 290 + Math.sin(ang) * 72]);
    }
    if (poly3D(cPts, cam)) ctx.stroke();
    ctx.restore();

    // 第2幕（雨）：水たまり＋波紋
    if (wet) {
      for (let pi = 0; pi < dirtPuddles.length; pi++) {
        const pd = dirtPuddles[pi];
        const pPts = [];
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          pPts.push([pd.x + Math.cos(a) * pd.rx, 0, pd.z + Math.sin(a) * pd.rz]);
        }
        if (poly3D(pPts, cam)) {
          ctx.fillStyle = 'rgba(72, 92, 114, 0.50)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        for (let r = 0; r < 2; r++) {
          const rp = (t * 1.15 + pi * 0.37 + r * 0.5) % 1;
          const rrX = pd.rx * (0.14 + rp * 0.62);
          const rrZ = pd.rz * (0.14 + rp * 0.62);
          const cxOff = (r === 0 ? -0.22 : 0.24) * pd.rx;
          const rPts = [];
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            rPts.push([pd.x + cxOff + Math.cos(a) * rrX, 0, pd.z + Math.sin(a) * rrZ]);
          }
          if (poly3D(rPts, cam)) {
            ctx.strokeStyle = rgba('#e0f2fe', (1 - rp) * 0.55);
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      }
    }
  }

  /**
   * 3D芝ピッチ（スクロール縞模様・ピッチライン）を描画
   */
  function draw3DPitch(cam, opts = {}) {
    const {
      colA = '#134e3e',
      colB = '#185e4b',
      zFar = 580,
      zScroll = 0
    } = opts;
    const zNear = 68;

    // 外周ベース芝
    if (poly3D([[-840, 0, zNear], [840, 0, zNear], [840, 0, zFar], [-840, 0, zFar]], cam)) {
      ctx.fillStyle = colA;
      ctx.fill();
    }

    // 芝の縞模様（zScroll に応じて滑らかに手前へ流れる）
    const stripeD = 60;
    const period = stripeD * 2;
    const off = ((zScroll % period) + period) % period;
    let zStart = zNear - period - off;
    let idx = 0;
    while (zStart < zFar) {
      const a = Math.max(zNear, zStart);
      const b = Math.min(zFar, zStart + stripeD);
      if (b > a && poly3D([[-840, 0, a], [840, 0, a], [840, 0, b], [-840, 0, b]], cam)) {
        ctx.fillStyle = (idx % 2 === 0) ? colA : colB;
        ctx.fill();
      }
      zStart += stripeD;
      idx++;
    }

    // ピッチライン
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 2.4;
    const line3D = (x1, z1, x2, z2) => {
      const a = project3D(x1, 0, z1, cam);
      const b = project3D(x2, 0, z2, cam);
      if (!a || !b) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    line3D(-360, 100, -360, 520);
    line3D( 360, 100,  360, 520);
    line3D(-360, 520,  360, 520);
    line3D(-210, 310,  210, 310);
    line3D(-210, 310, -210, 520);
    line3D( 210, 310,  210, 520);
    line3D(-360, 210,  360, 210);

    const pSpot = project3D(0, 0, 340, cam);
    if (pSpot) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.beginPath();
      ctx.ellipse(pSpot.x, pSpot.y, clamp(pSpot.s * 5, 2, 7), clamp(pSpot.s * 2, 1, 3), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // ナイター照明の床面ハイライト
    const gLight = project3D(0, 0, 260, cam);
    if (gLight) {
      const rg = ctx.createRadialGradient(gLight.x, gLight.y, 12, gLight.x, gLight.y, 420);
      rg.addColorStop(0, 'rgba(255,255,255,0.08)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /**
   * 3Dスタジアム（湾曲スタンド・LED帯・観客光点・照明塔・国際ドーム）を描画
   */
  function draw3DStadiumBowl(cam, t, opts = {}) {
    const {
      colStand = '#0f1c32',
      colRoof = '#cbd5e1',
      ledCols = ['#0284c7', '#1d4ed8', '#38bdf8'],
      crowdPalette = ['#bae6fd', '#38bdf8'],
      hasRedMark = false,
      beamCol = 'rgba(186,230,253,0.20)',
      dome = false
    } = opts;

    const bowlZ = (wx) => 612 - Math.min(130, (wx * wx) / 3600);
    const segs = 12;
    const xMin = -680;
    const xMax = 680;

    // 湾曲スタンド壁面
    for (let i = 0; i < segs; i++) {
      const x0 = lerp(xMin, xMax, i / segs);
      const x1 = lerp(xMin, xMax, (i + 1) / segs);
      const z0 = bowlZ(x0);
      const z1 = bowlZ(x1);
      if (poly3D([[x0, 0, z0], [x1, 0, z1], [x1, 158, z1 + 42], [x0, 158, z0 + 42]], cam)) {
        ctx.fillStyle = i % 2 === 0 ? colStand : shadeHex(colStand, 1.14);
        ctx.fill();
      }
      // 屋根のひさし
      if (poly3D([[x0, 154, z0 + 36], [x1, 154, z1 + 36], [x1, 184, z1 - 12], [x0, 184, z0 - 12]], cam)) {
        ctx.fillStyle = colRoof;
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.35)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }

    // 客席段ライン
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.2;
    [48, 86, 122].forEach((hy) => {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const wx = lerp(xMin, xMax, i / segs);
        const pr = project3D(wx, hy, bowlZ(wx) + hy * 0.24, cam);
        if (!pr) { started = false; continue; }
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      ctx.stroke();
    });
    ctx.restore();

    // 観客の光点（金・虹は不使用）
    for (let i = 0; i < crowdLights.length; i++) {
      const l = crowdLights[i];
      const wx = l.u * 610;
      const wy = 32 + l.row * 24;
      const wz = bowlZ(wx) + 6 + l.row * 6;
      const pr = project3D(wx, wy, wz, cam);
      if (!pr) continue;
      const twinkle = 0.45 + 0.55 * Math.sin(t * 4.5 + l.ph);
      const col = (hasRedMark && l.kind > 0.88)
        ? '#e11d48'
        : crowdPalette[i % crowdPalette.length];
      ctx.fillStyle = rgba(col, twinkle * 0.88);
      const r = clamp(pr.s * 3.0, 1.0, 3.6);
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // LEDリボン広告帯
    const adSegs = 16;
    const shift = Math.floor(t * 2.5);
    for (let i = 0; i < adSegs; i++) {
      const x0 = lerp(xMin, xMax, i / adSegs);
      const x1 = lerp(xMin, xMax, (i + 1) / adSegs);
      const z0 = bowlZ(x0) - 5;
      const z1 = bowlZ(x1) - 5;
      if (poly3D([[x0, 2, z0], [x1, 2, z1], [x1, 22, z1], [x0, 22, z0]], cam)) {
        ctx.fillStyle = ledCols[(i + shift) % ledCols.length];
        ctx.fill();
      }
    }

    // 国際大会用ドームアーチ
    if (dome) {
      ctx.save();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 20; i++) {
        const f = i / 20;
        const wx = lerp(-620, 620, f);
        const wy = 172 + Math.sin(f * Math.PI) * 138;
        const pr = project3D(wx, wy, bowlZ(wx) + 18, cam);
        if (!pr) { started = false; continue; }
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.lineWidth = 2;
      for (let i = 2; i < 20; i += 3) {
        const f = i / 20;
        const wx = lerp(-620, 620, f);
        const wy = 172 + Math.sin(f * Math.PI) * 138;
        const a = project3D(wx, wy, bowlZ(wx) + 18, cam);
        const b = project3D(wx, 178, bowlZ(wx) - 10, cam);
        if (a && b) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // ナイター照明塔と光条
    [-390, 390].forEach((tx, ti) => {
      const tz = bowlZ(tx) + 8;
      const base = project3D(tx, 154, tz, cam);
      const top = project3D(tx, 266, tz, cam);
      if (!base || !top) return;

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = clamp(top.s * 5.2, 2.2, 5.5);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();

      const bw = clamp(top.s * 58, 22, 56);
      const bh = clamp(top.s * 24, 10, 24);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(top.x - bw * 0.5, top.y - bh * 0.5, bw, bh);
      ctx.fillStyle = '#f8fafc';
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 4; col++) {
          const lx = top.x - bw * 0.38 + col * (bw * 0.25);
          const ly = top.y - bh * 0.24 + row * (bh * 0.48);
          ctx.beginPath();
          ctx.arc(lx, ly, Math.max(1.5, bh * 0.14), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 照明ビーム
      const sway = Math.sin(t * 0.8 + ti * 2.1) * 42;
      const aimX = (ti === 0 ? 180 : 664) + sway;
      const bg = ctx.createLinearGradient(top.x, top.y, aimX, H);
      bg.addColorStop(0, beamCol);
      bg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(top.x - bw * 0.25, top.y);
      ctx.lineTo(top.x + bw * 0.25, top.y);
      ctx.lineTo(aimX + 120, H);
      ctx.lineTo(aimX - 120, H);
      ctx.closePath();
      ctx.fill();
    });
  }

  /**
   * 3Dワールド座標からキャラの接地位置・スケールを算出（背景・ボール・ゴールと視差を完全一致）
   */
  function placeChar3D(cam, wx, wz, scaleWorld = 12.0) {
    const p = project3D(wx, 0, wz, cam);
    if (!p) return null;
    return { x: p.x, y: p.y, S: p.s * scaleWorld, s: p.s, z: p.z };
  }

  /**
   * ゴール背面（ネット・奥枠・影）を描画：ボールがゴールイン後にこの手前／フロント枠の奥に入る
   */
  function drawGoal3DBack(cam, zPos, netShake = 0, dims = null) {
    const gx = dims ? dims.gx : 118;
    const gh = dims ? dims.gh : 86;
    const gd = dims ? dims.gd : 44;
    ctx.save();
    // 地面の影
    if (poly3D([[-gx, 0, zPos], [gx, 0, zPos], [gx, 0, zPos + gd], [-gx, 0, zPos + gd]], cam)) {
      ctx.fillStyle = 'rgba(8,18,32,0.28)';
      ctx.fill();
    }
    // 側面ネット（左右）
    ctx.strokeStyle = 'rgba(248,250,252,0.34)';
    ctx.lineWidth = 1.0;
    [[-gx, -1], [gx, 1]].forEach(([sx]) => {
      if (poly3D([[sx, 0, zPos], [sx, 0, zPos + gd], [sx, gh, zPos + gd], [sx, gh, zPos]], cam)) {
        ctx.fillStyle = 'rgba(240,249,255,0.08)';
        ctx.fill(); ctx.stroke();
      }
    });
    // 天面ネット
    if (poly3D([[-gx, gh, zPos], [gx, gh, zPos], [gx, gh, zPos + gd], [-gx, gh, zPos + gd]], cam)) {
      ctx.fillStyle = 'rgba(240,249,255,0.08)';
      ctx.fill(); ctx.stroke();
    }
    // 背面ネット
    ctx.strokeStyle = 'rgba(248,250,252,0.48)';
    ctx.lineWidth = 1.1;
    const backPts = [
      [-gx, 0, zPos + gd + netShake * 0.25],
      [ gx, 0, zPos + gd + netShake * 0.25],
      [ gx, gh, zPos + gd],
      [-gx, gh, zPos + gd]
    ];
    if (poly3D(backPts, cam)) {
      ctx.fillStyle = 'rgba(240,249,255,0.14)';
      ctx.fill();
      ctx.stroke();
    }
    for (let i = -5; i <= 5; i++) {
      const fx = (gx * i) / 6;
      const shake = netShake * (1 - Math.abs(i) / 6);
      const a = project3D(fx, 0, zPos + gd + shake * 0.6, cam);
      const b = project3D(fx, gh, zPos + gd + shake * 0.4, cam);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    for (let j = 1; j <= 4; j++) {
      const fy = (gh * j) / 5;
      const a = project3D(-gx, fy, zPos + gd, cam);
      const b = project3D( gx, fy, zPos + gd, cam);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    ctx.restore();
  }

  /**
   * ゴール前面（ポスト・クロスバー）を描画
   */
  function drawGoal3DFront(cam, zPos, dims = null) {
    const gx = dims ? dims.gx : 118;
    const gh = dims ? dims.gh : 86;
    ctx.save();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const bl = project3D(-gx, 0, zPos, cam);
    const tl = project3D(-gx, gh, zPos, cam);
    const tr = project3D(gx, gh, zPos, cam);
    const br = project3D(gx, 0, zPos, cam);
    if (bl && tl && tr && br) {
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y);
      ctx.lineTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.0;
      ctx.stroke();
    }
    ctx.restore();
  }

  /* =========================================================
     キャラクター描画（全身・リアルアスリート頭身・髪透け完全防止）
  ========================================================= */
  const CHAR_PROFILES = {
    hero:      { hairMain: '#182235', hairHi: '#3d5a8a', hairType: 'spiky',  skin: '#f7c9a6', skinShade: '#d99875', eyeCol: '#1e4fa8', eyeHi: '#60a5fa', browW: 1.0 },
    friendA:   { hairMain: '#5a3622', hairHi: '#a46b44', hairType: 'wavy',   skin: '#f4c09a', skinShade: '#d28f68', eyeCol: '#5c3c24', eyeHi: '#c28858', browW: 1.15 },
    friendB:   { hairMain: '#1f2b38', hairHi: '#4e6f8c', hairType: 'parted', skin: '#f8d0b2', skinShade: '#d89d7d', eyeCol: '#1e3a5f', eyeHi: '#689cd2', browW: 0.9 },
    friendC:   { hairMain: '#2b2421', hairHi: '#5e5047', hairType: 'buzz',   skin: '#e9ad86', skinShade: '#be7c57', eyeCol: '#29221d', eyeHi: '#78665a', browW: 1.25 },
    friendD:   { hairMain: '#231f33', hairHi: '#5e5587', hairType: 'swept',  skin: '#f6cbb0', skinShade: '#d19272', eyeCol: '#312e81', eyeHi: '#818cf8', browW: 0.95 },
    rival:     { hairMain: '#1f2937', hairHi: '#475569', hairType: 'parted', skin: '#dca180', skinShade: '#ad6d4d', eyeCol: '#1f2937', eyeHi: '#64748b', browW: 1.2 },
    euroRival: { hairMain: '#b58d52', hairHi: '#e3cc98', hairType: 'swept',  skin: '#f2cbb5', skinShade: '#c99377', eyeCol: '#2b6cb0', eyeHi: '#90cdf4', browW: 1.25 }
  };

  function drawCharacter(opts) {
    const { x, y, S = 34, alpha = 1, shadow = true, jumpLift = 0, pose = 'stand' } = opts;

    if (shadow) {
      const shScale = clamp(1 - jumpLift / 90, 0.55, 1.0);
      const baseRx = pose === 'kneel' ? 1.55 : 1.38;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.fillStyle = `rgba(9, 18, 28, ${(0.34 * shScale).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 1, baseRx * S * shScale, 0.30 * S * shScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const drawY = y - jumpLift;

    // 半透明キャラはオフスクリーンへ不透明描画→1回だけalpha転送（髪透けゼロ）
    if (alpha < 0.995 && charBuffer && charBufCtx) {
      const bw = Math.max(80, Math.ceil(S * 8.2));
      const bh = Math.max(120, Math.ceil(S * 11.2));
      if (charBuffer.width < bw) charBuffer.width = bw;
      if (charBuffer.height < bh) charBuffer.height = bh;
      charBufCtx.save();
      charBufCtx.setTransform(1, 0, 0, 1, 0, 0);
      charBufCtx.clearRect(0, 0, bw, bh);
      drawCharacterInternal(charBufCtx, { ...opts, x: bw * 0.5, y: bh * 0.88, alpha: 1 });
      charBufCtx.restore();

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(charBuffer, 0, 0, bw, bh, x - bw * 0.5, drawY - bh * 0.88, bw, bh);
      ctx.restore();
      return;
    }

    drawCharacterInternal(ctx, { ...opts, x, y: drawY, alpha: 1 });
  }

  function drawLimbLeg(c, hipX, hipY, thighAng, shinAng, S, skin, skinShade, shortsCol, mainCol, subCol, bootCol, lineW, footDir = 1, kneelMode = false) {
    const thighLen = kneelMode ? 1.50 * S : 1.68 * S;
    const shinLen = 1.66 * S;

    c.save();
    c.translate(hipX, hipY);
    c.rotate(thighAng);

    if (kneelMode) {
      // 後ろへ折りたたんだすね・靴を膝裏に小さく覗かせる（自然な膝つき）
      c.fillStyle = mainCol;
      c.strokeStyle = '#0f172a';
      c.lineWidth = lineW;
      c.beginPath();
      c.roundRect(-0.22 * S, thighLen - 0.14 * S, 0.44 * S, 0.34 * S, 0.16 * S);
      c.fill(); c.stroke();

      c.fillStyle = bootCol;
      c.beginPath();
      c.roundRect(-0.26 * S, thighLen + 0.02 * S, 0.52 * S, 0.24 * S, 0.10 * S);
      c.fill(); c.stroke();
    }

    c.fillStyle = shortsCol;
    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    c.roundRect(-0.34 * S, -0.06 * S, 0.68 * S, 0.96 * S, 0.20 * S);
    c.fill(); c.stroke();

    c.fillStyle = skin;
    c.beginPath();
    c.roundRect(-0.24 * S, 0.78 * S, 0.48 * S, thighLen - 0.70 * S, 0.19 * S);
    c.fill(); c.stroke();
    c.fillStyle = skinShade;
    c.beginPath();
    c.ellipse(0.03 * S, Math.min(thighLen - 0.06 * S, 1.18 * S), 0.17 * S, 0.13 * S, 0, 0, Math.PI * 2);
    c.fill();

    if (kneelMode) {
      // 接地する膝丸み
      c.fillStyle = skin;
      c.strokeStyle = '#0f172a';
      c.lineWidth = lineW;
      c.beginPath();
      c.ellipse(0, thighLen, 0.25 * S, 0.20 * S, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();
      c.restore();
      return;
    }

    c.translate(0, thighLen);
    c.rotate(shinAng);

    c.fillStyle = mainCol;
    c.beginPath();
    c.roundRect(-0.21 * S, -0.08 * S, 0.42 * S, shinLen + 0.04 * S, 0.16 * S);
    c.fill(); c.stroke();

    c.fillStyle = subCol;
    c.fillRect(-0.19 * S, 0.10 * S, 0.38 * S, 0.13 * S);
    c.fillRect(-0.19 * S, 0.30 * S, 0.38 * S, 0.07 * S);

    c.fillStyle = 'rgba(0,0,0,0.20)';
    c.fillRect(0.06 * S, 0.0, 0.13 * S, shinLen - 0.08 * S);

    c.translate(0, shinLen - 0.04 * S);
    c.fillStyle = bootCol;
    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    if (footDir >= 0) {
      c.moveTo(-0.24 * S, -0.10 * S);
      c.lineTo(0.22 * S, -0.09 * S);
      c.quadraticCurveTo(0.60 * S, 0.04 * S, 0.56 * S, 0.26 * S);
      c.lineTo(-0.24 * S, 0.26 * S);
    } else {
      c.moveTo(0.24 * S, -0.10 * S);
      c.lineTo(-0.22 * S, -0.09 * S);
      c.quadraticCurveTo(-0.60 * S, 0.04 * S, -0.56 * S, 0.26 * S);
      c.lineTo(0.24 * S, 0.26 * S);
    }
    c.closePath();
    c.fill(); c.stroke();

    c.strokeStyle = subCol;
    c.lineWidth = Math.max(1.0, S * 0.044);
    c.beginPath();
    c.moveTo(0, 0.06 * S);
    c.lineTo(footDir * 0.36 * S, 0.16 * S);
    c.stroke();

    c.fillStyle = '#e2e8f0';
    [-0.15, 0.09, 0.32].forEach((sx) => {
      c.fillRect(sx * footDir * S - 0.04 * S, 0.24 * S, 0.07 * S, 0.07 * S);
    });
    c.restore();
  }

  function drawLimbArm(c, shX, shY, upperAng, lowerAng, S, skin, mainCol, subCol, lineW, rimCol, armScale = 1.0) {
    const upperLen = 1.08 * S * armScale;
    const lowerLen = 0.98 * S * armScale;

    c.save();
    c.translate(shX, shY);
    c.rotate(upperAng);

    c.fillStyle = mainCol;
    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    c.roundRect(-0.24 * S, -0.12 * S, 0.48 * S, 0.72 * S, 0.18 * S);
    c.fill(); c.stroke();
    c.fillStyle = subCol;
    c.fillRect(-0.22 * S, 0.45 * S, 0.44 * S, 0.11 * S);
    c.strokeStyle = rimCol;
    c.lineWidth = Math.max(1.0, S * 0.036);
    c.beginPath(); c.moveTo(-0.19 * S, -0.05 * S); c.lineTo(-0.19 * S, 0.42 * S); c.stroke();

    c.fillStyle = skin;
    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    c.roundRect(-0.16 * S, 0.52 * S, 0.32 * S, upperLen - 0.46 * S, 0.14 * S);
    c.fill(); c.stroke();

    c.translate(0, upperLen);
    c.rotate(lowerAng);
    c.fillStyle = skin;
    c.beginPath();
    c.roundRect(-0.14 * S, -0.06 * S, 0.28 * S, lowerLen, 0.13 * S);
    c.fill(); c.stroke();
    c.beginPath();
    c.arc(0, lowerLen - 0.02 * S, 0.18 * S, 0, Math.PI * 2);
    c.fill(); c.stroke();
    c.restore();
  }

  function drawCharacterInternal(c, opts) {
    const {
      x, y, S = 34,
      profile = 'hero',
      emotion = 'smile',
      pose = 'stand',
      turn = 0,
      tilt = 0,
      age = 0,
      jersey = { main: '#1d4ed8', sub: '#ffffff', pattern: 'solid', number: '', shorts: null },
      t = 0,
      rimCol = 'rgba(224,242,254,0.78)',
      sweat = 0,
      armsUp = false,
      blinkSeed = 0
    } = opts;

    const pf = CHAR_PROFILES[profile] || CHAR_PROFILES.hero;
    const tx = clamp(turn, -0.85, 0.85);
    const faceDir = tx >= 0 ? 1 : -1;
    const wind = Math.sin(t * 3.4 + blinkSeed) * 0.055;
    const blinkCycle = ((t + blinkSeed * 1.7) % 3.8);
    const isBlinking = emotion !== 'cry' && emotion !== 'joy_cry' && emotion !== 'shout' && blinkCycle > 3.64;
    const lineW = Math.max(1.2, S * 0.042);

    const shortsCol = jersey.shorts || (jersey.pattern === 'jp' ? '#0b3570' : shadeHex(jersey.main, 0.56));
    const bootCol = jersey.pattern === 'jp' ? '#1e293b' : (profile === 'euroRival' ? '#e11d48' : '#182235');

    const activePose = pose === 'lift' ? 'lift' : (armsUp ? 'cheer' : pose);
    const hipY = 2.95 * S; // 頭中心基準での腰のY座標
    let headOffsetY = -6.52 * S; // 足底・スタッドを影の中心(x,y)にピタリ合わせる基準
    let torsoLean = 0;
    let armScale = 1.0;
    let shY = 1.24 * S;
    let kneelMode = false;
    let leftLeg  = { ta: 0.05,  sa: 0.0,  dir: -1 };
    let rightLeg = { ta: -0.05, sa: 0.0,  dir: 1 };
    let leftArm  = { ua: 0.16,  la: -0.08 };
    let rightArm = { ua: -0.16, la: 0.08 };

    const swing = Math.sin(t * 7.5 + blinkSeed);
    if (activePose === 'kneel') {
      // 腰(hipY)から膝下(1.50*S + 0.18*S = 1.68*S)がちょうど地面 y に着く高さ
      headOffsetY = -(hipY + 1.68 * S);
      torsoLean = 0.06 * faceDir;
      kneelMode = true;
      leftLeg  = { ta: 0.14,  sa: 0, dir: -1 };
      rightLeg = { ta: -0.14, sa: 0, dir: 1 };
      leftArm  = { ua: 0.18,  la: -0.34 };
      rightArm = { ua: -0.18, la: 0.34 };
    } else if (activePose === 'kick') {
      // 軸足（左）を地面にピタリ接地し、右足で前方へ振り抜く
      headOffsetY = -6.44 * S;
      torsoLean = -0.10 * faceDir;
      leftLeg  = { ta: 0.08,  sa: 0.04, dir: faceDir };
      rightLeg = { ta: -0.68 * faceDir, sa: 0.22 + Math.sin(t * 10) * 0.06, dir: faceDir };
      leftArm  = { ua: 0.86,  la: -0.45 };
      rightArm = { ua: -0.66, la: -0.26 };
    } else if (activePose === 'run') {
      // 脚の振れに合わせて腰がわずかに沈み、上半身だけ前傾（影から足がズレない）
      headOffsetY = -6.34 * S;
      torsoLean = 0.10 * faceDir;
      leftLeg  = { ta: 0.32 + swing * 0.28,  sa: 0.18, dir: faceDir };
      rightLeg = { ta: -0.32 - swing * 0.28, sa: 0.16, dir: faceDir };
      leftArm  = { ua: -0.52 - swing * 0.32, la: -0.62 };
      rightArm = { ua: 0.52 + swing * 0.32,  la: -0.58 };
    } else if (activePose === 'block') {
      // 腰を軽く落としたリアルな守備の構え
      headOffsetY = -6.22 * S;
      torsoLean = 0.05 * faceDir;
      leftLeg  = { ta: 0.34,  sa: -0.26, dir: -1 };
      rightLeg = { ta: -0.34, sa: 0.26,  dir: 1 };
      leftArm  = { ua: 0.62,  la: -0.50 };
      rightArm = { ua: -0.52, la: 0.42 };
    } else if (activePose === 'cheer') {
      const wave = Math.sin(t * 7 + blinkSeed) * 0.07;
      headOffsetY = -6.52 * S;
      armScale = 1.24;
      shY = 1.02 * S;
      leftArm  = { ua: 2.68 + wave,  la: 0.10 };
      rightArm = { ua: -2.68 - wave, la: -0.10 };
      leftLeg  = { ta: 0.14,  sa: -0.06, dir: -1 };
      rightLeg = { ta: -0.14, sa: 0.06,  dir: 1 };
    } else if (activePose === 'lift') {
      // WCトロフィー台座の左右側面をちょうど両手で支え掲げる専用ポーズ
      headOffsetY = -6.52 * S;
      armScale = 1.28;
      shY = 0.98 * S;
      leftArm  = { ua: 3.02,  la: 0.40 };
      rightArm = { ua: -3.02, la: -0.40 };
      leftLeg  = { ta: 0.12,  sa: -0.05, dir: -1 };
      rightLeg = { ta: -0.12, sa: 0.05,  dir: 1 };
    }

    const shW = (1.02 + age * 0.10) * S;

    // 脚と腰の描画位置を足元基準に固定（torsoLean の影響を受けず常に接地影の上）
    c.save();
    c.translate(x, y + headOffsetY);

    drawLimbLeg(c, -0.38 * S, hipY, leftLeg.ta, leftLeg.sa, S, pf.skin, pf.skinShade, shortsCol, jersey.main, jersey.sub, bootCol, lineW, leftLeg.dir, kneelMode);
    drawLimbLeg(c,  0.38 * S, hipY, rightLeg.ta, rightLeg.sa, S, pf.skin, pf.skinShade, shortsCol, jersey.main, jersey.sub, bootCol, lineW, rightLeg.dir, kneelMode);

    c.fillStyle = shortsCol;
    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    c.roundRect(-0.78 * S, hipY - 0.26 * S, 1.56 * S, 0.82 * S, 0.24 * S);
    c.fill(); c.stroke();

    // 上半身・腕・頭のみ腰(hipY)を支点に回転（接地ズレを根絶）
    c.save();
    c.translate(0, hipY);
    c.rotate(torsoLean);
    c.translate(0, -hipY);

    drawLimbArm(c, -shW * 0.90, shY, leftArm.ua, leftArm.la, S, pf.skin, jersey.main, jersey.sub, lineW, rimCol, armScale);
    drawLimbArm(c,  shW * 0.90, shY, rightArm.ua, rightArm.la, S, pf.skin, jersey.main, jersey.sub, lineW, rimCol, armScale);

    // ユニフォーム胴体
    c.save();
    c.beginPath();
    c.moveTo(-0.30 * S, 0.98 * S);
    c.quadraticCurveTo(-shW * 0.68, 1.05 * S, -shW, 1.38 * S);
    c.lineTo(-0.72 * S, hipY + 0.04 * S);
    c.lineTo( 0.72 * S, hipY + 0.04 * S);
    c.lineTo( shW, 1.38 * S);
    c.quadraticCurveTo( shW * 0.68, 1.05 * S,  0.30 * S, 0.98 * S);
    c.closePath();
    c.fillStyle = jersey.main;
    c.fill();

    c.save();
    c.clip();
    if (jersey.pattern === 'stripe') {
      c.fillStyle = jersey.sub;
      for (let i = -3; i <= 3; i += 2) {
        c.fillRect((i * 0.28 - 0.10) * S, 0.95 * S, 0.18 * S, 2.1 * S);
      }
    } else if (jersey.pattern === 'band') {
      c.fillStyle = jersey.sub;
      c.fillRect(-shW, 1.56 * S, shW * 2, 0.34 * S);
    } else if (jersey.pattern === 'jp') {
      c.fillStyle = '#ffffff';
      c.fillRect(-shW, 1.10 * S, shW * 2, 0.12 * S);
      c.fillStyle = '#e11d48';
      c.beginPath(); c.arc(0.42 * S, 1.66 * S, 0.15 * S, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(0.8, S * 0.032); c.stroke();
    } else if (jersey.pattern === 'overseas') {
      c.fillStyle = jersey.sub;
      c.beginPath();
      c.moveTo(-0.80 * S, 0.95 * S);
      c.lineTo(-0.32 * S, 0.95 * S);
      c.lineTo( 0.98 * S, 2.80 * S);
      c.lineTo( 0.50 * S, 2.80 * S);
      c.closePath();
      c.fill();
    }
    if (jersey.number) {
      c.fillStyle = jersey.pattern === 'band' ? '#0f172a' : '#ffffff';
      c.globalAlpha = 0.88;
      c.font = `900 ${Math.max(8, Math.round(S * 0.44))}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(jersey.number, tx * 0.15 * S, 2.12 * S);
      c.globalAlpha = 1;
    }
    const bodyGrad = c.createLinearGradient(-shW, 1.0 * S, shW, 2.5 * S);
    bodyGrad.addColorStop(0, 'rgba(255,255,255,0.18)');
    bodyGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
    bodyGrad.addColorStop(1, 'rgba(9,16,32,0.40)');
    c.fillStyle = bodyGrad;
    c.fillRect(-shW, 0.95 * S, shW * 2, 2.2 * S);
    c.strokeStyle = rimCol;
    c.lineWidth = Math.max(1.2, S * 0.05);
    c.beginPath();
    c.moveTo(-shW * 0.96, 1.44 * S);
    c.quadraticCurveTo(-shW * 0.62, 1.06 * S, -0.34 * S, 0.98 * S);
    c.stroke();
    c.restore();

    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.stroke();

    // Vネック襟
    c.fillStyle = jersey.sub;
    c.beginPath();
    c.moveTo(-0.38 * S, 1.00 * S);
    c.lineTo(0, 1.48 * S);
    c.lineTo(0.38 * S, 1.00 * S);
    c.lineTo(0.24 * S, 0.96 * S);
    c.lineTo(0, 1.29 * S);
    c.lineTo(-0.24 * S, 0.96 * S);
    c.closePath();
    c.fill(); c.stroke();
    c.restore();

    // 頭部
    c.save();
    c.rotate(tilt);

    c.fillStyle = pf.skin;
    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    c.moveTo(-0.28 * S, 0.60 * S);
    c.lineTo(-0.28 * S, 1.08 * S);
    c.lineTo(0, 1.28 * S);
    c.lineTo(0.28 * S, 1.08 * S);
    c.lineTo(0.28 * S, 0.60 * S);
    c.closePath();
    c.fill(); c.stroke();

    c.fillStyle = pf.skinShade;
    c.beginPath();
    c.moveTo(-0.26 * S, 0.68 * S);
    c.quadraticCurveTo(0, 1.08 * S, 0.26 * S, 0.68 * S);
    c.closePath();
    c.fill();

    // 後ろ髪
    c.fillStyle = pf.hairMain;
    if (pf.hairType === 'spiky') {
      c.beginPath();
      c.moveTo(-0.88 * S, 0.14 * S);
      c.lineTo(-1.00 * S, -0.34 * S);
      c.lineTo(-0.84 * S, -0.92 * S);
      c.lineTo(0.84 * S, -0.92 * S);
      c.lineTo(1.00 * S, -0.32 * S);
      c.lineTo(0.88 * S, 0.16 * S);
      c.lineTo(0.56 * S, 0.48 * S);
      c.lineTo(-0.56 * S, 0.48 * S);
      c.closePath();
      c.fill();
    } else if (pf.hairType !== 'buzz') {
      c.beginPath();
      c.ellipse(0, -0.22 * S, 0.89 * S, 0.86 * S, 0, 0, Math.PI * 2);
      c.fill();
    }

    // 耳
    const earLScale = clamp(1 - tx * 0.6, 0.22, 1.15);
    const earRScale = clamp(1 + tx * 0.6, 0.22, 1.15);
    [[-0.75 * S, earLScale], [0.75 * S, earRScale]].forEach(([ex, es]) => {
      c.fillStyle = pf.skin;
      c.strokeStyle = '#0f172a';
      c.lineWidth = lineW;
      c.beginPath();
      c.ellipse(ex + tx * 0.05 * S, 0.12 * S, 0.16 * S * es, 0.23 * S, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();
    });

    // 顔ベース（U字輪郭のみで頭頂線を残さない）
    const chinY = (0.87 + age * 0.06) * S;
    const cheekW = (0.76 - age * 0.04) * S;
    const chinX = tx * 0.22 * S;

    c.beginPath();
    c.moveTo(-0.75 * S, -0.24 * S);
    c.quadraticCurveTo(-0.74 * S, 0.36 * S, -cheekW * 0.78 + chinX * 0.3, 0.56 * S);
    c.quadraticCurveTo(-0.30 * S + chinX * 0.7, 0.80 * S, chinX, chinY);
    c.quadraticCurveTo(0.32 * S + chinX * 0.7, 0.80 * S, cheekW * 0.78 + chinX * 0.3, 0.56 * S);
    c.quadraticCurveTo(0.74 * S, 0.36 * S, 0.75 * S, -0.24 * S);
    c.lineTo(0.75 * S, -0.38 * S);
    c.lineTo(-0.75 * S, -0.38 * S);
    c.closePath();

    const faceGrad = c.createLinearGradient(-0.7 * S, -0.3 * S, 0.75 * S, 0.8 * S);
    faceGrad.addColorStop(0, pf.skin);
    faceGrad.addColorStop(0.68, pf.skin);
    faceGrad.addColorStop(1, pf.skinShade);
    c.fillStyle = faceGrad;
    c.fill();

    c.strokeStyle = '#0f172a';
    c.lineWidth = lineW;
    c.beginPath();
    c.moveTo(-0.75 * S, -0.24 * S);
    c.quadraticCurveTo(-0.74 * S, 0.36 * S, -cheekW * 0.78 + chinX * 0.3, 0.56 * S);
    c.quadraticCurveTo(-0.30 * S + chinX * 0.7, 0.80 * S, chinX, chinY);
    c.quadraticCurveTo(0.32 * S + chinX * 0.7, 0.80 * S, cheekW * 0.78 + chinX * 0.3, 0.56 * S);
    c.quadraticCurveTo(0.74 * S, 0.36 * S, 0.75 * S, -0.24 * S);
    c.stroke();

    if (emotion === 'smile' || emotion === 'joy_cry' || emotion === 'cry' || emotion === 'shout') {
      const blushAlpha = emotion === 'joy_cry' ? 0.34 : (emotion === 'cry' ? 0.28 : 0.22);
      c.fillStyle = `rgba(235, 108, 108, ${blushAlpha})`;
      c.beginPath();
      c.ellipse(-0.38 * S + tx * 0.14 * S, 0.29 * S, 0.2 * S, 0.095 * S, 0, 0, Math.PI * 2);
      c.ellipse( 0.38 * S + tx * 0.14 * S, 0.29 * S, 0.2 * S, 0.095 * S, 0, 0, Math.PI * 2);
      c.fill();
    }

    // 鼻
    const noseX = tx * 0.32 * S;
    c.fillStyle = pf.skinShade;
    c.beginPath();
    c.moveTo(noseX + (tx >= 0 ? -0.02 : 0.02) * S, 0.18 * S);
    c.lineTo(noseX + (tx >= 0 ? 0.06 : -0.06) * S, 0.34 * S);
    c.lineTo(noseX - 0.03 * S, 0.37 * S);
    c.closePath();
    c.fill();

    // 目・眉・涙
    const eyeY = 0.01 * S;
    [-1, 1].forEach((side) => {
      const isFar = (side > 0 && tx < -0.1) || (side < 0 && tx > 0.1);
      const shrink = isFar ? clamp(1 - Math.abs(tx) * 0.48, 0.52, 1) : 1;
      const ex = side * 0.31 * S * shrink + tx * 0.22 * S;
      const ew = 0.23 * S * shrink;
      const eh = (emotion === 'determined' || emotion === 'frustrated' ? 0.155 : 0.20) * S;

      c.save();
      c.translate(ex, eyeY);

      if (isBlinking || (emotion === 'joy_cry' && Math.sin(t * 2.2) > -0.25)) {
        c.strokeStyle = '#0f172a';
        c.lineWidth = Math.max(1.8, S * 0.072);
        c.lineCap = 'round';
        c.beginPath();
        if (isBlinking) {
          c.moveTo(-ew, 0.02 * S);
          c.quadraticCurveTo(0, 0.08 * S, ew, 0.02 * S);
        } else {
          c.moveTo(-ew, 0.04 * S);
          c.quadraticCurveTo(0, -0.16 * S, ew, 0.04 * S);
        }
        c.stroke();
      } else {
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.moveTo(-ew, 0.02 * S);
        c.quadraticCurveTo(0, -eh * 1.15, ew, 0.0);
        c.quadraticCurveTo(0, eh * 0.95, -ew, 0.02 * S);
        c.closePath();
        c.fill();

        c.save();
        c.clip();
        const irisR = 0.145 * S;
        const gx = tx * 0.04 * S;
        const gy = emotion === 'cry' ? 0.03 * S : 0;
        const ig = c.createLinearGradient(0, -irisR, 0, irisR);
        ig.addColorStop(0, shadeHex(pf.eyeCol, 0.65));
        ig.addColorStop(0.55, pf.eyeCol);
        ig.addColorStop(1, pf.eyeHi);
        c.fillStyle = ig;
        c.beginPath();
        c.ellipse(gx, gy, irisR * shrink, irisR * 1.05, 0, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = '#0a0f1c';
        c.beginPath();
        c.ellipse(gx, gy, irisR * 0.45 * shrink, irisR * 0.5, 0, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(gx - 0.05 * S, gy - 0.048 * S, (emotion === 'cry' ? 0.062 : 0.046) * S, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(gx + 0.045 * S, gy + 0.055 * S, 0.026 * S, 0, Math.PI * 2);
        c.fill();

        if (emotion === 'cry' || emotion === 'joy_cry') {
          c.fillStyle = 'rgba(224,242,254,0.92)';
          c.beginPath();
          c.ellipse(0, eh * 0.56, ew * 0.9, 0.055 * S, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();

        c.strokeStyle = '#0f172a';
        c.lineWidth = Math.max(2.0, S * 0.075);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-ew * 1.04, 0.02 * S);
        c.quadraticCurveTo(0, -eh * 1.18, ew * 1.08, -0.02 * S);
        c.stroke();
      }

      c.strokeStyle = shadeHex(pf.hairMain, 0.85);
      c.lineWidth = Math.max(1.8, S * 0.058 * pf.browW);
      c.lineCap = 'round';
      const byIn = (emotion === 'cry' ? -0.32
        : emotion === 'frustrated' ? -0.17
        : emotion === 'determined' || emotion === 'shout' ? -0.19
        : emotion === 'joy_cry' ? -0.33
        : -0.24) * S;
      const byOut = (emotion === 'cry' ? -0.19
        : emotion === 'frustrated' ? -0.29
        : emotion === 'determined' || emotion === 'shout' ? -0.28
        : emotion === 'joy_cry' ? -0.25
        : -0.28) * S;
      c.beginPath();
      if (side < 0) {
        c.moveTo(-ew * 1.05, byOut);
        c.quadraticCurveTo(0, Math.min(byIn, byOut) - 0.03 * S, ew * 0.9, byIn);
      } else {
        c.moveTo(-ew * 0.9, byIn);
        c.quadraticCurveTo(0, Math.min(byIn, byOut) - 0.03 * S, ew * 1.05, byOut);
      }
      c.stroke();

      if (emotion === 'cry' || emotion === 'joy_cry') {
        const dropPhase = (t * 0.95 + (side < 0 ? 0 : 0.48) + blinkSeed) % 1;
        const dropY = 0.09 * S + dropPhase * 0.58 * S;
        const tearAlpha = Math.sin(dropPhase * Math.PI);
        c.fillStyle = `rgba(224,242,254,${clamp(0.5 + tearAlpha * 0.48, 0, 1).toFixed(2)})`;
        c.strokeStyle = 'rgba(125,211,252,0.78)';
        c.lineWidth = Math.max(0.8, S * 0.022);
        c.beginPath();
        c.moveTo(0, 0.08 * S);
        c.lineTo(side * 0.04 * S, dropY);
        c.stroke();
        c.beginPath();
        c.ellipse(side * 0.04 * S, dropY, 0.062 * S, 0.096 * S, 0, 0, Math.PI * 2);
        c.fill(); c.stroke();
      }
      c.restore();
    });

    // 口
    const mx = tx * 0.24 * S;
    const my = 0.57 * S;
    c.save();
    c.translate(mx, my);
    c.strokeStyle = '#3b1f1b';
    c.lineWidth = Math.max(1.3, S * 0.045);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    if (emotion === 'smile') {
      c.fillStyle = '#c85a5a';
      c.beginPath();
      c.moveTo(-0.22 * S, -0.02 * S);
      c.quadraticCurveTo(0, -0.04 * S, 0.22 * S, -0.02 * S);
      c.quadraticCurveTo(0, 0.2 * S, -0.22 * S, -0.02 * S);
      c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = '#ffffff';
      c.fillRect(-0.16 * S, -0.02 * S, 0.32 * S, 0.055 * S);
    } else if (emotion === 'shout' || emotion === 'joy_cry') {
      c.fillStyle = '#b93848';
      c.beginPath();
      c.moveTo(-0.25 * S, -0.05 * S);
      c.quadraticCurveTo(0, -0.1 * S, 0.25 * S, -0.05 * S);
      c.quadraticCurveTo(0.18 * S, 0.24 * S, 0, 0.25 * S);
      c.quadraticCurveTo(-0.18 * S, 0.24 * S, -0.25 * S, -0.05 * S);
      c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = '#ffffff';
      c.fillRect(-0.18 * S, -0.05 * S, 0.36 * S, 0.068 * S);
    } else if (emotion === 'frustrated') {
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.roundRect(-0.21 * S, -0.04 * S, 0.42 * S, 0.1 * S, 0.03 * S);
      c.fill(); c.stroke();
      c.beginPath();
      c.moveTo(-0.18 * S, 0.01 * S);
      c.lineTo(0.18 * S, 0.01 * S);
      c.stroke();
    } else if (emotion === 'cry') {
      c.beginPath();
      c.moveTo(-0.17 * S, 0.06 * S);
      c.quadraticCurveTo(0, -0.07 * S, 0.17 * S, 0.06 * S);
      c.stroke();
    } else if (emotion === 'proud') {
      c.beginPath();
      c.moveTo(-0.17 * S, 0.02 * S);
      c.quadraticCurveTo(0.03 * S, 0.08 * S, 0.22 * S, -0.04 * S);
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(-0.16 * S, 0.02 * S);
      c.lineTo(0.16 * S, 0.0);
      c.stroke();
    }
    c.restore();

    if (sweat > 0.1) {
      c.fillStyle = `rgba(224,242,254,${clamp(sweat * 0.92, 0, 1).toFixed(2)})`;
      const sy = -0.18 * S + ((t * 0.5 + blinkSeed) % 1) * 0.4 * S;
      c.beginPath();
      c.ellipse(-0.5 * S, sy, 0.048 * S, 0.08 * S, 0, 0, Math.PI * 2);
      c.fill();
    }

    // 完全不透明な頭蓋キャップ
    c.fillStyle = pf.hairMain;
    c.beginPath();
    c.arc(0, -0.26 * S, 0.84 * S, Math.PI * 0.98, 0.02, false);
    c.closePath();
    c.fill();

    // 前髪
    c.save();
    c.translate(tx * 0.08 * S, 0);
    c.fillStyle = pf.hairMain;
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(1.2, S * 0.036);

    if (pf.hairType === 'spiky') {
      c.beginPath();
      c.moveTo(-0.86 * S, -0.16 * S);
      c.quadraticCurveTo(-0.92 * S, -0.98 * S, -0.24 * S, -1.10 * S);
      c.lineTo(-0.08 * S, -1.26 * S + wind * 0.3 * S);
      c.lineTo(0.12 * S, -1.08 * S);
      c.lineTo(0.38 * S, -1.22 * S);
      c.quadraticCurveTo(0.92 * S, -0.96 * S, 0.86 * S, -0.14 * S);
      c.lineTo(0.68 * S, -0.02 * S);
      c.lineTo(0.46 * S + wind * S, -0.34 * S);
      c.lineTo(0.28 * S + wind * 1.1 * S, -0.04 * S);
      c.lineTo(0.08 * S + wind * S, -0.40 * S);
      c.lineTo(-0.14 * S + wind * 1.2 * S, -0.02 * S);
      c.lineTo(-0.34 * S + wind * S, -0.36 * S);
      c.lineTo(-0.62 * S, -0.02 * S);
      c.closePath();
      c.fill(); c.stroke();
    } else if (pf.hairType === 'wavy') {
      c.beginPath();
      c.arc(0, -0.28 * S, 0.87 * S, Math.PI * 1.01, -0.01, false);
      c.lineTo(0.76 * S, -0.04 * S);
      c.quadraticCurveTo(0.38 * S, -0.46 * S, 0.12 * S + wind * S, -0.08 * S);
      c.quadraticCurveTo(-0.22 * S, -0.46 * S, -0.66 * S, -0.04 * S);
      c.closePath();
      c.fill(); c.stroke();
    } else if (pf.hairType === 'parted') {
      c.beginPath();
      c.arc(0, -0.28 * S, 0.86 * S, Math.PI * 1.01, -0.01, false);
      c.lineTo(0.78 * S, -0.02 * S);
      c.quadraticCurveTo(0.34 * S, -0.48 * S, -0.06 * S, -0.44 * S);
      c.quadraticCurveTo(-0.38 * S, -0.46 * S, -0.78 * S, -0.02 * S);
      c.closePath();
      c.fill(); c.stroke();
    } else if (pf.hairType === 'buzz') {
      c.beginPath();
      c.arc(0, -0.28 * S, 0.82 * S, Math.PI * 1.02, -0.02, false);
      c.quadraticCurveTo(0, -0.46 * S, -0.82 * S, -0.26 * S);
      c.closePath();
      c.fill(); c.stroke();
    } else {
      c.beginPath();
      c.arc(0, -0.28 * S, 0.87 * S, Math.PI * 1.01, -0.01, false);
      c.lineTo(0.78 * S, -0.02 * S);
      c.quadraticCurveTo(0.18 * S, -0.40 * S, -0.26 * S + wind * S, -0.04 * S);
      c.quadraticCurveTo(-0.52 * S, -0.36 * S, -0.80 * S, -0.10 * S);
      c.closePath();
      c.fill(); c.stroke();
    }

    if (pf.hairType !== 'buzz') {
      c.strokeStyle = pf.hairHi;
      c.lineWidth = Math.max(1.8, S * 0.085);
      c.lineCap = 'round';
      c.beginPath();
      c.arc(0, -0.26 * S, 0.62 * S, Math.PI * 1.18, Math.PI * 1.62, false);
      c.stroke();
    }
    c.restore();

    c.restore(); // head
    c.restore(); // torsoLean
    c.restore(); // origin
  }

  /* =========================================================
     共通エフェクト・小道具
  ========================================================= */
  function drawRainLayer(cam, t, intensity = 1, col = 'rgba(224,242,254,0.42)') {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    const count = Math.floor(rainDrops.length * intensity);
    for (let i = 0; i < count; i++) {
      const d = rainDrops[i];
      const y = 340 - ((d.y + t * d.sp) % 440);
      const a = project3D(d.x - ((t * 45) % 90), y, d.z, cam);
      const b = project3D(d.x - ((t * 45) % 90) - 8, y - d.len, d.z, cam);
      if (!a || !b) continue;
      ctx.lineWidth = clamp(a.s * 1.2, 0.7, 2.2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSpeedLines(cx, cy, t, col = 'rgba(255,255,255,0.28)', count = 28) {
    ctx.save();
    ctx.strokeStyle = col;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.sin(t * 2 + i) * 0.05;
      const rIn = 140 + ((i * 37 + t * 280) % 130);
      const rOut = 540;
      ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn * 0.55);
      ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBallShadow3D(cam, wx, wz, wy = 0, rWorld = 13) {
    const sh = project3D(wx, 0, wz, cam);
    if (!sh) return;
    const sc = clamp(1 - wy / 95, 0.45, 1.0);
    const rx = clamp(sh.s * rWorld * sc, 3, 40);
    ctx.save();
    ctx.fillStyle = `rgba(9, 18, 28, ${(0.34 * sc).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y + 1, rx, rx * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall3D(pr, spin, rWorld = 13) {
    if (!pr) return;
    const r = clamp(pr.s * rWorld, 4, 48);
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = clamp(r * 0.12, 1.2, 3);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.clip();
    ctx.rotate(spin);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const px = Math.cos(a) * r * 0.44;
      const py = Math.sin(a) * r * 0.44;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.3, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* =========================================================
     全9幕シーン関数（すべて統一3D空間 project3D で配置）
  ========================================================= */
  function renderAct1(lt, t) {
    const cam = {
      x: Math.sin(lt * Math.PI) * 24 + state.dragX * 26,
      y: 42 + state.dragY * 10,
      z: 0,
      yaw: lerp(-0.04, 0.04, easeInOut(lt)) + state.dragX * 0.05,
      pitch: 0.05,
      roll: 0,
      fov: 460
    };

    drawSkyGradient('#5fa8de', '#9ad0f0', '#f6efe2');
    drawSunRays(680, 74, '#fff7ed', 9, Math.PI * 0.9, 0.16);
    drawSchoolBuildings3D(cam, state.accent, { rainy: false, t });
    drawDirtPitch(cam, t, { wet: false, zFar: 580 });

    const hsJersey = (num) => ({ main: state.accent, sub: '#ffffff', pattern: 'stripe', number: num });
    const bounce = Math.abs(Math.sin(t * 3.8)) * 5;

    const pA = placeChar3D(cam, -82, 224, 12.2);
    const pB = placeChar3D(cam,  82, 224, 12.2);
    const pH = placeChar3D(cam,   0, 194, 12.2);

    if (pA) drawCharacter({ x: pA.x, y: pA.y, S: pA.S, profile: 'friendA', emotion: 'smile', pose: 'stand', turn: 0.28, age: 0, jersey: hsJersey('8'), t, blinkSeed: 0.4 });
    if (pB) drawCharacter({ x: pB.x, y: pB.y, S: pB.S, profile: 'friendB', emotion: 'smile', pose: 'stand', turn: -0.28, age: 0, jersey: hsJersey('9'), t, blinkSeed: 1.8 });
    if (pH) drawCharacter({ x: pH.x, y: pH.y, S: pH.S, jumpLift: bounce, profile: 'hero', emotion: 'smile', pose: 'run', turn: 0.12, age: 0, jersey: hsJersey('10'), t, rimCol: 'rgba(255,250,235,0.88)' });

    const bwx = 18 + Math.sin(t * 3.8) * 10;
    const bwy = 8 + Math.abs(Math.sin(t * 7.6)) * 5;
    const bwz = 178;
    drawBallShadow3D(cam, bwx, bwz, bwy, 10);
    drawBall3D(project3D(bwx, bwy, bwz, cam), t * 9, 10);

    // 砂埃パーティクル
    ctx.save();
    for (const d of dustParticles) {
      const pr = project3D(d.x + Math.sin(t + d.ph) * 24, d.y * 0.45, d.z, cam);
      if (!pr) continue;
      ctx.fillStyle = rgba('#f5e5cb', 0.34);
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, clamp(pr.s * d.r, 1, 4.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderAct2(lt, t) {
    const cam = {
      x: lerp(-14, 14, easeInOut(lt)) + state.dragX * 18,
      y: 36 + state.dragY * 8,
      z: 0,
      yaw: state.dragX * 0.04,
      pitch: 0.06,
      roll: 0,
      fov: 460
    };

    drawSkyGradient('#1f2c3f', '#384b66', '#617182');
    drawSchoolBuildings3D(cam, state.accent, { rainy: true, t });
    drawDirtPitch(cam, t, { wet: true, zFar: 580 });

    const hsJersey = (num) => ({ main: state.accent, sub: '#ffffff', pattern: 'stripe', number: num });

    // 奥ですぐそばに寄り添う仲間（不透明・雨霧に馴染ませるリムライト）
    const pA = placeChar3D(cam, -54, 218, 12.0);
    const pB = placeChar3D(cam,  54, 218, 12.0);
    const pH = placeChar3D(cam,   0, 188, 12.6);

    if (pA) drawCharacter({ x: pA.x, y: pA.y, S: pA.S, profile: 'friendA', emotion: 'cry', pose: 'stand', turn: 0.32, age: 0.2, jersey: hsJersey('8'), t, rimCol: 'rgba(148,163,184,0.55)', blinkSeed: 1.1 });
    if (pB) drawCharacter({ x: pB.x, y: pB.y, S: pB.S, profile: 'friendB', emotion: 'cry', pose: 'stand', turn: -0.32, age: 0.2, jersey: hsJersey('9'), t, rimCol: 'rgba(148,163,184,0.55)', blinkSeed: 2.3 });

    // 手前で雨の薄茶土に膝をついて涙を流す主人公
    if (pH) drawCharacter({ x: pH.x, y: pH.y, S: pH.S, profile: 'hero', emotion: 'cry', pose: 'kneel', turn: 0, tilt: 0.06, age: 0.25, jersey: hsJersey('10'), t, rimCol: 'rgba(186,230,253,0.78)' });

    // 足元近くに転がったボール
    drawBallShadow3D(cam, -38, 178, 0, 9.5);
    drawBall3D(project3D(-38, 8.5, 178, cam), 0.5, 9.5);

    drawRainLayer(cam, t, 1.0, 'rgba(224,242,254,0.45)');
  }

  function renderAct3(lt, t) {
    const cam = {
      x: lerp(20, -14, easeInOut(lt)) + state.dragX * 20,
      y: 40 + state.dragY * 8,
      z: 0,
      yaw: state.dragX * 0.04,
      pitch: 0.05,
      roll: 0,
      fov: 460
    };

    drawSkyGradient('#081121', '#10203a', '#1e3557');
    draw3DStadiumBowl(cam, t, {
      colStand: '#0f1c32', colRoof: '#cbd5e1',
      ledCols: ['#0284c7', '#1d4ed8', '#38bdf8'],
      crowdPalette: ['#bae6fd', '#38bdf8'],
      beamCol: 'rgba(148,163,184,0.16)'
    });
    draw3DPitch(cam, { colA: '#134e3e', colB: '#185e4b', zFar: 580 });

    // 奥・右に立ちはだかるプロの壁（不透明・仁王立ち）
    const pR = placeChar3D(cam, 62, 232, 12.6);
    const pH = placeChar3D(cam, -2, 190, 12.6);

    if (pR) {
      drawCharacter({
        x: pR.x, y: pR.y, S: pR.S, profile: 'rival', emotion: 'proud', pose: 'stand', turn: -0.35, age: 0.65,
        jersey: { main: '#1e293b', sub: '#e11d48', pattern: 'band', number: '4', shorts: '#0f172a' },
        t, rimCol: 'rgba(226,232,240,0.68)', blinkSeed: 0.9
      });
    }
    if (pH) {
      drawCharacter({
        x: pH.x, y: pH.y, S: pH.S, profile: 'hero', emotion: 'frustrated', pose: 'kneel', turn: 0.28, tilt: 0.06, age: 0.55,
        jersey: { main: '#0284c7', sub: '#f8fafc', pattern: 'band', number: '14' },
        t, sweat: 0.85, rimCol: 'rgba(186,230,253,0.75)'
      });
    }

    drawBallShadow3D(cam, 28, 184, 0, 9.5);
    drawBall3D(project3D(28, 8.5, 184, cam), 1.2, 9.5);

    drawRainLayer(cam, t, 0.45, 'rgba(186,230,253,0.28)');
  }

  function renderAct4(lt, t) {
    const cam = {
      x: Math.sin(lt * Math.PI * 1.2) * 24 + state.dragX * 22,
      y: 38 + state.dragY * 8,
      z: 0,
      yaw: lerp(-0.04, 0.04, easeInOut(lt)) + state.dragX * 0.05,
      pitch: 0.05,
      roll: Math.sin(lt * Math.PI * 2) * 0.02,
      fov: 460
    };

    drawSkyGradient('#071a33', '#0e3c6b', '#0284c7');
    draw3DStadiumBowl(cam, t, {
      colStand: '#0b2545', colRoof: '#e2e8f0',
      ledCols: ['#0ea5e9', '#38bdf8', '#f8fafc'],
      crowdPalette: ['#38bdf8', '#e0f2fe'],
      beamCol: 'rgba(125,211,252,0.24)'
    });
    draw3DPitch(cam, { colA: '#13604a', colB: '#19785d', zFar: 580, zScroll: t * 240 });
    drawSpeedLines(422, 195, t, 'rgba(186,230,253,0.24)', 30);

    // 後方へ置き去りにされるライバル（不透明・遠近縮小）
    const rWx = lerp(42, 96, easeOut(lt));
    const rWz = lerp(220, 272, easeOut(lt));
    const pR = placeChar3D(cam, rWx, rWz, 12.2);
    if (pR) {
      drawCharacter({
        x: pR.x, y: pR.y, S: pR.S, profile: 'rival', emotion: 'frustrated', pose: 'block', turn: -0.42, age: 0.7,
        jersey: { main: '#1e293b', sub: '#e11d48', pattern: 'band', number: '4', shorts: '#0f172a' },
        t, rimCol: 'rgba(186,230,253,0.58)', blinkSeed: 1.5
      });
    }

    // 覚醒疾走する主人公と足元に完全同期するボール
    const hWx = lerp(-24, 18, easeInOut(lt));
    const hWz = 192;
    const bounce = Math.abs(Math.sin(t * 7.5)) * 5;
    const pH = placeChar3D(cam, hWx, hWz, 12.2);
    if (pH) {
      drawCharacter({
        x: pH.x, y: pH.y, S: pH.S, jumpLift: bounce, profile: 'hero', emotion: 'determined', pose: 'run', turn: 0.30, age: 0.7,
        jersey: { main: '#0284c7', sub: '#f8fafc', pattern: 'band', number: '10' },
        t, sweat: 0.9, rimCol: 'rgba(224,242,254,0.94)'
      });
    }

    const bwx = hWx + 20;
    const bwy = 8 + Math.abs(Math.sin(t * 11)) * 5;
    const bwz = hWz - 16;
    drawBallShadow3D(cam, bwx, bwz, bwy, 10);
    drawBall3D(project3D(bwx, bwy, bwz, cam), t * 18, 10);

    // 芝片パーティクル
    ctx.save();
    for (const c of turfChips) {
      const pr = project3D(c.x + ((c.vx * lt) % 240), Math.max(0, c.y + Math.sin(lt * Math.PI + c.ph) * 40), c.z, cam);
      if (!pr) continue;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(pr.x, pr.y, clamp(pr.s * c.sz, 1.5, 5), clamp(pr.s * c.sz * 0.5, 1, 3));
    }
    ctx.restore();
  }

  function renderAct5(lt, t) {
    drawSkyGradient('#030916', '#071b36', '#0b2d59');

    // 星空
    ctx.save();
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 197 + 41) % W);
      const sy = ((i * 89 + 19) % (H * 0.75));
      const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 2 + i));
      ctx.fillStyle = rgba('#e0f2fe', tw * 0.7);
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2.5 : 1.5, i % 5 === 0 ? 2.5 : 1.5);
    }
    ctx.restore();

    // 地球儀本体（日本列島・ユーラシア・欧州が同時に見やすい回転角）
    const gx = 544 + state.dragX * 14;
    const gy = 200 + state.dragY * 8;
    const R = 142;
    const rotY = lerp(-1.75, -0.85, easeInOut(lt));
    const rotX = 0.42;

    const projectGlobe = (lat, lon, alt = 0) => {
      const l = lon + rotY;
      const cl = Math.cos(lat);
      const x0 = cl * Math.sin(l);
      const y0 = Math.sin(lat);
      const z0 = cl * Math.cos(l);
      const y1 = y0 * Math.cos(rotX) - z0 * Math.sin(rotX);
      const z1 = y0 * Math.sin(rotX) + z0 * Math.cos(rotX);
      const rUse = R + alt;
      return { x: gx + x0 * rUse, y: gy - y1 * rUse, z: z1 };
    };

    const atmo = ctx.createRadialGradient(gx, gy, R * 0.85, gx, gy, R * 1.24);
    atmo.addColorStop(0, 'rgba(56,189,248,0.45)');
    atmo.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = atmo;
    ctx.beginPath(); ctx.arc(gx, gy, R * 1.24, 0, Math.PI * 2); ctx.fill();

    const sea = ctx.createRadialGradient(gx - R * 0.35, gy - R * 0.35, R * 0.1, gx, gy, R);
    sea.addColorStop(0, '#0ea5e9');
    sea.addColorStop(0.55, '#073b78');
    sea.addColorStop(1, '#041736');
    ctx.fillStyle = sea;
    ctx.beginPath(); ctx.arc(gx, gy, R, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(gx, gy, R - 1, 0, Math.PI * 2); ctx.clip();

    // 緯度・経度グリッド線
    ctx.strokeStyle = 'rgba(186,230,253,0.22)';
    ctx.lineWidth = 1.0;
    for (let lat = -60; lat <= 60; lat += 30) {
      const rLat = lat * Math.PI / 180;
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 6) {
        const pr = projectGlobe(rLat, lon * Math.PI / 180);
        if (pr.z < 0) { started = false; continue; }
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const rLon = lon * Math.PI / 180;
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 6) {
        const pr = projectGlobe(lat * Math.PI / 180, rLon);
        if (pr.z < 0) { started = false; continue; }
        if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
      }
      ctx.stroke();
    }

    // 大陸ポリゴン（日本列島はクリムゾンレッド）
    CONTINENT_POLYS.forEach((poly, pIdx) => {
      const isJp = pIdx === 1;
      ctx.beginPath();
      let vis = 0;
      poly.forEach(([lat, lon], idx) => {
        const pr = projectGlobe(lat * Math.PI / 180, lon * Math.PI / 180);
        if (pr.z >= -0.05) vis++;
        if (idx === 0) ctx.moveTo(pr.x, pr.y); else ctx.lineTo(pr.x, pr.y);
      });
      if (vis < 2) return;
      ctx.closePath();
      ctx.fillStyle = isJp ? '#e11d48' : 'rgba(186,230,253,0.72)';
      ctx.strokeStyle = isJp ? '#ffe4e6' : 'rgba(14,165,233,0.65)';
      ctx.lineWidth = isJp ? 1.4 : 1.0;
      ctx.fill(); ctx.stroke();
    });

    const shade = ctx.createRadialGradient(gx - R * 0.36, gy - R * 0.36, R * 0.12, gx, gy, R);
    shade.addColorStop(0, 'rgba(255,255,255,0.20)');
    shade.addColorStop(0.65, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(2,10,28,0.68)');
    ctx.fillStyle = shade;
    ctx.fillRect(gx - R, gy - R, R * 2, R * 2);
    ctx.restore();

    // 日本→欧州への3D球面リフト軌跡（地球を貫通せず宇宙空間上を飛翔）
    ctx.save();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -t * 48;
    ctx.beginPath();
    let startedArc = false;
    const steps = 28;
    let tip = null;
    const arcProg = easeInOut(lt);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const lat = lerp(36, 48, f) * Math.PI / 180;
      const lon = lerp(138, 10, f) * Math.PI / 180;
      const alt = Math.sin(f * Math.PI) * 34;
      const pt = projectGlobe(lat, lon, alt);
      if (pt.z < -0.1) { startedArc = false; continue; }
      if (!startedArc) { ctx.moveTo(pt.x, pt.y); startedArc = true; } else ctx.lineTo(pt.x, pt.y);
      if (Math.abs(f - arcProg) <= 0.04) tip = pt;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (tip) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 主人公の足元を支える光のリムステージ（宙に浮く印象を軽減）
    const hx = 240 + state.dragX * 14;
    const hy = 354;
    const padG = ctx.createRadialGradient(hx, hy, 8, hx, hy, 88);
    padG.addColorStop(0, 'rgba(56,189,248,0.34)');
    padG.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = padG;
    ctx.beginPath(); ctx.ellipse(hx, hy, 88, 16, 0, 0, Math.PI * 2); ctx.fill();

    // 決意の表情で見据える主人公（左上ロゴを避けて顔が完全にクリア）
    drawCharacter({
      x: hx, y: hy,
      S: 26.5, profile: 'hero', emotion: 'determined', pose: 'stand', turn: 0.36, age: 0.8,
      jersey: { main: '#0f172a', sub: '#38bdf8', pattern: 'overseas', number: '10', shorts: '#0f172a' },
      t, rimCol: 'rgba(125,211,252,0.92)'
    });
  }

  function renderAct6EuropeBattle(lt, t) {
    const cam = {
      x: lerp(-22, 16, easeInOut(lt)) + state.dragX * 22,
      y: 40 + state.dragY * 8,
      z: 0,
      yaw: lerp(0.04, -0.04, easeInOut(lt)) + state.dragX * 0.04,
      pitch: 0.05,
      roll: -0.02,
      fov: 460
    };

    drawSkyGradient('#101729', '#1e2c4a', '#31446b');
    draw3DStadiumBowl(cam, t, {
      colStand: '#1a2236', colRoof: '#e2e8f0',
      ledCols: ['#e11d48', '#ffffff', '#38bdf8'],
      crowdPalette: ['#f8fafc', '#cbd5e1', '#bae6fd'],
      hasRedMark: true,
      beamCol: 'rgba(224,242,254,0.22)'
    });
    draw3DPitch(cam, { colA: '#176642', colB: '#1e7d52', zFar: 580, zScroll: t * 180 });

    const goalZ = 365;
    const kickT = clamp((lt - 0.16) / 0.56, 0, 1);
    const goalHit = kickT >= 0.92;
    drawGoal3DBack(cam, goalZ, goalHit ? Math.sin(t * 20) * 11 : 0);

    const bx = lerp(-36, 54, easeOut(kickT));
    const by = lt < 0.16 ? 9.5 : lerp(9.5, 48, Math.sin(kickT * Math.PI * 0.65));
    const bz = lt < 0.16 ? 190 : lerp(190, goalZ + 28, easeOut(kickT));

    // ゴールライン越え時はネット内側に描画（前面ポストの後ろ）
    if (bz >= goalZ) {
      drawBallShadow3D(cam, bx, bz, by, 12);
      drawBall3D(project3D(bx, by, bz, cam), t * 22, 12);
    }
    drawGoal3DFront(cam, goalZ);

    // 屈強な欧州DF（ゴール前右寄り）
    const pD = placeChar3D(cam, 42, 248, 12.6);
    if (pD) {
      drawCharacter({
        x: pD.x, y: pD.y, S: pD.S, profile: 'euroRival', emotion: 'determined', pose: 'block', turn: -0.35, age: 0.95,
        jersey: { main: '#be123c', sub: '#ffffff', pattern: 'stripe', number: '5', shorts: '#ffffff' },
        t, sweat: 0.6, blinkSeed: 2.1
      });
    }

    // 主人公（蹴り足位置にボールが同期して発射）
    const pH = placeChar3D(cam, -54, 196, 12.2);
    if (pH) {
      drawCharacter({
        x: pH.x, y: pH.y, S: pH.S, profile: 'hero', emotion: 'shout', pose: 'kick', turn: 0.34, age: 0.85,
        jersey: { main: '#0f172a', sub: '#38bdf8', pattern: 'overseas', number: '10', shorts: '#0f172a' },
        t, sweat: 0.95, rimCol: 'rgba(186,230,253,0.92)'
      });
    }

    if (bz < goalZ) {
      drawBallShadow3D(cam, bx, bz, by, 12);
      drawBall3D(project3D(bx, by, bz, cam), t * 22, 12);
    }
  }

  function renderAct7Japan(lt, t) {
    const cam = {
      x: Math.sin(lt * Math.PI) * 20 + state.dragX * 20,
      y: 42 + state.dragY * 8,
      z: 0,
      yaw: state.dragX * 0.04,
      pitch: 0.05,
      roll: 0,
      fov: 460
    };

    drawSkyGradient('#061530', '#0c357a', '#1d6ec9');
    draw3DStadiumBowl(cam, t, {
      colStand: '#0a2047', colRoof: '#ffffff',
      ledCols: ['#0f4c9c', '#ffffff', '#e11d48', '#38bdf8'],
      crowdPalette: ['#ffffff', '#7dd3fc', '#38bdf8'],
      hasRedMark: true,
      beamCol: 'rgba(255,255,255,0.22)',
      dome: true
    });
    draw3DPitch(cam, { colA: '#13606e', colB: '#187584', zFar: 580 });

    // 全員同一ワールドスケール（12.2）の自然な遠近感 V字フォーメーション
    const mkJp = (num) => ({ main: '#0f4c9c', sub: '#ffffff', pattern: 'jp', number: num, shorts: '#0b3570' });
    const lineup = [
      { wx: -130, wz: 242, profile: 'friendC', num: '4',  turn:  0.24, emo: 'proud',      seed: 0.3 },
      { wx:  130, wz: 242, profile: 'friendD', num: '7',  turn: -0.24, emo: 'proud',      seed: 1.7 },
      { wx:  -66, wz: 218, profile: 'friendA', num: '8',  turn:  0.16, emo: 'proud',      seed: 0.8 },
      { wx:   66, wz: 218, profile: 'friendB', num: '9',  turn: -0.16, emo: 'proud',      seed: 2.2 },
      { wx:    0, wz: 196, profile: 'hero',    num: '10', turn:  0.00, emo: 'determined', seed: 0.0, rim: 'rgba(255,255,255,0.95)' }
    ];
    for (const m of lineup) {
      const p = placeChar3D(cam, m.wx, m.wz, 12.2);
      if (!p) continue;
      drawCharacter({
        x: p.x, y: p.y, S: p.S, profile: m.profile, emotion: m.emo, pose: 'stand', turn: m.turn,
        age: m.profile === 'hero' ? 0.95 : 0.9, jersey: mkJp(m.num), t,
        rimCol: m.rim || 'rgba(224,242,254,0.78)', blinkSeed: m.seed
      });
    }
  }

  function renderAct8JapanGoal(lt, t) {
    const cam = {
      x: lerp(-24, 20, easeInOut(lt)) + state.dragX * 22,
      y: 38 + state.dragY * 8,
      z: 0,
      yaw: lerp(0.05, -0.05, easeInOut(lt)) + state.dragX * 0.04,
      pitch: 0.05,
      roll: lerp(-0.02, 0.02, easeInOut(lt)),
      fov: 460
    };

    drawSkyGradient('#061530', '#0c357a', '#1d6ec9');
    draw3DStadiumBowl(cam, t, {
      colStand: '#0a2047', colRoof: '#ffffff',
      ledCols: ['#0f4c9c', '#ffffff', '#e11d48', '#38bdf8'],
      crowdPalette: ['#ffffff', '#7dd3fc', '#38bdf8'],
      hasRedMark: true,
      beamCol: 'rgba(255,255,255,0.28)',
      dome: true
    });
    draw3DPitch(cam, { colA: '#13606e', colB: '#187584', zFar: 580, zScroll: t * 200 });

    const goalZ = 355;
    const kickT = clamp((lt - 0.14) / 0.50, 0, 1);
    const goalHit = kickT >= 0.92;
    drawGoal3DBack(cam, goalZ, goalHit ? Math.sin(t * 22) * 14 : 0);
    drawSpeedLines(440, 200, t, 'rgba(255,255,255,0.24)', 30);

    // ゴールマウスの中にちゃんと立って横っ飛び反応するGK（緑 #1）
    const saveT = clamp((lt - 0.25) / 0.55, 0, 1);
    const pGK = placeChar3D(cam, lerp(-8, 22, easeOut(saveT)), goalZ - 14, 12.6);
    if (pGK) {
      drawCharacter({
        x: pGK.x, y: pGK.y, S: pGK.S, jumpLift: Math.sin(saveT * Math.PI) * 14,
        profile: 'euroRival', emotion: 'frustrated', pose: 'block', turn: -0.25, age: 0.9,
        jersey: { main: '#16a34a', sub: '#0f172a', pattern: 'solid', number: '1', shorts: '#0f172a' },
        t, rimCol: 'rgba(224,242,254,0.75)', blinkSeed: 1.9
      });
    }

    const bx = lerp(-38, 62, easeOut(kickT));
    const by = lt < 0.14 ? 9.5 : lerp(9.5, 52, Math.sin(kickT * Math.PI * 0.65));
    const bz = lt < 0.14 ? 188 : lerp(188, goalZ + 28, easeOut(kickT));

    if (goalHit) {
      const gp = clamp((lt - 0.60) / 0.40, 0, 1);
      const gpr = project3D(62, 52, goalZ + 28, cam);
      if (gpr) {
        ctx.save();
        ctx.strokeStyle = rgba('#ffffff', (1 - gp) * 0.9);
        ctx.lineWidth = 4 * (1 - gp) + 1;
        ctx.beginPath();
        ctx.arc(gpr.x, gpr.y, 12 + gp * 115, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (bz >= goalZ) {
      drawBallShadow3D(cam, bx, bz, by, 12);
      drawBall3D(project3D(bx, by, bz, cam), t * 22, 12);
    }
    drawGoal3DFront(cam, goalZ);

    // 手前で渾身の右足シュートを放つ主人公
    const jpHero = { main: '#0f4c9c', sub: '#ffffff', pattern: 'jp', number: '10', shorts: '#0b3570' };
    const pH = placeChar3D(cam, -58, 194, 12.2);
    if (pH) {
      drawCharacter({
        x: pH.x, y: pH.y, S: pH.S, profile: 'hero', emotion: 'shout', pose: 'kick', turn: 0.30, tilt: -0.04,
        age: 0.95, jersey: jpHero, t, sweat: 1,
        rimCol: 'rgba(255,255,255,0.96)'
      });
    }

    if (bz < goalZ) {
      const bpr = project3D(bx, by, bz, cam);
      if (lt >= 0.14 && bpr) {
        const tail = project3D(bx - 16, by - 6, Math.max(182, bz - 54), cam);
        if (tail) {
          const g = ctx.createLinearGradient(tail.x, tail.y, bpr.x, bpr.y);
          g.addColorStop(0, 'rgba(56,189,248,0)');
          g.addColorStop(1, 'rgba(255,255,255,0.92)');
          ctx.strokeStyle = g;
          ctx.lineWidth = clamp(bpr.s * 14, 4, 15);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(bpr.x, bpr.y); ctx.stroke();
        }
      }
      drawBallShadow3D(cam, bx, bz, by, 12);
      drawBall3D(bpr, t * 22, 12);
    }
  }

  function drawCrystalTrophy(tx, ty, sc, t) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sc, sc);

    const aura = ctx.createRadialGradient(0, -34, 8, 0, -34, 108);
    aura.addColorStop(0, 'rgba(255,255,255,0.75)');
    aura.addColorStop(0.35, 'rgba(125,211,252,0.40)');
    aura.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, -34, 108, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f2952';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-24, 18, 48, 12, 4);
    ctx.fill(); ctx.stroke();

    const mg = ctx.createLinearGradient(-16, -24, 16, 18);
    mg.addColorStop(0, '#f8fafc');
    mg.addColorStop(0.45, '#94a3b8');
    mg.addColorStop(0.75, '#e2e8f0');
    mg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, 18);
    ctx.quadraticCurveTo(-8, -8, -14, -22);
    ctx.lineTo(14, -22);
    ctx.quadraticCurveTo(8, -8, 16, 18);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    const cg = ctx.createRadialGradient(-9, -46, 3, 0, -38, 28);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.45, '#bae6fd');
    cg.addColorStop(0.85, '#0284c7');
    cg.addColorStop(1, '#0f3f7a');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, -38, 25, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -38, 25, 8, Math.sin(t * 1.4) * 0.15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const s = 14 + Math.sin(t * 7) * 4;
    ctx.moveTo(-8, -50 - s); ctx.lineTo(-5, -53); ctx.lineTo(-8 + s, -50);
    ctx.lineTo(-5, -47); ctx.lineTo(-8, -50 + s); ctx.lineTo(-11, -47);
    ctx.lineTo(-8 - s, -50); ctx.lineTo(-11, -53); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderAct9Glory(lt, t) {
    const cam = {
      x: Math.sin(lt * Math.PI * 0.8) * 24 + state.dragX * 22,
      y: lerp(42, 56, easeInOut(lt)) + state.dragY * 8,
      z: 0,
      yaw: state.dragX * 0.04,
      pitch: 0.05,
      roll: 0,
      fov: 460
    };

    drawSkyGradient('#081e46', '#0f4c9c', '#38bdf8');
    drawSunRays(422, 128, '#e0f2fe', 14, Math.PI * 2, 0.16);

    draw3DStadiumBowl(cam, t, {
      colStand: '#0c2859', colRoof: '#ffffff',
      ledCols: ['#ffffff', '#38bdf8', '#0f4c9c', '#e11d48'],
      crowdPalette: ['#ffffff', '#bae6fd', '#38bdf8'],
      hasRedMark: true,
      beamCol: 'rgba(255,255,255,0.28)',
      dome: true
    });
    draw3DPitch(cam, { colA: '#17757d', colB: '#1e9099', zFar: 580 });
    drawGoal3DBack(cam, 420, Math.sin(t * 9) * 6);
    drawGoal3DFront(cam, 420);

    const mkJp = (num) => ({ main: '#0f4c9c', sub: '#ffffff', pattern: 'jp', number: num });
    const jA = Math.abs(Math.sin(t * 6.4)) * 16;
    const jB = Math.abs(Math.sin(t * 6.4 + 1.5)) * 16;
    const jH = Math.abs(Math.sin(t * 4.5)) * 10;

    // 同一ワールドスケールで寄り添う仲間2人＋トロフィーを掲げる主人公
    const pA = placeChar3D(cam, -76, 222, 11.4);
    const pB = placeChar3D(cam,  76, 222, 11.4);
    const pH = placeChar3D(cam,   0, 196, 11.6);

    if (pA) {
      drawCharacter({
        x: pA.x, y: pA.y, S: pA.S, jumpLift: jA,
        profile: 'friendA', emotion: 'joy_cry', pose: 'cheer', turn: 0.20,
        age: 1, jersey: mkJp('8'), t, armsUp: true, blinkSeed: 0.7
      });
    }
    if (pB) {
      drawCharacter({
        x: pB.x, y: pB.y, S: pB.S, jumpLift: jB,
        profile: 'friendB', emotion: 'joy_cry', pose: 'cheer', turn: -0.20,
        age: 1, jersey: mkJp('9'), t, armsUp: true, blinkSeed: 2.0
      });
    }
    if (pH) {
      // 主人公の上げた両手（y = pH.y - jH - 8.11 * pH.S）の真上に台座がピタリと収まる
      const trophySc = lerp(0.68, 0.76, easeOut(lt));
      const handY = pH.y - jH - 8.11 * pH.S;
      drawCrystalTrophy(pH.x, handY - 20 * trophySc, trophySc, t);

      drawCharacter({
        x: pH.x, y: pH.y, S: pH.S, jumpLift: jH,
        profile: 'hero', emotion: 'joy_cry', pose: 'lift', turn: 0,
        age: 1, jersey: mkJp('10'), t,
        rimCol: 'rgba(255,255,255,1.0)'
      });
    }

    for (const c of confetti) {
      const cy = 280 - ((c.y + t * c.spY) % 410);
      const cx = c.x + Math.sin(t * 1.8 + c.ph) * c.sway;
      const pr = project3D(cx, cy, c.z, cam);
      if (!pr) continue;
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(t * c.spRot + c.ph);
      ctx.scale(Math.cos(t * 4.2 + c.ph), 1);
      ctx.fillStyle = c.col;
      ctx.fillRect(-c.w * pr.s * 0.65, -c.h * pr.s * 0.65, c.w * pr.s * 1.3, c.h * pr.s * 1.3);
      ctx.restore();
    }
  }

  /* =========================================================
     メイン描画・ループ・UI更新
  ========================================================= */

  function renderFrame() {
    if (!ctx || !canvas) return;
    try {
      state.dragX = lerp(state.dragX, state.targetDragX, 0.14);
      state.dragY = lerp(state.dragY, state.targetDragY, 0.14);
      if (!state.isDragging) {
        state.targetDragX *= 0.94;
        state.targetDragY *= 0.94;
      }

      const actIdx = clamp(Math.floor(state.elapsed / ACT_SEC), 0, ACTS.length - 1);
      const lt = (state.elapsed % ACT_SEC) / ACT_SEC;
      const sx = canvas.width / W;
      const sy = canvas.height / H;

      ctx.save();
      ctx.setTransform(sx, 0, 0, sy, 0, 0);
      ctx.clearRect(0, 0, W, H);

      switch (actIdx) {
        case 0: renderAct1(lt, state.elapsed); break;
        case 1: renderAct2(lt, state.elapsed); break;
        case 2: renderAct3(lt, state.elapsed); break;
        case 3: renderAct4(lt, state.elapsed); break;
        case 4: renderAct5(lt, state.elapsed); break;
        case 5: renderAct6EuropeBattle(lt, state.elapsed); break;
        case 6: renderAct7Japan(lt, state.elapsed); break;
        case 7: renderAct8JapanGoal(lt, state.elapsed); break;
        default: renderAct9Glory(lt, state.elapsed); break;
      }

      const bgShade = ctx.createLinearGradient(0, H * 0.65, 0, H);
      bgShade.addColorStop(0, 'rgba(6,12,26,0)');
      bgShade.addColorStop(1, 'rgba(6,12,26,0.52)');
      ctx.fillStyle = bgShade;
      ctx.fillRect(0, H * 0.65, W, H * 0.35);

      let flash = 0;
      if (lt < 0.08) flash = (1 - lt / 0.08) * 0.62;
      else if (lt > 0.93) flash = ((lt - 0.93) / 0.07) * 0.56;
      if (flash > 0.01) {
        ctx.fillStyle = actIdx === 8 && lt > 0.9
          ? `rgba(255,255,255,${flash.toFixed(2)})`
          : `rgba(224,242,254,${flash.toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);
      }

      if (state.cinemaBars) {
        ctx.fillStyle = '#060a14';
        ctx.fillRect(0, 0, W, 16);
        ctx.fillRect(0, H - 16, W, 16);
      }

      ctx.restore();
    } catch (err) {
      console.error('Render error:', err);
    }
  }

  canvas = target;
  ctx = canvas.getContext('2d');
  charBuffer = buffer;
  charBufCtx = charBuffer.getContext('2d');
  state.cinemaBars = false;
  if (accent) state.accent = accent;
  return {
    render(elapsed) { state.elapsed = elapsed % TOTAL_SEC; renderFrame(); }
  };
}
