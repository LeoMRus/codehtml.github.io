'use strict';
(()=>{
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(KEY+k))??d}catch{return d}};
function write(k,v){try{localStorage.setItem(KEY+k,JSON.stringify(v));return true}catch{alert('Нет доступа к локальному хранилищу. Запись не сохранена.');return false}}
const el=(tag,val,cls='')=>{let a=document.createElement(tag);a.className=cls;a.textContent=val;return a};
const dir=p=>p.side==='short'?'Шорт':'Лонг';
const when=p=>p.deadline?.replace('T',' ')||'не указано';
const ts=p=>Date.parse(p.deadline+':00+03:00');
const activeLegs=rows=>rows.filter(r=>E.pos(r.qty));
const labels={long:'вверх',short:'вниз',range:'диапазон',ok:'удержан',fail:'возврат в диапазон'};
const chart=p=>'H1 — '+(labels[p.bias]||'без оценки')+' · M15 — '+(labels[p.breakout]||'без пробоя')+' · тест — '+(labels[p.retest]||'нет');
const adverse=p=>activeLegs(p.entries).some((r,i,a)=>i&&((E.n(r.price)-E.n(a[i-1].price))*(p.side==='long'?1:-1)<0));
const code=s=>s.toUpperCase().replace(/[^A-ZА-ЯЁ0-9]/g,'');
const aliases={GD:'золото XAUUSD GOLD',SF:'SPY S&P500 SPX сипи',NA:'QQQ NASDAQ насдак насдак100',MX:'индекс мосбиржи IMOEX MIX',RB:'ОФЗ RGBI РГБИ',SV:'серебро silver',SI:'доллар рубль',BR:'нефть Brent'};
let fav=new Set(read('.favorites',[])),filter='all';
function choices(){
 const query=code($('findTicker').value),box=$('choices');box.replaceChildren();
 const list=[...$('contracts').options].map(o=>({symbol:o.value,title:o.label,cme:Object.hasOwn(cme,o.value)}));
 const matches=list.filter(o=>(filter==='all'||(filter==='fav'?fav.has(o.symbol):o.cme===(filter==='cme')))&&code(o.symbol+' '+o.title+' '+(aliases[o.symbol.slice(0,2).toUpperCase()]||'')).includes(query));
 matches.sort((a,b)=>Number(fav.has(b.symbol))-Number(fav.has(a.symbol))||Number(preset.includes(b.symbol))-Number(preset.includes(a.symbol))||a.symbol.localeCompare(b.symbol));
 for(const o of matches){
  const row=el('div','','pickrow'),s=o.symbol,b=el('button',s+' · '+o.title),star=el('button',fav.has(s)?'★':'☆');
  star.setAttribute('aria-label',(fav.has(s)?'Убрать из избранного ':'Добавить в избранное ')+s);
  star.onclick=()=>{if(fav.has(s))fav.delete(s);else fav.add(s);write('.favorites',[...fav]);choices()};
  const expiry=feed.get(symKey(s))?.expiry||lookup(s)?.[5];
  b.append(el('small',o.cme?'CME · укажи серию у брокера':'MOEX'+(expiry?' · до '+expiry:'')));
  b.onclick=()=>{$('catalog').close();changeSymbol(s)};row.append(star,b);box.append(row)
 }
 txt('count',matches.length?'Найдено '+matches.length+' · полный список зависит от доступности справочника.':'Ничего не найдено. Измени запрос или фильтр.');
 for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter))
}
$('allTickers').onclick=()=>{$('findTicker').value='';filter='all';choices();$('catalog').showModal();$('findTicker').focus()};
$('findTicker').oninput=choices;
$('filters').onclick=e=>{if(e.target.dataset.filter){filter=e.target.dataset.filter;choices()}};
document.querySelectorAll('button[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function inspect(p){
 const m=E.evaluate(p),d=E.daily(state,state.plans.map(plan=>({plan,m:E.evaluate(plan)}))),flags=[];
 if(p.symbol==='DEMO')flags.push('Учебный пример.');
 if(!p.symbol)flags.push('Выбери тикер.');
 if(!p.active)flags.push('План пока не учтён в риске.');
 if(state.date!==dateKey())flags.push('Обнови торговый день.');
 if(m.errors.length||m.exitErrors?.length)flags.push('Проверь вход, стоп и выходы.');
 else{
  if(!E.pos(p.budget)||m.risk>E.n(p.budget))flags.push('Риск сделки выше бюджета или бюджет не задан.');
  if(m.remaining)flags.push('Есть остаток без цели. Проверь правило выхода по времени.');
  if(!Number.isFinite(d.remaining)||d.remaining-(p.active?0:m.risk)<0)flags.push('Дневного бюджета недостаточно или он не определён.');
  else if(d.stress+(p.active?0:m.stress)>d.base)flags.push('При гэпе дневной лимит превышен.');
 }
 if(adverse(p))flags.push('Добор против движения увеличит риск. Сравни со входом без добора.');
 if(!p.trigger.trim()||!p.invalid.trim())flags.push('Запиши триггер и условие отмены.');
 if(!p.deadline||!(ts(p)>Date.now()))flags.push('Задай будущее время выхода.');
 if(p.retest==='fail')flags.push('Возврат в диапазон. Отдельно проверь ложный пробой.');
 else if(p.bias!==p.side||p.breakout!==p.side||p.retest!=='ok')flags.push('Для сценария по тренду пока нет согласования H1, M15 и теста.');
 else flags.push('По твоим отметкам направление совпадает. Это не прогноз цены.');
 return flags
}
let fixed=read('.pinned',null),reviewPlan,reviewStep;
function update(){
 const p=selected();txt('deskSym',p.symbol+' · '+dir(p));
 txt('checkResult',inspect(p).join(' '));
 $('resume').hidden=!fixed;$('pin').disabled=!!fixed;
 if($('catalog').open)choices()
}
$('deskLink').onclick=()=>$('desk').scrollIntoView({block:'start'});
window.addEventListener('planchange',update);
function prompt(){
 const p=reviewPlan,full=$('amounts').checked,m=E.evaluate(p),lines=[
 'Разбери план фьючерсной сделки. Этап — '+$('question').value+'.',
 p.symbol+' · '+dir(p)+' · '+(p.horizon==='day'?'внутри дня, без переноса':'среднесрочно')+' · выход до '+when(p)+' МСК.',
 p.symbol==='DEMO'?'Учебный пример, без рыночных данных.':'Источник параметров — '+(p.marketSource||'вручную')+' '+moscow(p.marketAt)+' МСК. Проверь актуальность.',
 chart(p)+' (наблюдения пользователя).'
 ];
 const legs=a=>activeLegs(a).map(r=>(full?r.qty+' × ':'')+(r.price||'?')+(r.stop?' → стоп '+r.stop:'')).join(' / ')||'не заданы';
 lines.push('Входы — '+legs(p.entries)+'. Стоп — '+(p.stop||'нет')+'. Выходы — '+legs(p.exits)+'.');
 if(reviewStep!=null)lines.push('По ручным отметкам выполнено шагов подряд — '+reviewStep+' (сначала входы, затем выходы).');
 if($('includeNotes').checked)lines.push('Мои условия входа — '+p.trigger+'. Отмена — '+p.invalid+'.');
 if(full){
  lines.push('Шаг '+p.tick+' стоимостью '+p.tickValue+' '+p.currency+(p.currency==='USD'?' по курсу '+p.fx:'')+'. Комиссия за круг '+p.fee+' ₽/контракт. Проскальзывание в шагах на вход / стоп / цель — '+[p.entrySlip,p.stopSlip,p.targetSlip].join(' / ')+'. Гэп '+p.gap+' шагов.');
  lines.push('Бюджет сделки '+p.budget+' ₽. Полное ГО по плану '+money(Market.marginInfo(p).total)+'.');
  if(!m.errors.length)lines.push('Риск '+money(m.risk)+', стресс '+money(m.stress)+'.');
  if(reviewStep==null)lines.push('Свободный бюджет дня '+$('dailyRemaining').textContent+'. План '+(p.active?'учтён':'не учтён')+'. Общий риск активных S&P и Nasdaq '+$('equityRisk').textContent+'.')
 }else lines.push('Объёмы и суммы скрыты. Не придумывай их.');
 lines.push('Отдели факты от допущений. Проверь данные с датой и источниками, ликвидность серии, экспирацию и ближайшие события в МСК. Укажи, если нет свежих свечей. Не переноси цены с другого инструмента напрямую.',
 'Дай аргумент против идеи, признаки ложного пробоя и подтверждение для противоположной стороны. Сравни сценарии без добора и с добором. Проверь стоп с учётом волатильности и издержек. Дай короткий план «если → действие» для входа, частичного выхода, отмены и завершения дня. Укажи, когда пропустить сделку.');
 $('promptText').value=lines.join('\n');txt('copyState','')
}
function review(p,step=null){
 reviewPlan=JSON.parse(JSON.stringify(p));reviewStep=step;
 $('amounts').checked=false;$('includeNotes').checked=false;
 $('question').selectedIndex=step?2:0;prompt();$('analysis').showModal()
}
$('review').onclick=()=>review(selected());
$('reviewFixed').onclick=()=>review(fixed.plan,fixed.step);
for(const k of ['amounts','includeNotes','question'])$(k).onchange=prompt;
$('copyPrompt').onclick=async()=>{try{await navigator.clipboard.writeText($('promptText').value);txt('copyState','Скопировано. Теперь вставь текст в чат.')}catch{$('promptText').select();txt('copyState','Текст выделен. Скопируй его вручную.')}};
const steps=p=>[...activeLegs(p.entries).map(r=>({...r,entry:true})),...activeLegs(p.exits)];
function clock(){
 if(!fixed||$('focusDesk').hidden)return;
 const t=ts(fixed.plan),expired=t<=Date.now(),mins=Math.ceil((t-Date.now())/60000);
 txt('clockLeft',expired?'Время выхода наступило':mins>=60?Math.floor(mins/60)+' ч '+mins%60+' мин':mins+' мин',expired||mins<10?'negative':'positive');
 $('stepNext').disabled=fixed.step>=steps(fixed.plan).length;
 $('nextMove').textContent=expired?'Сверь позицию и заявки в терминале. Время плана истекло.':$('nextMove').dataset.move
}
function monitor(){
 const p=fixed.plan,n=fixed.step,all=steps(p),k=activeLegs(p.entries).length,box=$('checks');box.replaceChildren();
 let qty=0,stop=p.stop;
 const action=r=>(r.entry?'Вход ':'Выход ')+r.qty+' × '+r.price;
 for(const [i,r] of all.entries()){
  if(i<n){qty+=E.n(r.qty)*(r.entry?1:-1);if(!r.entry&&r.stop&&qty)stop=r.stop}
  const item=el('div', (i<n?'✓ ':i===n?'→ ':'')+action(r),i<n?'done':i===n?'current':'');
  if(!r.entry&&r.stop&&all.slice(i+1).length)item.append(el('small','Новый стоп '+r.stop));
  box.append(item)
 }
 const r=all[n];
 txt('phase',!n?'До входа':!qty?'Выход отмечен':'В позиции');
 txt('focusTitle',p.symbol+' · '+dir(p)+(p.symbol==='DEMO'?' · Демо':''));
 txt('exitAt',when(p));txt('protect',!qty&&n?'—':stop);txt('leftQty',qty+' контр.');
 txt('ideaText','Вход — '+p.trigger);txt('cancelText','Отмена — '+p.invalid);
 $('nextMove').dataset.move=r?action(r)+(n>0&&n<k?' · только при выполнении условий':''):qty?'Остаток под стопом до выхода по времени':'Сверь исполнения и отмени лишние заявки у брокера.';
 $('stepBack').disabled=!n;
 $('focusDesk').hidden=false;document.body.classList.add('focus');clock();window.scrollTo(0,0)
}
function edit(){
 $('focusDesk').hidden=true;document.body.classList.remove('focus');update();$('desk').scrollIntoView()
}
$('backEdit').onclick=edit;
$('pin').onclick=()=>{
 const p=selected(),m=E.evaluate(p);
 if(!p.symbol||m.errors.length||m.exitErrors?.length||!p.trigger.trim()||!p.invalid.trim()||!(ts(p)>Date.now()))return toast('Для закрепления нужны тикер, корректные уровни, условия входа и отмены, будущее время выхода.');
 if(p.symbol!=='DEMO'&&!p.active)return toast('Сначала включи «Учитывать в риске».');
 if(p.symbol!=='DEMO'&&(!E.pos(p.budget)||!(adjustBudget()>=m.risk)))return toast('Проверь лимит сделки и остаток дневного бюджета.');
 const snap={plan:JSON.parse(JSON.stringify(p)),step:0};
 if(write('.pinned',snap)){fixed=snap;monitor()}
};
$('resume').onclick=monitor;
function mark(step){
 const next={...fixed,step:Math.max(0,Math.min(steps(fixed.plan).length,step))};
 if(write('.pinned',next)){fixed=next;monitor()}
}
$('stepNext').onclick=()=>mark(fixed.step+1);$('stepBack').onclick=()=>mark(fixed.step-1);
$('finish').onclick=()=>{
 const p=fixed.plan;
 const item={date:new Date().toISOString(),symbol:p.symbol,dir:dir(p),reason:$('outcome').value,lesson:$('lesson').value,step:fixed.step,trigger:p.trigger,invalid:p.invalid};
 if(!write('.log',[item,...read('.log',[])].slice(0,50))||!write('.pinned',null))return;
 fixed=null;$('lesson').value='';$('outcome').selectedIndex=0;edit();toast('Запись сохранена. Фактический результат дня и активные планы проверь отдельно.')
};
$('historyBtn').onclick=()=>{
 const list=$('records'),items=read('.log',[]);list.replaceChildren();
 if(!items.length)list.textContent='Пока нет завершённых сценариев.';
 for(const i of items){
  const row=el('div',i.symbol+' · '+i.dir+' · '+i.reason);
  row.append(el('small',moscow(i.date)+' МСК · отмечено шагов '+i.step),el('p',i.trigger+' / '+i.invalid),el('b',i.lesson));list.append(row)
 }
 $('journal').showModal()
};
setInterval(clock,5000);update();if(fixed)monitor()
})();
