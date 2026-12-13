/* Gallery: the photos as islands on a nautical chart (see css/gallery.css). The chart is drawn around them as
   they lie, so it follows them when they are moved. */
(() => {
  const motion = document.documentElement.classList.contains('m');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
    lerp = (a, b, t) => a + (b - a) * t;
  const shots = document.querySelector('.shots'),
    [map, roll, chart, neat] = ['.map', '.roll', 'canvas', '.neat'].map((s) => shots.querySelector(s));
  const items = [...roll.children],
    ctx = chart.getContext('2d');

  // DEPTHS: how far from a photo each line runs, in px (the first is the coast); METRES: the depth it stands
  // for
  const DEPTHS = [12, 30, 54, 88, 134, 194, 268],
    METRES = [0, 2, 5, 10, 20, 30, 50];
  // the border, for a wide screen and for a phone, in px outwards from the window: rings are lines right
  // round; the rail is one that stops at the corners; zebra is the row of dark and light minutes; ticks stand
  // at every fraction of a minute; label is where the figures stand
  // prettier-ignore
  const BORDER = [
    { rings: [[0, 1], [10, 11], [24, 26]], rail: [5, 6], zebra: [6, 10], ticks: [1, 5], label: 17.5 },
    { rings: [[0, 1], [4, 5], [19, 20]], zebra: [1, 4], label: 12 },
  ];
  // the window of the chart: width, height, distance from the edge of the sheet
  let W = 0,
    H = 0,
    B = 0;

  /* ── the border ── the sea off Jesolo. The window holds a whole number of minutes each way, so every scale
     starts and ends exactly at a corner; at this latitude a minute of latitude is 1.43 times as long as one
     of longitude, as on a real (Mercator) sheet. The corner squares stay empty. */
  // minutes: the middle meridian, and the parallel along the top
  const LON = 12 * 60 + 39,
    LAT = 45 * 60 + 36;
  const border = () => {
    const small = innerWidth <= 600,
      D = BORDER[small ? 1 : 0],
      L = B,
      T = B,
      R = B + W,
      U = B + H;
    const nx = Math.round(W / (small ? 22 : 40)),
      sx = W / nx,
      ny = Math.round(H / (sx / Math.cos((45.5 * Math.PI) / 180))),
      sy = H / ny,
      part = small ? 2 : 5;
    const west = LON - Math.floor(nx / 2);
    // a block on a side (0 top, 1 right, 2 bottom, 3 left): from a to b along it, from u to v outwards
    const block = (s, a, b, u, v) =>
      s === 0
        ? `M${a} ${T - v}H${b}V${T - u}H${a}Z`
        : s === 1
          ? `M${R + u} ${a}H${R + v}V${b}H${R + u}Z`
          : s === 2
            ? `M${a} ${U + u}H${b}V${U + v}H${a}Z`
            : `M${L - v} ${a}H${L - u}V${b}H${L - v}Z`;
    const ring = (u, v) => [v, u].map((d) => `M${L - d} ${T - d}H${R + d}V${U + d}H${L - d}Z`).join('');
    let marks = '',
      text = '';
    for (const s of [0, 1, 2, 3]) {
      const flat = s % 2 === 0,
        n = flat ? nx : ny,
        step = flat ? sx : sy,
        from = B,
        to = flat ? R : U;
      const at = (i) => Math.round(from + i * step),
        minute = (i) => (flat ? west + i : LAT - i);
      // the first and the last mark continue the window's own edge, so that they close the corner square
      // without crossing anything
      const line = (pos, u, v) => {
        const a = pos <= from ? from - 1 : pos >= to - 0.01 ? to : Math.round(pos);
        marks += block(s, a, a + 1, u, v);
      };
      if (D.rail) marks += block(s, from - 1, to + 1, ...D.rail);
      const [u, v] = D.zebra;
      for (let i = 0; i < n; i++)
        if (Math.abs(minute(i) - (flat ? 0 : 1)) % 2 === 0) marks += block(s, at(i), at(i + 1), u, v);
      // the scale is closed at both ends
      line(from, u, v);
      line(to, u, v);
      if (D.ticks) for (let i = 0; i <= n * part; i++) line(from + (i * step) / part, ...D.ticks);
      for (let i = 0; i <= n; i++) {
        const m = minute(i),
          c = from + i * step;
        if (m % 5 || c - from < 34 || to - c < 34) continue;
        const [x, y, turn] =
          s === 0
            ? [c, T - D.label, 0]
            : s === 1
              ? [R + D.label, c, 90]
              : s === 2
                ? [c, U + D.label, 0]
                : [L - D.label, c, -90];
        text += `<text transform="translate(${x.toFixed(1)} ${y})${turn ? ` rotate(${turn})` : ''}" dy=".35em">${Math.floor(m / 60)}°${String(m % 60).padStart(2, '0')}′${flat ? 'E' : 'N'}</text>`;
      }
    }
    neat.innerHTML = `<path fill-rule="evenodd" d="${D.rings.map((r) => ring(...r)).join('')}"/><path d="${marks}"/>${text}`;
  };

  /* ── the sea floor ── for every point of a grid: the distance from the nearest photo, softened where two
     are close so that their lines merge, and roughened a little more the further out it is. Each depth line
     joins the points of one distance. */
  // marching squares: for each of the 16 cases the edges the line goes between (0 top, 1 right, 2 bottom, 3
  // left), shallow side always on the right
  // prettier-ignore
  const CASES = [
    [], [3, 2], [2, 1], [3, 1], [1, 0], [3, 2, 1, 0], [2, 0], [3, 0],
    [0, 3], [0, 2], [0, 3, 2, 1], [0, 1], [1, 3], [1, 2], [2, 3], [],
  ];
  // the grid: depths, links between edges, columns, rows, px per cell
  let field,
    next,
    nx = 0,
    ny = 0,
    CELL = 12;
  // the scale of DEPTHS on this screen, and whether the grid must be worked out again
  let q = 1,
    shore = 0,
    stale = true;
  const floor = () => {
    stale = false;
    // on a phone the islands are closer together, and so are the lines
    q = W > 600 ? 1 : 0.5;
    shore = W > 600 ? 0 : 4;
    CELL = W > 600 ? 11 : 7;
    // two cells more on every side, so that every line closes outside the window
    const a = Math.ceil(W / CELL) + 5,
      b = Math.ceil(H / CELL) + 5;
    if (a !== nx || b !== ny) {
      nx = a;
      ny = b;
      field = new Float32Array(nx * ny);
      next = new Int32Array(2 * nx * ny);
    }
    const ox = roll.offsetLeft - B,
      oy = roll.offsetTop - B,
      R = 22;
    // how softly two photos' lines merge: little at the coast, a lot offshore
    const NEAR = 17 * q,
      FAR = 46 * q + 2 * shore;
    const isles = items.map((li) => {
      const st = getComputedStyle(li),
        t = li.classList.contains('held') ? 0 : (st.getPropertyValue('--a') * Math.PI) / 180;
      return {
        x: ox + li.offsetLeft + li.offsetWidth / 2 + li.dx,
        y: oy + li.offsetTop + li.offsetHeight / 2 + li.dy,
        w: li.offsetWidth / 2 - R,
        h: li.offsetHeight / 2 - R,
        c: Math.cos(t),
        s: Math.sin(t),
      };
    });
    for (let j = 0, n = 0; j < ny; j++)
      for (let i = 0; i < nx; i++, n++) {
        if (!i || !j || i === nx - 1 || j === ny - 1) {
          field[n] = 1e4;
          continue;
        }
        const x = (i - 2) * CELL,
          y = (j - 2) * CELL;
        let sum = 0,
          wide = 0;
        for (const o of isles) {
          const dx = x - o.x,
            dy = y - o.y,
            qx = Math.abs(dx * o.c + dy * o.s) - o.w,
            qy = Math.abs(dy * o.c - dx * o.s) - o.h;
          const r = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R;
          sum += Math.exp(-r / NEAR);
          wide += Math.exp(-r / FAR);
        }
        const coast = sum > 1e-30 ? -NEAR * Math.log(sum) : 2e3,
          t = clamp((coast / q - 12) / 44),
          d = lerp(coast, wide > 1e-30 ? -FAR * Math.log(wide) + 16 * q : 2e3, t * t * (3 - 2 * t));
        const rough =
          Math.sin(x * 0.011 + 1.3 + y * 0.004) * Math.cos(y * 0.013 - x * 0.003) * 0.5 +
          Math.sin(x * 0.023 - y * 0.017) * 0.3 +
          Math.sin(y * 0.031 + x * 0.009) * 0.2;
        field[n] = d + rough * clamp(d, 0, 170) * 0.34;
      }
  };
  const reach = (d) => d * q + shore; // a depth of the list, in px on this screen
  // every closed line at one depth, as lists of points
  const contour = (lv) => {
    // where the line crosses an edge of the grid
    const px = (e) => {
      const n = e >> 1,
        i = n % nx,
        j = (n - i) / nx,
        v = e & 1,
        a = field[n],
        t = (lv - a) / (field[v ? n + nx : n + 1] - a);
      return [(i - 2 + (v ? 0 : t)) * CELL, (j - 2 + (v ? t : 0)) * CELL];
    };
    const starts = [],
      loops = [];
    next.fill(-1);
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const n = j * nx + i,
          c =
            CASES[
              (field[n] < lv) * 8 +
                (field[n + 1] < lv) * 4 +
                (field[n + nx + 1] < lv) * 2 +
                (field[n + nx] < lv)
            ];
        for (let k = 0; k < c.length; k += 2) {
          const id = (side) =>
            side === 0 ? 2 * n : side === 1 ? 2 * (n + 1) + 1 : side === 2 ? 2 * (n + nx) : 2 * n + 1;
          next[id(c[k])] = id(c[k + 1]);
          starts.push(id(c[k]));
        }
      }
    for (const first of starts) {
      if (next[first] < 0) continue;
      const pts = [];
      for (let e = first; next[e] >= 0;) {
        const to = next[e];
        pts.push(px(e));
        next[e] = -1;
        e = to;
      }
      if (pts.length > 3) loops.push(pts);
    }
    return loops;
  };
  // the line runs through the middle of its steps
  const trace = (loops) => {
    const path = new Path2D();
    for (const pts of loops) {
      const N = pts.length,
        mid = (i) => {
          const a = pts[i % N],
            b = pts[(i + 1) % N];
          return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        };
      path.moveTo(...mid(0));
      for (let i = 1; i <= N; i++) path.quadraticCurveTo(...pts[i % N], ...mid(i));
      path.closePath();
    }
    return path;
  };
  const out = (t) => 1 - Math.pow(1 - clamp(t), 3);

  /* the lines open out from the coast, and then the soundings come up between them */
  const draw = (e) => {
    const open = 0.1 + 0.9 * out((e - 0.08) / 0.72),
      lv = DEPTHS.map((d) => reach(d) * open),
      tint = { 0: '#fbefd0', 1: '#c6dfec', 3: '#e2eff5' };
    for (let k = lv.length - 1; k >= 0; k--) {
      const path = trace(contour(lv[k]));
      if (tint[k]) {
        ctx.fillStyle = tint[k];
        ctx.fill(path);
      }
      ctx.strokeStyle = k ? `rgba(24,84,126,${(0.6 - k * 0.055).toFixed(3)})` : '#39556c';
      ctx.lineWidth = k === 3 ? 1.5 : k ? 0.9 : 1.2;
      ctx.stroke(path);
    }
    const shown = clamp((e - 0.72) / 0.22);
    if (!shown) return;
    // soundings: the depth at that very point, read between the two lines it stands between. Tenths hang
    // below the line, as on a chart
    const small = W <= 600,
      gx = small ? 34 : 56,
      gy = small ? 32 : 46,
      size = small ? 9 : 10.5;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    for (let j = 0; j * gy < H; j++)
      for (let i = 0; i * gx < W; i++) {
        const x = (i + 0.5 + Math.sin(i * 12.9 + j * 78.2) * 0.3) * gx,
          y = (j + 0.5 + Math.sin(i * 39.3 + j * 11.1) * 0.3) * gy;
        if (x < 16 || y < 18 || x > W - 24 || y > H - 14) continue;
        const u = x / CELL + 2,
          v = y / CELL + 2,
          a = Math.floor(u),
          b = Math.floor(v),
          n = b * nx + a;
        const d = lerp(
            lerp(field[n], field[n + 1], u - a),
            lerp(field[n + nx], field[n + nx + 1], u - a),
            v - b,
          ),
          deep = (d - shore) / q;
        let k = 0;
        while (k < 6 && DEPTHS[k + 1] < deep) k++;
        const near = Math.min(...DEPTHS.map((l) => Math.abs(l - deep))) * q,
          clear = clamp((near - (small ? 6 : 8)) / 2);
        if (deep < DEPTHS[0] || !clear) continue;
        const m =
            k < 6
              ? lerp(METRES[k], METRES[k + 1], (deep - DEPTHS[k]) / (DEPTHS[k + 1] - DEPTHS[k]))
              : 50 + (deep - 268) * 0.16,
          whole = Math.floor(m),
          tenth = Math.floor((m - whole) * 10);
        ctx.fillStyle = `rgba(40,80,110,${(0.82 * shown * clear).toFixed(3)})`;
        ctx.font = `500 ${size}px Archivo`;
        const w = ctx.measureText(whole).width,
          sub = m < 21 && tenth;
        ctx.fillText(whole, x - w / 2, y + 4);
        if (sub) {
          ctx.font = `500 ${size * 0.72}px Archivo`;
          ctx.fillText(tenth, x + w / 2 + 0.5, y + 6.5);
        }
      }
  };

  /* how far the chart has come up the screen, 0 to 1, followed with a little delay */
  let p = null,
    raf = 0,
    then = 0,
    drawn = false;
  const frame = (now) => {
    raf = 0;
    const t = motion ? clamp((innerHeight - roll.getBoundingClientRect().top) / innerHeight) : 1,
      k = 1 - Math.exp(-Math.min(250, now - then || 16) / 95),
      was = p;
    then = now;
    if (p === null || Math.abs(t - p) < 0.0002) p = t;
    else {
      p += (t - p) * k;
      raf = requestAnimationFrame(frame);
    }
    if ((p === was && drawn) || !W) return;
    drawn = true;
    if (stale) floor();
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (chart.width !== Math.round(W * dpr) || chart.height !== Math.round(H * dpr)) {
      chart.width = Math.round(W * dpr);
      chart.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = ctx.lineCap = 'round';
    draw(p);
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const redraw = () => {
    stale = true;
    drawn = false;
    kick();
  };

  /* moving a photo (mouse and pen; on a touch screen the finger scrolls the page). Let go in movement, it
     glides to a stop. It never reaches the border */
  let top = 1,
    moved = false;
  const put = (li, x, y) => {
    const pad = 20,
      l = B + pad - roll.offsetLeft - li.offsetLeft,
      t = B + pad - roll.offsetTop - li.offsetTop;
    li.dx = clamp(x, l, l + W - 2 * pad - li.offsetWidth);
    li.dy = clamp(y, t, t + H - 2 * pad - li.offsetHeight);
    li.style.setProperty('--dx', li.dx.toFixed(1) + 'px');
    li.style.setProperty('--dy', li.dy.toFixed(1) + 'px');
    redraw();
  };
  const measure = () => {
    B = chart.offsetLeft;
    W = chart.clientWidth;
    H = chart.clientHeight;
    if (!W) return;
    items.forEach((li) => {
      if (li.dx || li.dy) put(li, li.dx, li.dy);
    });
    border();
    redraw();
  };
  items.forEach((li) => {
    li.dx = li.dy = 0;
    let from = null,
      vx = 0,
      vy = 0,
      t0 = 0,
      glide = 0;
    li.addEventListener('dragstart', (e) => e.preventDefault());
    li.addEventListener('pointerdown', (e) => {
      moved = false;
      if (e.pointerType === 'touch' || e.button) return;
      cancelAnimationFrame(glide);
      from = [e.clientX - li.dx, e.clientY - li.dy, e.clientX, e.clientY];
      vx = vy = 0;
      t0 = e.timeStamp;
    });
    // heard on the whole window: a quick hand leaves the photo before the first movement is reported
    addEventListener('pointermove', (e) => {
      if (!from) return;
      if (!moved) {
        if (Math.hypot(e.clientX - from[2], e.clientY - from[3]) < 5) return;
        moved = true;
        li.setPointerCapture(e.pointerId);
        li.classList.add('held');
        li.style.zIndex = ++top;
      }
      const x = li.dx,
        y = li.dy,
        dt = Math.max(4, e.timeStamp - t0);
      t0 = e.timeStamp;
      put(li, e.clientX - from[0], e.clientY - from[1]);
      vx += ((li.dx - x) / dt - vx) * 0.4;
      vy += ((li.dy - y) / dt - vy) * 0.4;
    });
    const drop = (e) => {
      if (!from) return;
      from = null;
      if (!moved) return;
      li.classList.remove('held');
      redraw();
      if (!motion || e.timeStamp - t0 > 60) return;
      // a flick sends it a hand's breadth, not across the chart
      const fast = Math.hypot(vx, vy) / 1.3;
      if (fast > 1) {
        vx /= fast;
        vy /= fast;
      }
      let last = performance.now();
      const go = (now) => {
        const dt = Math.min(40, now - last);
        last = now;
        put(li, li.dx + vx * dt, li.dy + vy * dt);
        const f = Math.exp(-dt / 190);
        vx *= f;
        vy *= f;
        if (Math.hypot(vx, vy) > 0.015) glide = requestAnimationFrame(go);
      };
      glide = requestAnimationFrame(go);
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    // the click that ends a drag does not open the photo: lightbox.js skips a click already taken
    li.addEventListener(
      'click',
      (e) => {
        if (moved) {
          moved = false;
          e.preventDefault();
        }
      },
      true,
    );
  });

  addEventListener('scroll', kick, { passive: true });
  new ResizeObserver(measure).observe(map);
  if (document.fonts) document.fonts.ready.then(measure);
})();
