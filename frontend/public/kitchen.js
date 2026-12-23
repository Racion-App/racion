(function () {
  'use strict';
  const converter = document.querySelector('[data-conversion]');
  if (converter) {
    const field = converter.querySelector('input'), output = converter.querySelector('output');
    const flip = converter.querySelector('[data-flip]'), label = converter.querySelector('label span');
    const calc = converter.closest('section');
    const format = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
    const ratio = Number(converter.dataset.ratio), whole = converter.hasAttribute('data-whole');
    let reversed = false;
    function update() {
      const raw = field.value.trim().replace(',', '.');
      const value = Number(raw);
      const valid = /^\d{1,6}(\.\d{1,2})?$/.test(raw) && value > 0 && (!whole || Number.isInteger(value));
      const amount = reversed ? value / ratio : value * ratio;
      field.setAttribute('aria-invalid', String(!valid));
      output.textContent = valid ? '≈ ' + format.format(amount) + ' ' + (reversed ? converter.dataset.input : converter.dataset.unit)
        : whole ? 'Введите целое число больше нуля' : 'Введите число больше нуля';
      for (const el of converter.querySelectorAll('[data-amount]')) {
        el.setAttribute('aria-pressed',String(valid && Number(el.dataset.amount) === value));
      }
      for (const row of calc.querySelectorAll('[data-row]')) {
        row.classList.toggle('is-measure', valid && Math.abs(Number(row.dataset.row) - (reversed ? amount : value))<.01);
      }
    }
    if (flip) flip.onclick = () => {
      reversed = !reversed;
      label.textContent = reversed ? 'Сколько взять, г' : 'Сколько взять, мл';
      calc.querySelector('h2').textContent = reversed ? 'Перевести вес в объём' : 'Перевести объём в вес';
      converter.querySelectorAll('[data-amount]').forEach((el,i) => {
        el.dataset.amount=(reversed ? [10,25,50,100,150] : [5,15,200,240,250])[i];
        el.textContent = el.dataset.amount + (reversed ? ' г' : ' мл');
      });
      update();
    };
    converter.querySelectorAll('[data-amount]').forEach(el => {
      el.onclick=()=>{field.value=el.dataset.amount;update();};
    });
    field.addEventListener('input', update);
    converter.hidden = false;
    update();
  }

  for (const widget of document.querySelectorAll('[data-portions]')) {
    const less=widget.querySelector('[data-less]'),more=widget.querySelector('[data-more]');
    let count=2;
    function change(next) {
      count=Math.min(12, Math.max(1,next));
      widget.querySelector('output').textContent=String(count);
      widget.querySelector('[data-total]').textContent=widget.hasAttribute('data-jars')
        ? count+(count===1?' банка':count<5?' банки':' банок') : 'На '+count+' чел.';
      less.disabled=count===1;
      more.disabled=count===12;
      for(const td of widget.querySelectorAll('[data-qty]')) td.textContent=td.dataset.qty.split('|')[count-1];
    }
    less.onclick=()=>change(count-1);
    more.onclick=()=>change(count+1);
    widget.querySelector('.cook-count').hidden=false;
  }

  const timer = document.querySelector('.cook-timer');
  if (timer) {
    const duration=Number(timer.dataset.minutes)*60000;
    const time=timer.querySelector('time'), start=timer.querySelector('[data-start]'), done=timer.querySelector('[role=status]');
    let remaining=duration, end=0, ticker;
    function draw() {
      if (end) remaining=Math.max(0,end-Date.now());
      const seconds=Math.ceil(remaining/1000);
      time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      if(!remaining) pause();
      done.hidden=remaining>0;
    }
    function pause() {
      clearInterval(ticker);
      end=0;
      start.textContent=remaining>0 && remaining<duration?'Продолжить':'Запустить';
    }
    start.onclick=()=>{
      if(end){draw();pause();return;}
      if(!remaining)remaining=duration;
      end=Date.now()+remaining;
      start.textContent='Пауза';
      draw();
      ticker=setInterval(draw,500);
    };
    timer.querySelector('[data-zero]').onclick=()=>{remaining=duration;pause();draw();};
    timer.hidden=false;
  }

  const math=document.querySelector('[data-lesson-calc]');
  if(math) {
    const method=math.dataset.lessonCalc, inputs=Array.from(math.querySelectorAll('input'));
    const output=math.querySelector('output');
    const f=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
    const result=(factor,original)=>'Умножьте на '+f(factor)+'. Получится примерно '+f(factor*original)+' г.';
    function calculate() {
      const values=inputs.map(el=>{
        const raw=el.value.trim().replace(',','.');
        return /^\d{1,6}(?:\.\d{1,3})?$/.test(raw) ? Number(raw) : NaN;
      });
      const invalid=values.some((v,i)=>!Number.isFinite(v)||v<=0||v>100000 ||
        ((method==='pizza' && i===2 || method==='volume' && i===1) && !Number.isInteger(v)));
      if(invalid){output.textContent='Укажите положительные числа до 100 000. Количество порций и пицц должно быть целым.';return;}
      const [a,b,c,d]=values;
      switch(method) {
        case 'tray':output.textContent=result(4*b*c/(Math.PI*a*a),d);break;
        case 'circle':output.textContent=result((b/a)**2,c);break;
        case 'pizza': {
          const per=d*(b/a)**2;
          output.textContent='По '+f(per)+' г на каждую пиццу. Всего '+f(per*c)+' г теста.';
          break;
        }
        case 'half':output.textContent='Форма около '+f(a/Math.sqrt(2))+' см в диаметре. Возьмите '+f(b/2)+' г.';break;
        case 'spoons': {
          const rest=Math.round(a%5*100)/100;
          output.textContent='Столовых ложек по 15 мл — '+Math.floor(a/15)+', чайных по 5 мл — '+Math.floor(a%15/5)+'.'+(rest?' Ещё '+f(rest)+' мл отмерьте отдельно.':'');
          break;
        }
        case 'yield':output.textContent='Выход из 100 г — '+f(100*b/a)+' г. Понадобится примерно '+f(a*c/b)+' г сухого продукта.';break;
        case 'volume':output.textContent='Приготовьте '+f(a*b)+' мл супа. Для перемешивания оставьте в кастрюле свободное место.';break;
      }
    }
    math.addEventListener('input',calculate);
    math.querySelector('button').onclick=()=>{for(const el of inputs)el.value=el.defaultValue;calculate();};
    calculate();
    math.hidden=false;
  }

  const search = document.querySelector('[data-article-search]');
  if (search) {
    const input=search.querySelector('input'),filters=document.querySelectorAll('[data-kind]');
    const total=document.querySelector('[data-article-count]');
    const empty=document.querySelector('.cook-miss'),found=document.querySelector('.cook-found');
    const norm=s=>s.toLowerCase().replace(/ё/g,'е').trim();
    const groups=Array.from(document.querySelectorAll('[data-article-group]'),el=>({
      el,kind:el.dataset.articleGroup,more:el.querySelector('[data-show-group]'),
      articles:Array.from(el.querySelectorAll('[data-article]'),a=>({
        a,title:norm(a.querySelector('b').textContent),text:norm(a.dataset.article+' '+a.textContent)
      }))
    }));
    const compact=matchMedia('(max-width:920px)');
    let kind='';
    function filter() {
      const words=norm(input.value).match(/[а-яa-z0-9]+/g)||[];
      const terms=words.filter(w=>!/^(как|что|чем|или|для|из|на|по|в|с|и|без|ли|сделать|готовить|приготовить|сварить|варить|сколько|можно|нужно)$/.test(w));
      const query=(terms.length ? terms : words).map(w=>w.length>3?w.replace(/(ую|ой|ая|ые|ый|ое|ых|ом|ов|ы|у|а|е|о|и|я|ю)$/,''):w);
      let shown=0;
      const preview=!kind && !query.length;
      for(const group of groups) {
        const match=!kind||group.kind===kind;
        let count=0;
        const max=compact.matches?2:3;
        for(const row of group.articles) {
          const hit=match && query.every(q=>row.text.includes(q));
          row.a.hidden=!hit || (preview && count>=max);
          row.a.style.order=query.length && hit ? String(-query.filter(q=>row.title.includes(q)).length) : '';
          if(hit)count++;
        }
        shown+=count;
        group.el.hidden=!count;
        group.more.hidden=!preview || count<=max;
      }
      if(total) total.hidden=!preview;
      for(const el of filters)el.setAttribute('aria-pressed',String(el.dataset.kind===kind));
      empty.hidden=shown>0;
      found.hidden=!shown||preview;
      found.textContent='Найдено статей: '+shown;
    }
    function choose(id) {
      kind=id;
      filter();
      const current=document.querySelector('[data-kind][aria-pressed=true]');
      if(current) {
        const bar=current.parentElement;
        const delta=current.getBoundingClientRect().left-bar.getBoundingClientRect().left;
        if(delta<0 || delta+current.offsetWidth>bar.clientWidth)bar.scrollLeft+=delta-(bar.clientWidth-current.offsetWidth)/2;
      }
    }
    function navigate(id) {
      if(kind!==id)window.history.pushState(null,'',location.pathname+location.search+(id?'#'+id:''));
      choose(id);
    }
    function fromURL(){
      const id=location.hash.slice(1);
      choose(groups.some(g=>g.kind===id)?id:'');
    }
    for(const el of filters) {
      el.hidden=false;
      if(el.tagName==='A') {
        el.setAttribute('role','button');
        el.onkeydown=e=>{if(e.key===' '){e.preventDefault();el.click();}};
      }
      el.onclick=e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey)return;
        e.preventDefault();
        navigate(el.dataset.kind);
      };
    }
    for(const group of groups) {
      group.more.onclick=()=>{
        navigate(group.kind);
        search.scrollIntoView({block:'start'});
        group.el.querySelector('h2').focus({preventScroll:true});
      };
    }
    empty.querySelector('button').onclick=()=>{input.value='';navigate('');input.focus();};
    search.onsubmit=e=>{
      e.preventDefault();
      const hits=document.querySelectorAll('[data-article]:not([hidden])');
      if(hits.length===1)hits[0].click();
      else if(hits.length)hits[0].focus();
    };
    window.addEventListener('popstate',fromURL);
    window.addEventListener('pageshow',fromURL);
    compact.addEventListener('change',filter);
    input.addEventListener('input',filter);
    search.hidden=false;
    fromURL();
  }

  const root = document.querySelector('[data-assistant]');
  if (!root) return;
  const $ = sel => root.querySelector(sel);
  const thread = $('[data-thread]'), intro = $('[data-intro]'), form = $('[data-ask]');
  const question = $('textarea'), send = $('button[type=submit]'), reset = $('[data-reset-chat]');
  const progress = $('[data-progress]'), stop = $('[data-stop]'), note = $('[data-context-note]');
  const suggestions = $('.sc-chat-suggestions');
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
      const data = JSON.parse(localStorage.getItem((window.racionVK?.storagePrefix || '') + 'racion.table') || '[]');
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
    if (suggestions) suggestions.hidden = busy || !thread.childElementCount;
  }
  function startOver() {
    pending?.abort();
    pending = null;
    history = [];
    ids = [];
    wait(false);
    question.value = '';
    thread.replaceChildren();
    if (suggestions) suggestions.hidden = true;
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
  root.querySelectorAll('.kitchen-prompts button, .sc-chat-suggestions button').forEach(button => {
    button.onclick = () => { question.value = button.textContent.trim(); question.focus(); };
  });
  const stages={
    catalog:'Ищу блюда в каталоге', model:'GigaChat подбирает ответ', search_recipes:'Сравниваю рецепты',
    details:'Проверяю состав и замены', product:'Проверяю пищевую ценность', basket:'Считаю упаковки и цены',
    week:'Собираю меню на неделю', programs:'Смотрю программы тренировок', collection:'Изучаю подборку',
    kitchen:'Сверяюсь с энциклопедией', answer:'Готовлю ответ'
  };
  const operations={
    catalog:'Поиск по каталогу', model:'Проверка доступности GigaChat', search_recipes:'Подбор блюд по условиям',
    details:'Состав и замены ингредиентов', product:'Пищевая ценность продукта', basket:'Расчёт покупок по упаковкам',
    week:'Расчёт меню и покупок на неделю', programs:'Поиск тренировок', collection:'Поиск в подборках',
    kitchen:'Поиск в кулинарной энциклопедии'
  };
  const currentStep=$('[data-step]'), previousStep=$('[data-steps]');
  function stage(code) {
    if(!stages[code] || currentStep.textContent===stages[code])return;
    previousStep.textContent='';
    currentStep.textContent=stages[code];
  }
  async function readReply(response,controller) {
    if(!response.body || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) return response.json();
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let buffer='', final;
    const path=new Set();
    while(true) {
      const part=await reader.read();
      buffer+=decoder.decode(part.value,{stream:!part.done});
      const lines=buffer.split('\n');
      buffer=part.done?'':lines.pop();
      for(const line of lines) {
        if(!line.trim())continue;
        const event=JSON.parse(line);
        if(event.stage && pending===controller){
          if(Object.hasOwn(operations,event.stage))path.add(event.stage);
          stage(event.stage);
          if(path.size>1)previousStep.textContent='Этап '+path.size;
        }
        else if(event.source)final=event;
      }
      if(part.done)break;
    }
    if(!final) throw Error('Incomplete reply');
    final.operations=[...path].map(code=>operations[code]);
    if(final.source==='gigachat')final.operations.push('Ответ GigaChat 4');
    return final;
  }
  function button(parent,text,cls,fn) {
    const b=element(parent,'button',text,cls);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function picture(parent,url) {
    if(typeof url!=='string' || !/^\/(?:images\/(?:recipes|ingredients)|media\/recipe)\/[a-zA-Z0-9._/-]+$/.test(url) || url.includes('..'))return;
    const img=element(parent,'img');
    img.alt='';
    img.loading='lazy';
    img.onerror=()=>{img.remove();};
    img.src=url;
  }
  function addRecipe(parent,dish) {
    const box=element(parent,'article','','dish-view');
    const link=element(box,'a');
    link.href='/recipe/'+encodeURIComponent(dish.id);
    const photo=element(link,'div','','dish-photo');
    picture(photo,dish.image);
    if(dish.slot)element(photo,'span',dish.slot);
    const info=element(link,'div','','dish-info');
    element(info,'b',dish.title);
    element(info,'small',[dish.minutes?dish.minutes+' мин':'', dish.kcal?dish.kcal+' ккал':''].filter(Boolean).join(' · '));
    if(dish.protein!=null && dish.fat!=null){
      element(info,'small','Б '+dish.protein+' г · Ж '+dish.fat+' г · У '+dish.carb+' г','dish-nutrition');
    }
    const row=element(box,'div','','dish-row');
    if(dish.cost)element(row,'strong',dish.cost);
    const on=basket().some(x=>x.recipeId===dish.id);
    const add=button(row,'','chip chip--sm'+(on?' is-on':''),null);
    add.setAttribute('aria-pressed',String(on));
    Object.assign(add.dataset,{tableAdd:dish.id,lAdd:'+ В стол',lAdded:'В столе'});
    element(add,'span',on?'В столе':'+ В стол').dataset.tableLabel='';
  }
  function ask(text) {
    if(pending)return;
    question.value=text;
    question.focus({preventScroll:true});
    question.scrollIntoView({block:'nearest'});
  }
  function weekView(block,reply) {
    const list=reply.shopping, week=reply.week;
    const plan=element(block,'section','','week-view');
    const top=element(plan,'div','','week-top');
    const heading=element(top,'div');
    element(heading,'h3','Меню на неделю');
    element(heading,'small','Черновик · '+list.people+' чел.');
    const total=element(top,'div');
    element(total,'b','≈ '+list.total);
    element(total,'small',reply.budget?'бюджет '+reply.budget:'за упаковки');
    const days=element(plan,'div','','week-days');
    days.setAttribute('role','group');
    days.setAttribute('aria-label','Выберите день меню');
    const meals=element(plan,'div','','dish-grid');
    const footer=element(plan,'div','','week-foot');
    const daily=element(footer,'small');
    daily.setAttribute('aria-live','polite');
    let index=0;
    function openDay(n) {
      index=n;
      [...days.children].forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
      meals.replaceChildren();
      const dishes=week[n];
      for(const dish of dishes)addRecipe(meals,dish);
      if(!dishes.length)element(meals,'small','В этот день блюд нет.');
      const kcal=dishes.reduce((sum,d)=>sum+d.kcal,0);
      daily.textContent='День '+(n+1)+(kcal?' · '+kcal+' ккал на человека':'');
    }
    week.forEach((day,i)=>{
      const b=button(days,String(i+1),'',()=>openDay(i));
      b.setAttribute('aria-label','День '+(i+1));
    });
    button(footer,'Спросить про день','kitchen-reset',()=>{
      const titles=week[index].map(d=>d.title).join(', ');
      ask('День '+(index+1)+'. '+titles+'. Как лучше распределить готовку?');
    });
    openDay(0);
  }
  function groceries(block,s,open) {
    const list=element(block,'details','','shop-view');
    const summary=element(list,'summary');
    const head=element(summary,'div');
    element(head,'b','Покупки на '+s.people+' чел.');
    const stats=element(head,'small');
    element(summary,'b','≈ '+s.total);
    const bar=element(list,'progress');
    bar.setAttribute('aria-label','Куплено продуктов');
    bar.max=s.items.length;
    const rows=element(list,'div','','shop-rows');
    const update=()=>{
      const done=rows.querySelectorAll('input:checked').length;
      bar.value=done;
      stats.textContent=done===s.items.length?'Всё куплено':'Куплено '+done+' из '+s.items.length;
    };
    for(const item of s.items){
      const label=element(rows,'label');
      const check=element(label,'input');
      check.type='checkbox';
      check.onchange=update;
      const photo=element(label,'span','','shop-photo');
      picture(photo,item.image);
      const info=element(label,'span');
      element(info,'b',item.product);
      element(info,'small',item.quantity);
      element(label,'strong',item.cost);
    }
    update();
    const actions=element(list,'div','','week-foot');
    const copy=button(actions,'Скопировать список','kitchen-reset',async()=>{
      const text=s.items.map(item=>item.product+' — '+item.quantity+' · '+item.cost).join('\n')+'\nВсего ≈ '+s.total;
      try{
        await navigator.clipboard.writeText(text);
        copy.textContent='Скопировано';
        setTimeout(()=>{copy.textContent='Скопировать список';},2000);
      }catch{
        const area=list.querySelector('textarea')||element(list,'textarea');
        area.setAttribute('aria-label','Список для копирования');
        area.readOnly=true;
        area.value=text;
        area.select();
      }
    });
    button(actions,'Снять отметки','kitchen-reset',()=>{
      rows.querySelectorAll('input').forEach(check=>{check.checked=false;});
      update();
    });
    element(list,'small','Цены примерные, с учётом упаковок и без домашних запасов. Отметки сохраняются до конца чата.');
    list.open=open;
  }
  function render(reply,original) {
    const block=element(thread,'div','','kitchen-response');
    const name=reply.source==='gigachat'?'GigaChat 4':reply.source==='error'?'Помощник':reply.shopping?'Расчёт «Рациона»':'Поиск «Рациона»';
    const by=element(block,'div','','kitchen-by');
    element(by,'small',name,'kitchen-source');
    if(reply.operations?.length) {
      const trace=element(block,'ol','','kitchen-trace');
      trace.hidden=true;
      const more=button(by,'Как получен ответ','kitchen-reset',()=>{
        trace.hidden=!trace.hidden;
        more.setAttribute('aria-expanded',String(!trace.hidden));
      });
      more.setAttribute('aria-expanded','false');
      for(const op of reply.operations)element(trace,'li',op);
    }
    const hasWeek=!!(reply.week?.length && reply.shopping);
    if(reply.reply)element(block,'p',reply.reply);
    if(reply.warning)element(block,'p',reply.warning,'meal-warning');
    if(hasWeek)weekView(block,reply);
    else if(reply.cards?.length) {
      const cards=element(block,'div','','dish-grid');
      reply.cards.forEach(d=>addRecipe(cards,d));
      if(reply.cards.length>1)element(block,'small','Уточнить про блюдо «'+reply.cards[0].title+'»');
      const follow=element(block,'div','','dish-actions');
      const dish=reply.cards[0].title;
      button(follow,'Пошаговый рецепт','',()=>ask('Как приготовить «'+dish+'»? Распиши по шагам.'));
      if(!reply.shopping)button(follow,'Покупки на двоих','',()=>ask('Посчитай покупки на '+dish+' для двоих'));
      button(follow,'Чем заменить?','',()=>ask('Какие продукты можно заменить в блюде «'+dish+'»?'));
    }
    if(reply.shopping?.items?.length)groceries(block,reply.shopping,!hasWeek);
    if(reply.links?.length) {
      const links=element(block,'div','','kitchen-links');
      for(const link of reply.links) {
        if(/^\/(?!\/)/.test(link.Href))element(links,'a',link.Label).href=link.Href;
      }
    }
    if(reply.source!=='gigachat'){
      button(block,reply.shopping?'Повторить с ИИ':'Повторить запрос','kitchen-reset',()=>{
        if(!pending){question.value=original;form.requestSubmit();}
      });
    }
    if(block.getBoundingClientRect().top>window.innerHeight*.55)block.scrollIntoView({block:'start'});
  }
  // При потере фокуса возвращается нижняя навигация и сдвигает кнопку
  // до mouseup. Сохраняем фокус до обычного click, в том числе после тапа.
  send.addEventListener('mousedown',e=>{
    if(e.button===0 && document.activeElement===question)e.preventDefault();
  });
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
    currentStep.textContent='Отправляю вопрос';
    previousStep.textContent='';
    wait(true);
    intro.hidden=true;
    reset.hidden=false;
    note.hidden=false;
    question.value='';
    element(thread,'p',message,'kitchen-user');
    progress.scrollIntoView({block:'nearest'});
    try {
      const guide=$('[data-guide]')?.dataset.guide;
      const data={message:guide && !history.length && !message.toLowerCase().includes(guide.toLowerCase()) && message.length+guide.length<1980
        ? guide+'. '+message : message,history,recipes:[...new Set([selected,...ids].filter(Boolean))].slice(0,12),
        favorites:Boolean($('[data-use-favorites]')?.checked),week:Boolean($('[data-use-week]')?.checked),
        table:$('[data-use-table]').checked?basket():[]};
      const response=await fetch('/api/assistant?country='+encodeURIComponent(root.dataset.country),{
        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},body:JSON.stringify(data),signal:controller.signal
      });
      const reply=await readReply(response,controller);
      if (pending!==controller) return;
      if (!response.ok) {
        render({source:'error', reply:reply.error||'Не удалось получить ответ.'},message);
        return;
      }
      if(reply.source==='gigachat'){
        const weekly=reply.days?.map((row,i)=>'День '+(i+1)+'. '+row.join(', ')).join('\n');
        const total=reply.shopping?'Покупки на '+reply.shopping.people+' чел. '+reply.shopping.total:'';
        const answer=[reply.reply,total,weekly].filter(Boolean).join('\n').slice(0,1500);
        history.push({question:message.slice(0,800),answer});
        history=history.slice(-10);
      }
      if(reply.week?.length) ids=[];
      else if(reply.cards?.length) ids=reply.cards.map(c=>c.id);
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
