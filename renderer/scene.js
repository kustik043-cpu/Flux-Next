'use strict';
// A deterministic alpine panorama. Only the small foreground overlay animates.
window.createScene = function createScene(canvas, snow) {
  const palettes = {
    dark: [
      '#131735',
      '#443c8d',
      '#9c78d0',
      '#ffb9ac',
      '#ffedd2',
      '#a67bbe',
      '#7556a1',
      '#4f4187',
      '#302957',
      '#191a3c',
      '#0d1026',
      '#181932'
    ],
    light: [
      '#83b4ee',
      '#accdf5',
      '#ffdac8',
      '#ffcb9a',
      '#fff8d8',
      '#edada3',
      '#b895bb',
      '#887fc1',
      '#575a98',
      '#383e71',
      '#242b52',
      '#f0f3ff'
    ],
    ocean: [
      '#061e30',
      '#135374',
      '#44a8b4',
      '#b2f0cd',
      '#e4ffdc',
      '#64b6ad',
      '#388ea4',
      '#235e7d',
      '#1a4259',
      '#122e40',
      '#071c2a',
      '#112732'
    ],
    dusk: [
      '#2c153d',
      '#743568',
      '#ed7478',
      '#ffbd79',
      '#fff2bd',
      '#cf627d',
      '#a84564',
      '#6c345f',
      '#492344',
      '#2c1832',
      '#1b1127',
      '#2b1827'
    ]
  };
  let lastArt;
  let theme = 'dark',
    motion = false,
    intensity = 1,
    timer = 0,
    frame = 0,
    previous = 0,
    flakes = [];
  const ctx = canvas.getContext('2d', { alpha: false });
  const fx = snow.getContext('2d');
  let W = 0,
    H = 0,
    seed;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  function paint() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    seed = 757;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    W = w;
    H = h;
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (document.body.dataset.wallpaper !== 'mountains') {
      if (motion) buildFlakes();
      return;
    }
    const c = palettes[theme] || palettes.dark;
    const sun = w * 0.747,
      cy = h * 0.36,
      r = Math.min(0.153 * h, 0.065 * w),
      shore = h * 0.72;
    function gradient(x, y, a, b, colors) {
      const g = ctx.createLinearGradient(x, y, a, b);
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }
    function circle(x, y, radius, fill) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function poly(pts, fill) {
      ctx.beginPath();
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.fillStyle = gradient(0, -h * 0.1, 0, shore, [c[0], c[1], c[2], c[3]]);
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(sun, cy, 0, sun, cy, r * 4.8);
    glow.addColorStop(0, c[4] + 'ee');
    glow.addColorStop(0.37, c[3] + '58');
    glow.addColorStop(1, c[3] + '00');
    circle(sun, cy, r * 4.8, glow);
    for (let i = 0; i < 185; i++) {
      const x = rand() * w,
        y = rand() * shore;
      ctx.globalAlpha = rand() * 0.8 * (1 - y / shore);
      circle(x, y, rand() * 0.85 + 0.2, 'white');
    }
    ctx.globalAlpha = 1;
    circle(sun, cy, r, gradient(0, cy - r, 0, cy + r, [c[4], c[3]]));
    for (let i = 0; i < 32; i++) {
      const x = (rand() * 0.6 + 0.41) * w,
        y = (rand() * 0.3 + 0.25) * h;
      const len = w * (0.024 + rand() * 0.16);
      ctx.globalAlpha = 0.06 + rand() * 0.18;
      poly(
        [
          [x, y],
          [x + len * 0.48, y - 1 - rand() * 2],
          [x + len * 0.7, y - 0.6],
          [x + len, y],
          [x + len * 0.6, y + 1]
        ],
        c[4]
      );
    }
    ctx.globalAlpha = 1;
    function fir(x, y, size, col) {
      const a = size * 0.145;
      ctx.fillStyle = col;
      ctx.fillRect(x - 0.012 * size, y - size, 0.024 * size, size * 1.05);
      for (let j = 0; j < 6; j++) {
        const t = (j + 2) / 7,
          py = y - size * (1 - 0.88 * t),
          d = a * t;
        poly(
          [
            [x, py - size * 0.32],
            [x - d, py + rand() * size * 0.04],
            [x, py - size * 0.044],
            [x + d, py + rand() * size * 0.04]
          ],
          col
        );
      }
    }
    function ridge(points, col, rough = 1, trees = 0, shade = null, floor = h) {
      const pts = [];
      function join(a, b, amp) {
        const size = b[0] - a[0];
        if (size < 2) {
          pts.push(a);
          return;
        }
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (rand() - 0.5) * amp];
        join(a, m, amp * 0.6);
        join(m, b, amp * 0.6);
      }
      const path = points.map(([x, y]) => [x * w, y * h]);
      for (let i = 1; i < path.length; i++) join(path[i - 1], path[i], rough * 16);
      pts.push(path.at(-1));
      poly([...pts, [path.at(-1)[0], floor], [path[0][0], floor]], col);
      if (shade) {
        for (let i = 1; i < pts.length - 1; i += 2) {
          const [x, y] = pts[i];
          const d = rand() * h * 0.17;
          if (pts[i + 1][1] > y) poly([[x, y], pts[i + 1], [x + d * 0.75, y + d]], shade);
        }
      }
      if (trees)
        for (const [x, y] of pts) if (rand() < 0.68) fir(x, y + 2, (0.1 + rand() ** 2) * trees * h, col);
    }
    ridge(
      [
        [0, 0.5],
        [0.36, 0.38],
        [0.5, 0.54],
        [0.56, 0.39],
        [0.59, 0.46],
        [0.64, 0.34],
        [0.72, 0.59],
        [0.78, 0.48],
        [0.8, 0.51],
        [0.87, 0.29],
        [0.95, 0.44],
        [1, 0.35]
      ],
      c[5],
      1.6,
      0,
      c[4] + '57'
    );
    ridge(
      [
        [0, 0.35],
        [0.37, 0.45],
        [0.47, 0.32],
        [0.57, 0.54],
        [0.62, 0.48],
        [0.71, 0.64],
        [0.8, 0.56],
        [0.85, 0.46],
        [0.9, 0.49],
        [0.98, 0.27],
        [1, 0.32]
      ],
      c[6],
      1.6,
      0,
      c[3] + '49'
    );
    ridge(
      [
        [0, 0.55],
        [0.45, 0.37],
        [0.49, 0.47],
        [0.58, 0.6],
        [0.62, 0.56],
        [0.72, 0.69],
        [0.85, 0.58],
        [0.95, 0.39],
        [1, 0.36]
      ],
      c[7],
      0.8,
      0.022
    );
    ridge(
      [
        [0, 0.33],
        [0.42, 0.45],
        [0.57, 0.65],
        [0.68, 0.71],
        [0.76, 0.735],
        [0.85, 0.65],
        [0.94, 0.59],
        [1, 0.45]
      ],
      c[8],
      0.55,
      0.047
    );
    ctx.fillStyle = gradient(0, shore, 0, h, [c[2], c[7], c[9]]);
    ctx.fillRect(0, shore, w, h - shore);
    for (let i = 0; i < 510; i++) {
      const x = sun + (rand() - 0.5) * w * (i % 2 ? 0.17 : 0.63),
        y = shore + rand() ** 1.65 * (h - shore);
      ctx.globalAlpha = (0.25 + rand() * 0.75) * (1 - (y - shore) / (h - shore));
      ctx.fillStyle = Math.abs(x - sun) < r * (0.12 + rand() * 0.88) ? c[4] : c[6];
      ctx.fillRect(x, y, rand() * 17 + 1, rand() * 1 + 0.25);
    }
    ctx.globalAlpha = 1;
    ridge(
      [
        [0, 0.44],
        [0.44, 0.56],
        [0.56, 0.7],
        [0.65, 0.79],
        [0.68, 0.81],
        [0.69, 0.814]
      ],
      c[9],
      0.45,
      0.06,
      null,
      h * 0.818
    );
    ridge(
      [
        [0.8, 0.764],
        [0.89, 0.7],
        [1, 0.49]
      ],
      c[9],
      0.45,
      0.065,
      null,
      h * 0.767
    );
    ridge(
      [
        [0, 0.6],
        [0.42, 0.67],
        [0.55, 0.8],
        [0.638, 0.97],
        [0.76, 1.03]
      ],
      c[10],
      0.6,
      0.11
    );
    ridge(
      [
        [0.765, 1.05],
        [0.85, 0.905],
        [0.947, 0.75],
        [1, 0.64]
      ],
      c[10],
      0.6,
      0.135
    );
    for (const [x, y, size] of [
      [0.429, 0.79, 0.36],
      [0.46, 0.84, 0.26],
      [0.504, 0.92, 0.38],
      [0.534, 0.95, 0.2],
      [0.9, 0.9, 0.21],
      [0.932, 0.84, 0.34],
      [0.955, 0.82, 0.28],
      [0.993, 0.85, 0.53]
    ])
      fir(w * x, h * y, h * size, c[10]);
    ctx.fillStyle = gradient(0.18 * w, 0, w * 0.675, 0, [
      c[11],
      c[11] + 'f6',
      c[11] + 'a8',
      c[11] + '38',
      c[11] + '00'
    ]);
    ctx.fillRect(0, 0, w, h);
    if (motion) buildFlakes();
  }
  function buildFlakes() {
    snow.width = W;
    snow.height = H;
    flakes = Array.from({ length: Math.round(((W * H) / 3400) * intensity) }, () => [
      rand() * W,
      rand() * H,
      0.6 + rand() * 1.35,
      rand() + 0.5
    ]);
  }
  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (now - previous < 33) return;
    const dt = Math.min(60, now - previous) / 33;
    previous = now;
    fx.clearRect(0, 0, W, H);
    fx.fillStyle = '#fff';
    for (const f of flakes) {
      f[0] = (f[0] + (0.4 * Math.sin(now / 1100 + f[3] * 8) + 0.17) * dt + W) % W;
      f[1] = (f[1] + f[3] * dt) % H;
      fx.globalAlpha = 0.26 * f[2];
      fx.beginPath();
      fx.arc(f[0], f[1], f[2], 0, Math.PI * 2);
      fx.fill();
    }
  }
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(paint, 55);
  }).observe(canvas);
  return (next, enabled, amount) => {
    if (next !== theme || !W || document.body.dataset.wallpaper !== lastArt) {
      lastArt = document.body.dataset.wallpaper;
      theme = next;
      paint();
    }
    if (amount !== intensity || motion !== enabled) {
      motion = enabled;
      intensity = amount;
      cancelAnimationFrame(frame);
      if (enabled) {
        buildFlakes();
        frame = requestAnimationFrame(animate);
      } else fx.clearRect(0, 0, W, H);
    }
  };
};
