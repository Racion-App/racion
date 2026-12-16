(function () {
  'use strict';
  const converter = document.querySelector('[data-conversion]');
  if (converter) {
    const field = converter.querySelector('input'), output = converter.querySelector('output');
    const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
    function update() {
      const raw = field.value.trim().replace(',', '.');
      const value = Number(raw);
      const whole = converter.hasAttribute('data-whole');
      const valid = /^\d{1,6}(\.\d{1,2})?$/.test(raw) && value > 0 && (!whole || Number.isInteger(value));
      field.setAttribute('aria-invalid', String(!valid));
      output.textContent = valid ? '≈ ' + format.format(value * Number(converter.dataset.ratio)) + ' ' + converter.dataset.unit
        : whole ? 'Укажите целое число больше нуля' : 'Укажите количество больше нуля';
    }
    field.addEventListener('input', update);
    converter.hidden = false;
    update();
  }
  const search = document.querySelector('[data-article-search]');
  if (search) {
    const field = search.querySelector('input');
    const norm = s => s.toLowerCase().replace(/ё/g, 'е').trim();
    field.addEventListener('input', () => {
      const query = norm(field.value).split(/\s+/).map(w => w.length > 3 ? w.replace(/[уыаеои]$/, '') : w);
      let shown = 0;
      document.querySelectorAll('[data-article-group]').forEach(group => {
        let any = false;
        group.querySelectorAll('[data-article]').forEach(a => {
          a.hidden = !query.every(q => norm(a.dataset.article).includes(q));
          if (!a.hidden) { any = true; shown++; }
        });
        group.hidden = !any;
      });
      search.querySelector('p').hidden = Boolean(shown);
      document.querySelector('.kitchen-index nav').hidden = Boolean(field.value.trim());
    });
    search.hidden = false;
  }

  const root = document.querySelector('[data-assistant]');
  if (!root) return;
  const $ = sel => root.querySelector(sel);
  const thread = $('[data-thread]'), intro = $('[data-intro]'), form = $('[data-ask]');
  const question = $('textarea'), send = $('button[type=submit]'), reset = $('[data-reset-chat]');
  const progress = $('[data-progress]'), stop = $('[data-stop]'), note = $('[data-context-note]');
  const choices = root.querySelectorAll('input[type=checkbox]');
  const selected = $('[data-dish]')?.dataset.dish;
  let history = [], ids = [], pending;
  function element(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  }
  function basket() {
    try {
      const data = JSON.parse(localStorage.getItem('racion.table') || '[]');
      return data.slice(0,30).filter(x => typeof x.id === 'string').map(x => ({
        recipeId: x.id, servings: Number.isInteger(x.servings) ? x.servings : 0
      }));
    } catch { return []; }
  }
  function wait(busy) {
    progress.hidden = !busy;
    stop.hidden = !busy;
    send.disabled = busy;
    question.readOnly = busy;
    choices.forEach(el => { el.disabled = busy; });
  }
  function startOver() {
    pending?.abort();
    pending = null;
    history = [];
    ids = [];
    wait(false);
    question.value = '';
    thread.replaceChildren();
    intro.hidden = false;
    reset.hidden = true;
    note.hidden = true;
    question.focus();
  }
  reset.onclick = () => { choices.forEach(el => { el.checked=false; }); startOver(); };
  choices.forEach(el => {
    el.checked = false;
    el.onchange = () => { if (thread.childElementCount) startOver(); };
  });
  stop.onclick = () => pending?.abort();
  root.querySelectorAll('.kitchen-prompts button').forEach(button => {
    button.onclick = () => { question.value = button.textContent.trim(); question.focus(); };
  });
  function addRecipe(parent, dish) {
    const box = element(parent, 'div', '', 'kitchen-card');
    const link = element(box, 'a');
    link.href = '/recipe/' + encodeURIComponent(dish.id);
    if (dish.image && dish.image.startsWith('/images/')) {
      const img = element(link, 'img');
      img.alt = '';
      img.src = dish.image;
    }
    const body = element(link, 'span');
    element(body, 'b', dish.title);
    element(body, 'small', [dish.minutes+' мин',dish.kcal+' ккал',dish.protein+' г белка',dish.cost].filter(Boolean).join(' · '));
    const on = basket().some(x => x.recipeId === dish.id);
    const button = element(box, 'button', '', 'chip chip--sm'+(on?' is-on':''));
    button.type = 'button';
    button.setAttribute('aria-pressed',String(on));
    Object.assign(button.dataset, {tableAdd:dish.id,lAdd:'+ В стол',lAdded:'В столе'});
    element(button,'span',on?'В столе':'+ В стол').dataset.tableLabel='';
  }
  function render(reply,original) {
    const block=element(thread,'div','','kitchen-response');
    element(block,'small',reply.source==='gigachat'?'GigaChat 4':reply.source==='error'?'Помощник':'Поиск «Рациона»','kitchen-source');
    element(block,'p',reply.reply);
    if(reply.warning) element(block,'p',reply.warning,'kitchen-hint');
    if (reply.days?.length) {
      const plan=element(block,'details');
      element(plan,'summary','Черновик меню на неделю');
      reply.days.forEach((names,i) => {
        if (names?.length) element(plan,'p','День '+(i+1)+' · '+names.join(', '));
      });
      plan.open=true;
    }
    (reply.cards||[]).forEach(d => addRecipe(block,d));
    if (reply.shopping?.items?.length) {
      const list=element(block,'details');
      const s=reply.shopping;
      element(list,'summary','Купить на '+s.people+' чел. · ≈ '+s.total);
      const table=element(list,'table');
      for(const row of s.items){
        const tr=element(table,'tr');
        element(tr,'th',row.product).scope='row';
        element(tr,'td',row.quantity);
        element(tr,'td',row.cost);
      }
      element(list,'small','С учётом упаковок, без обычных домашних запасов. Цены примерные.');
      list.open=!reply.days;
    }
    if (reply.links?.length) {
      const links=element(block,'div','','kitchen-links');
      for(const link of reply.links) {
        if (/^\/(?!\/)/.test(link.Href)) element(links,'a',link.Label).href=link.Href;
      }
    }
    if(reply.source!=='gigachat'){
      const retry=element(block,'button','Повторить запрос','kitchen-reset');
      retry.type='button';
      retry.onclick=()=>{if(!pending){question.value=original;form.requestSubmit();}};
    }
    block.scrollIntoView({block:'nearest'});
  }
  question.onkeydown=e=>{
    if(e.key==='Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer:coarse)').matches){
      e.preventDefault();form.requestSubmit();
    }
  };
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const message = question.value.trim();
    if (!message || pending) return;
    const controller = new AbortController();
    pending = controller;
    const timeout=setTimeout(()=>controller.abort(),33000);
    wait(true);
    intro.hidden=true;
    reset.hidden=false;
    note.hidden=false;
    question.value='';
    element(thread,'p',message,'kitchen-user');
    form.scrollIntoView({block:'nearest'});
    try {
      const data={message,history,recipes:[...new Set([selected,...ids].filter(Boolean))].slice(0,12),
        favorites:Boolean($('[data-use-favorites]')?.checked),week:Boolean($('[data-use-week]')?.checked),
        table:$('[data-use-table]').checked?basket():[]};
      const response=await fetch('/api/assistant?country='+encodeURIComponent(root.dataset.country),{
        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:controller.signal
      });
      const reply=await response.json();
      if (pending!==controller) return;
      if (!response.ok) {
        render({source:'error', reply:reply.error||'Не удалось получить ответ.'},message);
        return;
      }
      if(reply.source==='gigachat'){
        history.push({question:message.slice(0,800),answer:reply.reply.slice(0,1500)});
        history=history.slice(-10);
      }
      if(reply.cards?.length) ids=reply.cards.map(c=>c.id);
      render(reply,message);
    } catch {
      if(pending===controller)render({source:'error',reply:controller.signal.aborted?'Запрос остановлен.':'Нет ответа от сервера. Проверьте соединение.'},message);
    } finally {
      clearTimeout(timeout);
      if(pending===controller){pending=null;wait(false);}
    }
  });
  window.addEventListener('pagehide',()=>{choices.forEach(el=>{el.checked=false;});startOver();});
})();
