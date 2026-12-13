/* Lightbox: a photo of the gallery in full, with keyboard, buttons and swipe (see css/lightbox.css). */
(() => {
  const motion = document.documentElement.classList.contains('m');
  const links = [...document.querySelectorAll('.roll a')];
  const view = document.querySelector('.view'),
    big = view.querySelector('img'),
    cap = view.querySelector('figcaption'),
    count = view.querySelector('.n');
  let cur = 0;

  const fill = async (i) => {
    cur = (i + links.length) % links.length;
    const im = links[cur].querySelector('img'),
      src = links[cur].getAttribute('href'),
      pre = new Image();
    pre.src = src;
    await Promise.race([pre.decode().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
    if (src !== links[cur].getAttribute('href')) return; // another one was asked for in the meantime
    big.width = im.getAttribute('width');
    big.height = im.getAttribute('height');
    big.src = src;
    big.alt = im.alt;
    big.style.cssText = im.style.cssText;
    cap.innerHTML = links[cur].parentElement.querySelector('figcaption').innerHTML;
    count.textContent = `${cur + 1} / ${links.length}`;
  };
  // the tile and the large photo carry the same name in turn, so the browser moves one into the other
  const morph = async (tile, change) => {
    const r = tile.getBoundingClientRect();
    const seen = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    if (!document.startViewTransition || !motion || !seen) return change();
    const opening = !view.open,
      a = opening ? tile : big,
      b = opening ? big : tile;
    a.style.viewTransitionName = 'shot';
    const vt = document.startViewTransition(() => {
      a.style.viewTransitionName = '';
      change();
      b.style.viewTransitionName = 'shot';
    });
    await vt.finished.catch(() => {});
    b.style.viewTransitionName = '';
  };
  const close = () =>
    morph(links[cur], () => {
      view.close();
      links[cur].focus({ preventScroll: true });
    });
  links.forEach((a, i) =>
    a.addEventListener('click', async (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      await fill(i);
      morph(a, () => view.showModal());
    }),
  );
  view.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  view.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) b.dataset.go ? fill(cur + +b.dataset.go) : close();
    else if (e.target === view) close();
  });
  view.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) {
      e.preventDefault();
      fill(cur + d);
    }
  });
  let sx = null;
  view.addEventListener(
    'touchstart',
    (e) => {
      sx = e.touches.length === 1 ? e.touches[0].clientX : null;
    },
    { passive: true },
  );
  view.addEventListener('touchend', (e) => {
    if (sx === null) return;
    const d = e.changedTouches[0].clientX - sx;
    if (Math.abs(d) > 48) fill(cur + (d < 0 ? 1 : -1));
  });
})();
