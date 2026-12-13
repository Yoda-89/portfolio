/* Language. Both languages are in index.html: texts as data-l="en" / data-l="it" pairs (the stylesheet hides one),
   attributes in English with their Italian in data-alt-it, data-label-it and data-content-it.
   This flips <html lang>, those attributes and the EN / IT switch. */
(() => {
  const html = document.documentElement;
  const switches = [...document.querySelectorAll('[data-set-lang]')];
  // each entry: element, attribute, English, Italian
  const texts = ['alt', 'aria-label', 'content'].flatMap((name) => {
    const it = `data-${name.replace('aria-', '')}-it`;
    return [...document.querySelectorAll(`[${it}]`)].map((el) => [
      el,
      name,
      el.getAttribute(name),
      el.getAttribute(it),
    ]);
  });

  const setLang = (lang) => {
    html.lang = lang;
    texts.forEach(([el, name, en, it]) => el.setAttribute(name, lang === 'it' ? it : en));
    switches.forEach((a) =>
      a.dataset.setLang === lang ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
    );
  };

  setLang(html.lang === 'it' ? 'it' : 'en');
  switches.forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const lang = a.dataset.setLang;
      setLang(lang);
      history.replaceState(null, '', (lang === 'it' ? '?lang=it' : location.pathname) + location.hash);
      dispatchEvent(new Event('langset')); // the labels have a new width: navigation.js fits the glass to them
    }),
  );
})();
