/* Motion: what the scroll moves. Only with html.m (always, unless ?motion=off); without it the page is
   complete as it is. A smoothed scroll position, --p from 0 to 1, is written on a few elements and the
   stylesheets turn it into movement. */
(() => {
  const html = document.documentElement;
  if (!html.classList.contains('m')) return;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // each entry: where it should be (from the scroll position) and what to do with the smoothed value
  const items = [],
    add = (target, apply) => items.push({ target, apply, cur: null, last: null });
  const setP = (el) => (p) => el.style.setProperty('--p', p.toFixed(4));
  const crossing = (el) => (h) => {
    const r = el.getBoundingClientRect();
    return clamp((h - r.top) / (h + r.height));
  };

  // hero: from the top of the page until the first sheet has covered it
  const hero = document.querySelector('.stage'),
    story = document.querySelector('.story');
  add(() => clamp(scrollY / (scrollY + story.getBoundingClientRect().top)), setP(hero));

  // story: each age as it crosses the screen
  const beats = [...story.querySelectorAll('.beats>li')];
  // each sentence is cut into words, so they can light up one after the other
  story.querySelectorAll('.say').forEach((el) => {
    el.innerHTML = el.textContent
      .trim()
      .split(/\s+/)
      .map((w, i) => `<span class="w" style="--w:${i}">${w}</span>`)
      .join(' ');
  });
  beats.forEach((li) => add(crossing(li), setP(li)));

  // A sea of lines moves behind the ages and gets rougher with every one of them; numerals and photos float
  // on it.
  const sea = story.querySelector('.sea'),
    ctx = sea.getContext('2d');
  let seaOn = false,
    seaRaf = 0,
    swell = 0,
    seaThen = 0;
  const wave = (x, k, t, a) =>
    a * (0.62 * Math.sin(x * 0.0052 + t * 0.9 + k * 0.7) + 0.38 * Math.sin(x * 0.0127 - t * 1.35 + k * 1.9));
  const drawSea = (now) => {
    seaRaf = 0;
    if (!seaOn) return;
    const t = now / 1000,
      dpr = Math.min(2, devicePixelRatio || 1),
      W = sea.clientWidth,
      H = sea.clientHeight;
    if (sea.width !== Math.round(W * dpr) || sea.height !== Math.round(H * dpr)) {
      sea.width = Math.round(W * dpr);
      sea.height = Math.round(H * dpr);
    }
    const reached = beats.reduce(
      (n, li) => n + clamp((H * 0.75 - li.getBoundingClientRect().top) / (H * 0.55)),
      0,
    );
    // the sea takes about a second to answer
    swell += (reached - swell) * (1 - Math.exp(-Math.min(400, now - seaThen || 16) / 420));
    seaThen = now;
    const A = (2 + swell * swell * 3.2) * (0.7 + 0.3 * clamp(W / 1200)),
      drift = scrollY * 0.003,
      N = 24;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    // far lines at the top, close together and faint
    for (let k = 0; k < N; k++) {
      const u = k / (N - 1),
        y0 = H * (0.05 + 0.95 * Math.pow(u, 1.6)),
        a = A * (0.25 + u * 0.95),
        stretch = 1.5 - u * 0.6;
      ctx.beginPath();
      for (let x = -12; x <= W + 12; x += 12) ctx.lineTo(x, y0 + wave(x * stretch, k, t + drift, a));
      ctx.strokeStyle = `rgba(169,194,214,${(0.06 + u * 0.26).toFixed(3)})`;
      ctx.stroke();
    }
    // whatever is afloat rides the same water
    beats.forEach((li, i) => {
      const r = li.getBoundingClientRect();
      if (r.bottom < -120 || r.top > H + 120) return;
      const scene = li.firstElementChild,
        x = r.left + r.width * 0.3,
        y = wave(x, i * 3, t, A * 0.8);
      scene.style.setProperty('--bob', y.toFixed(2) + 'px');
      let heel = (wave(x + 40, i * 3, t, A * 0.8) - wave(x - 40, i * 3, t, A * 0.8)) * 1.1;
      // one column: the heel eases off towards 7°, so no letter leaves the screen
      if (W <= 900) heel = 7 * Math.tanh(heel / 7);
      scene.style.setProperty('--heel', heel.toFixed(2) + 'deg');
      const fig = li.querySelector('figure');
      const fw = fig.clientWidth,
        fh = fig.clientHeight;
      let pts = '0 0,100% 0';
      for (let j = 14; j >= 0; j--)
        pts += `,${((j / 14) * 100).toFixed(1)}% ${(fh - 8 - A * 0.55 + wave(r.left + (fw * j) / 14, i * 3 + 1, t * 1.2, A * 0.55)).toFixed(1)}px`;
      fig.style.clipPath = `polygon(${pts})`;
    });
    seaRaf = requestAnimationFrame(drawSea);
  };
  new IntersectionObserver(([e]) => {
    seaOn = e.isIntersecting;
    if (seaOn && !seaRaf) seaRaf = requestAnimationFrame(drawSea);
  }).observe(story);

  // certificates: each row plays in as it comes up the screen and plays out when the visitor scrolls back up.
  // It leaves at a higher line than it enters, while there is still room to see it go; rows scrolled past at
  // the top stay as they are.
  const rows = [...document.querySelectorAll('.certs li')];
  rows.forEach((li) => li.classList.add('wait'));
  // the two lines: out, in
  ['-24%', '-14%'].forEach((line) => {
    const watch = new IntersectionObserver(
      (seen) => {
        const below = (e) => !e.isIntersecting && e.boundingClientRect.top > 0;
        // only the rows that are not there yet, one after the other
        const play = (list, gap, move) =>
          list
            .filter((e) => e.target.classList.contains('wait') !== below(e))
            .forEach((e, n) => {
              e.target.style.setProperty('--d', (n * gap).toFixed(2) + 's');
              move(e.target.classList);
            });
        play(
          seen.filter((e) => !below(e)),
          0.13,
          (c) => c.remove('wait', 'out'),
        );
        play(seen.filter(below).reverse(), 0.07, (c) => c.add('wait', 'out'));
      },
      { rootMargin: `0px 0px ${line} 0px` },
    );
    rows.forEach((li) => watch.observe(li));
  });

  // contact: the name is up when the page ends. css/contact.css does it alone where view timelines exist
  if (!CSS.supports('animation-timeline: view()')) {
    const evening = document.querySelector('.evening');
    add((h) => {
      const t = evening.getBoundingClientRect().top;
      return clamp((h - t) / (html.scrollHeight - scrollY - t || 1));
    }, setP(evening));
  }

  // the loop: it runs only while something is still catching up with the scroll
  let raf = 0,
    then = 0;
  const frame = (now) => {
    raf = 0;
    // ≈95 ms to catch up: wheel ticks become one movement
    // a row jumped over (link, End key) never crosses the observers' lines: it plays in as soon as it is above
    rows.forEach((li) => {
      if (li.classList.contains('wait') && li.getBoundingClientRect().bottom < 0) li.classList.remove('wait', 'out');
    });
    const h = innerHeight,
      k = 1 - Math.exp(-Math.min(250, now - then || 16) / 95);
    then = now;
    const targets = items.map((it) => it.target(h));
    let moving = false;
    items.forEach((it, i) => {
      const t = targets[i];
      if (it.cur === null) it.cur = t;
      if (Math.abs(t - it.cur) > 0.0005) {
        it.cur += (t - it.cur) * k;
        moving = true;
      } else it.cur = t;
      if (it.cur !== it.last) it.apply((it.last = it.cur));
    });
    if (moving) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick);
  kick();
})();
