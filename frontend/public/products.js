(() => {
  const root = document.querySelector('[data-products]');
  if (!root) return;
  const calc = root.querySelector('[data-food-calc]');
  if (calc) {
    const d = calc.dataset;
    const field = calc.querySelector('input');
    const choices = [...calc.querySelectorAll('button[data-amount]')];
    const swaps = [...root.querySelectorAll('[data-ratio]')];
    const values = [...calc.querySelectorAll('[data-val]')];
    const numbers = [d.energy, d.protein, d.fat, d.carbs].map(Number);
    const fmt = n => n.toLocaleString('ru-RU', {maximumFractionDigits: 2});
    const cost = v => {
      if (d.country === 'JP') {
        const yen = Math.round(v);
        return v > 0 && yen === 0 ? '< ' + d.currency + '1' : d.currency + yen.toLocaleString('ja-JP');
      }
      return (v > 0 && v < .01 ? '< 0,01' : fmt(v)) + ' ' + d.currency;
    };
    const quantity = (n, unit) => (n > 0 && n < .01 ? '< 0,01' : fmt(n)) + ' ' + unit;
    function recalc() {
      const raw = field.value.trim().replace(',', '.');
      const n = Number(raw);
      const valid = /^\d{1,6}(?:\.\d{1,2})?$/.test(raw) && n >= .01 && n <= 100000;
      field.setAttribute('aria-invalid', String(!valid));
      calc.querySelector('.food-err').hidden = valid;
      calc.querySelector('.food-valid').hidden = !valid;
      choices.forEach(btn => btn.setAttribute('aria-pressed',String(valid && n === Number(btn.dataset.amount))));
      for (const swap of swaps) {
        swap.hidden = !valid;
        if (valid) swap.textContent = quantity(n * Number(swap.dataset.ratio), swap.dataset.unit) + ' вместо ' + quantity(n,d.unit);
      }
      if (!valid) return;
      values.forEach((v,i) => {
        const x = numbers[i] * n / Number(d.base);
        v.textContent = x > 0 && x < .01 ? '< 0,01' : fmt(x);
      });
      calc.querySelector('[data-size]').textContent = quantity(n,d.unit);
      calc.querySelector('[data-spend]').textContent = '≈ ' + cost(n * d.price / d.pack);
      const packs = Math.ceil(n / Number(d.pack));
      const buy = calc.querySelector('.food-buy');
      buy.textContent = 'Целыми упаковками · ' + fmt(packs) + ' × ' + quantity(Number(d.pack),d.unit) + ' ≈ ' + cost(packs * d.price);
      buy.hidden = false;
    }
    field.addEventListener('input',recalc);
    for (const btn of choices) btn.onclick = () => {
      field.value = btn.dataset.amount.replace('.',',');
      recalc();
    };
    calc.querySelector('.food-input').hidden = false;
    recalc();
    return;
  }

  const search = root.querySelector('.foods-search');
  const input = search.querySelector('input');
  const nav = root.querySelector('.foods-filter');
  const reset = root.querySelector('[data-reset-food]');
  const count = root.querySelector('.foods-count');
  const filters = [...nav.querySelectorAll('[data-section]')];
  const twoColumns = matchMedia('(min-width:681px) and (max-width:920px)');
  const clean = s => s.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  const groups = [...root.querySelectorAll('[data-food-group]')].map(el => ({
    el, key: el.dataset.foodGroup, more: el.querySelector('[data-expand-food]'),
    rows: [...el.querySelectorAll('[data-food]')].map(a => ({a,full:a.hasAttribute('data-full'),text:clean(a.dataset.food)}))
  }));
  function filter() {
    const key = location.hash.slice(1);
    const section = filters.some(f => f.dataset.section === key) ? key : '';
    const words = clean(input.value).split(/ +/).filter(Boolean);
    let total = 0;
    for (const f of filters) f.setAttribute('aria-pressed',String(f.dataset.section === section));
    const selected = groups.find(g => g.key === section);
    const current = nav.querySelector('[aria-pressed=true]');
    if (current) {
      const delta = current.getBoundingClientRect().left - nav.getBoundingClientRect().left;
      if (delta < 0 || delta + current.offsetWidth > nav.clientWidth) nav.scrollLeft += delta - (nav.clientWidth - current.offsetWidth) / 2;
    }
    for (const group of groups) {
      const include = !selected || group === selected;
      const preview = !section && !words.length;
      let hits = 0;
      for (const row of group.rows) {
        const match = include && (section !== 'articles' || row.full) && words.every(w => row.text.includes(w));
        row.a.hidden = !match || (preview && hits >= (twoColumns.matches ? 4 : 3));
        if (match) hits++;
      }
      total += hits;
      group.el.hidden = !hits;
      group.more.hidden = !preview || hits <= 4;
    }
    count.hidden = !words.length && !section;
    count.textContent = total ? 'Найдено продуктов · ' + total : 'Таких продуктов не нашлось. Проверьте название или выберите другую категорию.';
    reset.hidden = total !== 0;
  }
  function change(key) {
    if (location.hash.slice(1) !== key) history.pushState(null,'',location.pathname + location.search + (key ? '#' + key : ''));
    filter();
  }
  for (const btn of filters) btn.onclick = () => {
    change(btn.dataset.section);
  };
  for (const g of groups) g.more.onclick = () => {
    change(g.key);
    g.el.querySelector('h2').focus({preventScroll:true});
    nav.scrollIntoView({block:'start'});
  };
  reset.onclick = () => { input.value = ''; change(''); input.focus(); };
  input.addEventListener('input',filter);
  twoColumns.addEventListener('change',filter);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && root.querySelectorAll('[data-food]:not([hidden])').length === 1) root.querySelector('[data-food]:not([hidden])').click();
  });
  window.addEventListener('popstate',filter);
  window.addEventListener('pageshow',filter);
  search.hidden = nav.hidden = false;
  filter();
})();
