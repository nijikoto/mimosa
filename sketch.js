// =============================================
//  含羞草色彩流動
//  貼進 editor.p5js.org 直接執行
// =============================================

// ── 你最常會想調的參數 ──────────────────────
let SPEED      = 0.007;  // 整體流動速度
let ELONG      = 7;      // 葉片橢圓拉伸比（越大越像細葉）
let SAT_MULT   = 0.68;   // 色彩飽和度（0=灰, 1=全飽和）
let TRAIL_ALPHA= 0.10;   // 殘影消散速度（越小殘影越長）
// ────────────────────────────────────────────

// ── 調色板（從含羞草照片取樣）───────────────
//    [色相H, 飽和度S, 亮度L]
const PAL = {
  pink:     [300, 52, 70],   // 花朵粉紫
  deepPink: [282, 44, 50],   // 花朵深紫
  green:    [115, 50, 30],   // 葉片深綠
  midGreen: [105, 38, 40],   // 葉片中綠
  stem:     [338, 48, 25],   // 莖的紅紫
  bg:       [ 38, 18, 93],   // 背景米白
};

// ── 枝條定義（結構取樣：照片裡的枝條空間關係）
// 每條：[x比例, y比例, 方向角(弧度), 長度比例]
const BRANCHES = [
  [0.15, 0.72, -0.30, 0.42],
  [0.15, 0.72,  0.22, 0.38],
  [0.35, 0.55, -0.50, 0.38],
  [0.35, 0.55,  0.18, 0.34],
  [0.55, 0.42, -0.40, 0.32],
  [0.55, 0.42,  0.25, 0.30],
  [0.28, 0.80, -0.18, 0.34],
  [0.50, 0.65,  0.32, 0.28],
];

// ── 花朵位置
const FLOWERS = [
  [0.52, 0.32, 0.078],  // [x比例, y比例, 半徑比例]
  [0.70, 0.40, 0.068],
];

// ── 粒子數量
const LEAF_N   = 1200;
const FLOWER_N = 600;
const DRIFT_N  = 400;
const TOTAL    = LEAF_N + FLOWER_N + DRIFT_N;

// 粒子狀態陣列
let px, py, pangle, page, pmaxAge, ptype, pbranch;

let T = 0;  // 全域時間

// ── 顏色決定函數 ─────────────────────────────
// 根據位置＋時間回傳調色板顏色
// 這是「空間分布取樣」：把照片的顏色位置關係抽象化

function leafColor(x, y) {
  // 兩層 noise 疊加：大波浪 + 小細節
  // ← 調 0.006 改變顏色區塊大小，調 0.4/0.25 改變流動感
  const v = noise(x * 0.006 + T * 0.4, y * 0.006 + T * 0.25) * 0.6
          + noise(x * 0.014 - T * 0.2, y * 0.014 + T * 0.3)  * 0.3;
  return v > 0.55 ? PAL.green : PAL.midGreen;
}

function flowerColor(x, y) {
  const v = noise(x * 0.012 + T * 0.5, y * 0.012 - T * 0.3) * 0.7
          + noise(x * 0.025 + T * 0.2, y * 0.025 + T * 0.4) * 0.3;
  return v > 0.55 ? PAL.deepPink : PAL.pink;
}

function driftColor(x, y) {
  // 右上偏粉，左下偏綠（對應照片的空間分布）
  const nx = x / width, ny = y / height;
  const v = nx * 0.5 - ny * 0.2 + noise(x * 0.008 + T * 0.3, y * 0.008) * 0.5;
  if (v > 0.45) return PAL.pink;
  if (v > 0.25) return PAL.deepPink;
  return PAL.midGreen;
}

// ── 粒子初始化函數 ───────────────────────────

function initLeaf(i) {
  const bIdx = floor(random(BRANCHES.length));
  pbranch[i] = bIdx;
  const b = BRANCHES[bIdx];

  // 在枝條的某個位置，往兩側伸出小葉片
  const t       = random();
  const side    = random() < 0.5 ? 1 : -1;
  const leafAng = b[2] + side * (0.42 + noise(bIdx * 0.5, t) * 0.15);
  const leafT   = 0.15 + random() * 0.6;
  const bx = b[0] * width  + cos(b[2]) * t * b[3] * width;
  const by = b[1] * height + sin(b[2]) * t * b[3] * height;
  const sp = (random() - 0.5) * 18;

  px[i]     = bx + cos(leafAng) * leafT * 38 + sp * cos(leafAng + HALF_PI);
  py[i]     = by + sin(leafAng) * leafT * 38 + sp * sin(leafAng + HALF_PI);
  pangle[i] = leafAng;
  page[i]   = random() * 80;
  pmaxAge[i]= 80 + random() * 120;
  ptype[i]  = 0;
}

function initFlower(i) {
  const f  = FLOWERS[floor(random(FLOWERS.length))];
  const r  = sqrt(random()) * f[2] * width;
  const a  = random() * TWO_PI;
  px[i]     = f[0] * width  + cos(a) * r;
  py[i]     = f[1] * height + sin(a) * r;
  pangle[i] = a;
  page[i]   = random() * 60;
  pmaxAge[i]= 60 + random() * 100;
  ptype[i]  = 1;
}

function initDrift(i) {
  px[i]     = random(width);
  py[i]     = random(height);
  pangle[i] = random(TWO_PI);
  page[i]   = random() * 100;
  pmaxAge[i]= 100 + random() * 150;
  ptype[i]  = 2;
}

// ── 橢圓粒子繪製 ─────────────────────────────
// 這是羽狀感的核心：把圓點換成有方向的橢圓
// rx = 長軸（ELONG）, ry = 短軸（ELONG * 0.28）
// 方向 = 葉脈角度

function drawParticle(x, y, angle, rx, ry, col, alpha) {
  const [h, s, l] = col;
  fill(h, s * SAT_MULT, l, alpha);
  noStroke();
  push();
  translate(x, y);
  rotate(angle);
  ellipse(0, 0, rx * 2, ry * 2);  // ← 調 rx 改葉片長度，調 ry 改葉片寬度
  pop();
}

// ── p5.js 主程式 ─────────────────────────────

function setup() {
  createCanvas(windowWidth, windowHeight);
  colorMode(HSB, 360, 100, 100, 1);
  angleMode(RADIANS);

  // 初始化粒子狀態陣列
  px      = new Float32Array(TOTAL);
  py      = new Float32Array(TOTAL);
  pangle  = new Float32Array(TOTAL);
  page    = new Float32Array(TOTAL);
  pmaxAge = new Float32Array(TOTAL);
  ptype   = new Uint8Array(TOTAL);
  pbranch = new Uint8Array(TOTAL);

  for (let i = 0; i < LEAF_N; i++)                    initLeaf(i);
  for (let i = LEAF_N; i < LEAF_N + FLOWER_N; i++)    initFlower(i);
  for (let i = LEAF_N + FLOWER_N; i < TOTAL; i++)     initDrift(i);

  const [bh, bs, bl] = PAL.bg;
  background(bh, bs, bl);
}

function draw() {
  // 殘影：不完全清除畫面
  // TRAIL_ALPHA 越小，殘影越長 ← 這裡調
  const [bh, bs, bl] = PAL.bg;
  fill(bh, bs, bl, TRAIL_ALPHA);
  noStroke();
  rect(0, 0, width, height);

  for (let i = 0; i < TOTAL; i++) {
    page[i]++;

    // 生命週期：淡入（前15幀）＋ 淡出（最後20幀）
    const life = min(page[i] / 15, 1) * min((pmaxAge[i] - page[i]) / 20, 1);
    if (life <= 0) {
      if      (ptype[i] === 0) initLeaf(i);
      else if (ptype[i] === 1) initFlower(i);
      else                     initDrift(i);
      continue;
    }

    if (ptype[i] === 0) {
      // ── 葉片粒子 ──────────────────────────
      // 兩個力：沿葉脈方向 + 風的擾動
      const windN = noise(px[i] * 0.008 + T * 0.6, py[i] * 0.008 + T * 0.3);
      const windA = windN * PI * 1.5;
      const windStr = (0.3 + noise(px[i] * 0.004, T * 0.4) * 0.4) * SPEED * 18;

      px[i] += cos(pangle[i]) * SPEED * 6 + cos(windA) * windStr;
      py[i] += sin(pangle[i]) * SPEED * 6 + sin(windA) * windStr;

      // 超出枝條範圍就重置
      const b  = BRANCHES[pbranch[i]];
      const dx = px[i] - b[0] * width;
      const dy = py[i] - b[1] * height;
      if (dx*dx + dy*dy > (b[3]*width*1.1)**2 ||
          px[i]<0 || px[i]>width || py[i]<0 || py[i]>height) {
        initLeaf(i); continue;
      }

      const col = leafColor(px[i], py[i]);
      // 橢圓：長軸=ELONG, 短軸=ELONG*0.28
      // ← 調 0.28 改葉片胖瘦
      drawParticle(px[i], py[i], pangle[i], ELONG, ELONG * 0.28, col, life * 0.72);

    } else if (ptype[i] === 1) {
      // ── 花朵粒子 ──────────────────────────
      const windN = noise(px[i] * 0.018 + T * 0.7, py[i] * 0.018 - T * 0.4);
      const windA = windN * TWO_PI;
      px[i] += cos(windA) * SPEED * 22;
      py[i] += sin(windA) * SPEED * 22;

      // 超出花圈輕輕推回（不是硬牆，是彈性邊界）
      const fIdx = px[i] < 0.6 * width ? 0 : 1;
      const f    = FLOWERS[fIdx];
      const dx   = px[i] - f[0] * width;
      const dy   = py[i] - f[1] * height;
      const dist = sqrt(dx*dx + dy*dy);
      if (dist > f[2] * width * 1.05) {
        px[i] -= dx * 0.08;  // ← 調 0.08 改邊界彈性
        py[i] -= dy * 0.08;
      }

      const col = flowerColor(px[i], py[i]);
      drawParticle(px[i], py[i], pangle[i], ELONG * 0.55, ELONG * 0.55, col, life * 0.78);

    } else {
      // ── 散逸粒子 ──────────────────────────
      const a = noise(px[i] * 0.01 + T * 0.35, py[i] * 0.01) * TWO_PI;
      px[i] += cos(a) * SPEED * 12;
      py[i] += sin(a) * SPEED * 12;
      if (px[i]<0 || px[i]>width || py[i]<0 || py[i]>height) initDrift(i);

      const col = driftColor(px[i], py[i]);
      drawParticle(px[i], py[i], a, 2.2, 2.2, col, life * 0.35);
    }
  }

  T += SPEED;  // ← 調 SPEED 改整體動畫速度
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}