// The links, expandable groups and catalogue search all work without this filter.
(() => {
  const finder = document.querySelector('.topic-finder');
  if (!finder) return;

  const input = finder.querySelector('input[type="search"]');
  const status = finder.querySelector('[role="status"]');
  const normalize = value => value.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]+/g, ' ').trim();
  const groups = Array.from(finder.querySelectorAll('.topic-group'), group => {
    const title = normalize(group.querySelector('summary span').textContent);
    return {
      group,
      count: group.querySelector('.topic-group__count'),
      links: Array.from(group.querySelectorAll('a:not(.topic-group__all)'), link => ({
        link, text: title + ' ' + normalize(link.textContent)
      }))
    };
  });

  input.setAttribute('aria-label', 'Поиск по темам и рецептам');
  let filtering = false;
  function filter() {
    // Let «курица» also match «из курицы» and «аэрогриль» match «в аэрогриле».
    const query = normalize(input.value);
    const terms = query ? query.split(' ').map(word =>
      word.length > 4 ? word.replace(/(ые|ая|ий|ый|ое|я|а|ы|и|ь)$/, '') : word
    ) : [];
    let total = 0;
    for (const item of groups) {
      const { group, count, links } = item;
      if (!filtering && query) item.wasOpen = group.open;
      let matches = 0;
      for (const { link, text } of links) {
        link.hidden = !terms.every(term => text.includes(term));
        if (!link.hidden) matches++;
      }
      total += matches;
      group.hidden = matches === 0;
      count.textContent = matches;
      if (query) group.open = matches > 0;
      else if (filtering) group.open = item.wasOpen;
    }
    filtering = Boolean(query);
    status.textContent = !query ? '' : total
      ? 'Найдено подборок — ' + total
      : 'Таких подборок пока нет. Попробуй другое слово или поищи в рецептах.';
  }
  input.addEventListener('input', filter);
  if (input.value) filter();
})();
