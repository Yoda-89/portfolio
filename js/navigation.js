/* Navigation: the tone of each pill, the current section, and the liquid glass (see css/navigation.css). */
(() => {
  const html = document.documentElement;

  /* ── sections ── each pill takes the tone of what is behind it; on a phone the section bar appears after
     the hero */
  const nav = document.querySelector('.nav'),
    pills = [...nav.querySelectorAll('.pill')];
  const [hero, ...rest] = document.querySelectorAll('[data-tone]:not(.pill)');
  const links = [...nav.querySelectorAll('.links a')],
    marks = [...document.querySelectorAll('#story,#papers,#photos,#contact')];
  const last = (list, test) => {
    for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) return list[i];
  };

  /* ── liquid glass ── The lens moves as the reference does: an underdamped spring,
     first peak after 0.32 s with a 15 % overshoot (stiffness 130, damping 12, mass 1). */
  const GLASS = /\bChrome\/\d/.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#a)');
  const springy = html.classList.contains('m');
  let defs;
  if (GLASS) {
    html.classList.add('lg');
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.setAttribute('aria-hidden', 'true');
    defs.style.cssText = 'position:absolute;width:0;height:0';
    document.body.append(defs);
  }
  // The displacement map of a capsule of glass w × h. Inside a bezel b wide each pixel looks inwards, along
  // the normal of the nearest edge, by the most at the rim and by nothing where the bezel ends; the flat
  // middle is left alone, so text under it stays sharp. Red carries x and green carries y, 128 meaning "no
  // move".
  const glassMap = (w, h, b) => {
    const r = h / 2,
      c = document.createElement('canvas');
    // twice the size: a smoother bend on dense screens
    const W = (c.width = w * 2),
      H = (c.height = h * 2);
    const g = c.getContext('2d'),
      im = g.createImageData(W, H),
      px = im.data;
    for (let Y = 0, i = 0; Y < H; Y++)
      for (let X = 0; X < W; X++, i += 4) {
        const dx = (X + 0.5 - W / 2) / 2,
          dy = (Y + 0.5 - H / 2) / 2,
          qx = Math.abs(dx) - (w / 2 - r);
        // outward normal and depth inside the shape
        let nx = 0,
          ny = Math.sign(dy),
          depth = r - Math.abs(dy);
        if (qx > 0) {
          const l = Math.hypot(qx, dy) || 1;
          nx = (qx / l) * Math.sign(dx);
          ny = dy / l;
          depth = r - l;
        }
        const t = depth / b,
          m = t >= 0 && t < 1 ? (1 - t) * (1 - t) : 0;
        px[i] = 128 - nx * m * 127;
        px[i + 1] = 128 - ny * m * 127;
        px[i + 2] = 128;
        px[i + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    return c.toDataURL();
  };
  // one filter per piece of glass. Red, green and blue are bent by slightly different amounts: the thin
  // colour fringe glass has at its edge
  const glassFilter = (id) => {
    const pass = (k, ch, m) =>
      `<feDisplacementMap in="SourceGraphic" in2="map" data-k="${k}" xChannelSelector="R" yChannelSelector="G" result="d${ch}"/><feColorMatrix in="d${ch}" values="${m}" result="${ch}"/>`;
    defs.insertAdjacentHTML(
      'beforeend',
      `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage x="0" y="0" preserveAspectRatio="none" result="map"/>` +
        pass(1.08, 'r', '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0') +
        pass(1.04, 'g', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0') +
        pass(1, 'b', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0') +
        '<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/></filter>',
    );
    return defs.lastChild;
  };
  // fit a filter to its glass: bezel and bend are fractions of the height
  const fit = (f, w, h, bezel, bend) => {
    const img = f.firstChild;
    img.setAttribute('href', glassMap(w, h, h * bezel));
    img.setAttribute('width', w);
    img.setAttribute('height', h);
    f.querySelectorAll('feDisplacementMap').forEach((d) =>
      d.setAttribute('scale', (h * bend * 2 * d.dataset.k).toFixed(2)),
    );
  };
  const lenses = [...document.querySelectorAll('.pill')].map((pill, n) => {
    const el = document.createElement('span');
    el.className = 'lens';
    el.setAttribute('aria-hidden', 'true');
    pill.append(el);
    const L = {
      pill,
      el,
      item: null, // the link it rests on
      over: null, // the link under the pointer or the keyboard focus
      x: 0, // where it is, and how wide
      w: 0,
      vx: 0, // how fast each of the two changes
      vw: 0,
      tx: 0, // where it is going
      tw: 0,
      h: 0,
      pw: 0, // the size its pill's glass was made for
      ph: 0,
      lift: 0, // the moment it settles back into the bar
    };
    if (GLASS) {
      L.body = glassFilter('glass' + n);
      pill.style.setProperty('--glass', `blur(6px) saturate(1.8) url(#glass${n})`);
      L.filter = glassFilter('lens' + n);
      el.style.backdropFilter = `url(#lens${n})`;
    }
    // in the contact buttons the lens stays on the last one it was taken to
    const over = (a) => {
      if (a || !pill.matches('.acts')) L.over = a;
      aim();
    };
    pill.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'mouse') over(e.target.closest('a'));
    });
    pill.addEventListener('pointerleave', () => over(null));
    pill.addEventListener('focusin', (e) => {
      if (e.target.matches(':focus-visible')) over(e.target.closest('a'));
    });
    pill.addEventListener('focusout', () => over(null));
    return L;
  });
  const draw = (L) => {
    L.el.style.left = L.x.toFixed(2) + 'px';
    L.el.style.width = L.w.toFixed(2) + 'px';
    if (L.filter) L.filter.firstChild.setAttribute('width', L.w.toFixed(2));
  };
  let lraf = 0,
    lthen = 0;
  const spring = (now) => {
    lraf = 0;
    let live = false;
    const dt = Math.min(0.05, (now - lthen) / 1000 || 0.016);
    lthen = now;
    lenses.forEach((L) => {
      L.el.classList.toggle('lift', now < L.lift);
      if (!L.item || (L.x === L.tx && L.w === L.tw)) return;
      for (let left = dt; left > 0; left -= 1 / 240) {
        const d = Math.min(left, 1 / 240);
        L.vx += (130 * (L.tx - L.x) - 12 * L.vx) * d;
        L.x += L.vx * d;
        L.vw += (130 * (L.tw - L.w) - 16 * L.vw) * d;
        L.w += L.vw * d;
      }
      if (Math.abs(L.tx - L.x) + Math.abs(L.tw - L.w) + (Math.abs(L.vx) + Math.abs(L.vw)) / 60 < 0.05) {
        L.x = L.tx;
        L.w = L.tw;
        L.vx = L.vw = 0;
      } else live = true;
      draw(L);
    });
    if (live) lraf = requestAnimationFrame(spring);
  };
  // where each lens should be: on the item under the pointer or the keyboard focus, otherwise on the current
  // section or language (in the contact buttons, on the last one pointed at, and on WhatsApp to begin with)
  const aim = () =>
    lenses.forEach((L) => {
      const pw = L.pill.offsetWidth,
        ph = L.pill.offsetHeight;
      if (L.body && pw && (pw !== L.pw || ph !== L.ph)) fit(L.body, (L.pw = pw), (L.ph = ph), 0.45, 0.3);
      const item = L.over || L.pill.querySelector('a[aria-current],a[data-rest]');
      if (!item || !item.offsetWidth) {
        if (L.item) {
          L.item.classList.remove('lit');
          L.item = null;
          L.el.classList.remove('on', 'lift');
        }
        return;
      }
      const tx = item.offsetLeft,
        tw = item.offsetWidth,
        h = item.offsetHeight;
      if (item === L.item && tx === L.tx && tw === L.tw && h === L.h) return;
      if (L.filter && (tw !== L.tw || h !== L.h)) {
        // the bend stays in the item's padding, clear of its label
        const bezel = Math.min(0.32, parseFloat(getComputedStyle(item).paddingLeft) / h);
        fit(L.filter, tw, h, bezel, bezel * 0.62);
      }
      if (L.item) {
        L.item.classList.remove('lit');
        if (springy && item !== L.item) L.lift = performance.now() + 260; // it lifts only to travel
      }
      if (!L.item || !springy) {
        // and appears in place
        L.x = tx;
        L.w = tw;
        L.vx = L.vw = 0;
      }
      L.item = item;
      L.tx = tx;
      L.tw = tw;
      L.h = h;
      item.classList.add('lit');
      L.el.style.setProperty('--lh', h + 'px');
      L.el.classList.add('on');
      draw(L);
      if (!lraf) {
        lthen = performance.now();
        lraf = requestAnimationFrame(spring);
      }
    });

  // the section at this height of the screen
  const at = (y) =>
    last(rest, (s) => {
      const r = s.getBoundingClientRect();
      return r.top <= y && r.bottom > y;
    }) || hero;
  const tick = () => {
    pills.forEach((p) => {
      const r = p.getBoundingClientRect(),
        tone = at(r.top + r.height / 2).dataset.tone;
      if (p.dataset.tone !== tone) p.dataset.tone = tone;
    });
    nav.classList.toggle('past', rest[0].getBoundingClientRect().top < innerHeight * 0.4);
    const y = innerHeight * 0.45,
      cur = last(marks, (m) => m.getBoundingClientRect().top <= y);
    const on = cur && links.find((a) => a.hash === '#' + cur.id && a.offsetWidth);
    links.forEach((a) =>
      a === on ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'),
    );
    aim();
  };
  addEventListener('scroll', tick, { passive: true });
  addEventListener('resize', tick);
  addEventListener('langset', tick);
  tick();
  if (document.fonts) document.fonts.ready.then(tick);
})();
