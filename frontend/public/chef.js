(() => {
  const page = document.querySelector('[data-chef]');
  if (!page) return;

  const key = (window.racionVK?.storagePrefix || '') + 'racion.chef.' + page.dataset.chef;
  const lists = [...page.querySelectorAll('[data-track]')];
  const checks = [...page.querySelectorAll('input[type=checkbox]')];
  const reset = page.querySelector('.chef__reset');
  const label = input => input.nextElementSibling.textContent;
  // Match by text so edits to a recipe cannot shift earlier marks to another step.
  try {
    const saved = new Set(JSON.parse(localStorage.getItem(key)));
    checks.forEach(input => { input.checked = saved.has(label(input)); });
  } catch {}

  function showCounts() {
    for (const list of lists) {
      const completed = list.querySelectorAll(':checked').length;
      const count = page.querySelector('[data-count="' + list.dataset.track + '"]');
      count.textContent = completed + ' / ' + list.children.length;
    }
    reset.hidden = !checks.some(input => input.checked);
  }
  function save() {
    showCounts();
    const marked = checks.filter(input => input.checked).map(label);
    try {
      if (marked.length) localStorage.setItem(key, JSON.stringify(marked));
      else localStorage.removeItem(key);
    } catch {}
  }
  showCounts();
  page.addEventListener('change', save);
  reset.addEventListener('click', () => {
    checks.forEach(input => { input.checked = false; });
    save();
  });

  const copy = page.querySelector('.chef__copy');
  const notice = page.querySelector('.chef__notice');
  const products = [...page.querySelectorAll('[data-track="products"] input')];
  copy.hidden = false;
  function updateCopy() {
    copy.textContent = products.some(input => input.checked) ?
      'Скопировать оставшиеся' : 'Скопировать список';
    copy.disabled = products.every(input => input.checked);
    if (copy.disabled) copy.textContent = 'Всё под рукой';
    notice.textContent = '';
  }
  updateCopy();
  page.addEventListener('change', updateCopy);
  reset.addEventListener('click', updateCopy);
  copy.addEventListener('click', async () => {
    const todo = products.filter(input => !input.checked).map(label).join('\n');
    try {
      await navigator.clipboard.writeText(todo);
      notice.textContent = 'Список скопирован';
    } catch {
      const field = document.createElement('textarea');
      field.readOnly = true;
      field.setAttribute('aria-label', 'Скопируй список вручную');
      field.value = todo;
      notice.textContent = 'Скопируй выделенный текст';
      notice.append(field);
      field.select();
    }
  });
})();
