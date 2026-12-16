'use strict';
const E=TradeEngine,$=id=>document.getElementById(id);
const KEY='market-clock.trade-plan.v1';
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
const priceFmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:8});
const money=x=>Number.isFinite(x)?fmt.format(Math.round(x))+' ₽':'—';
const signed=x=>Number.isFinite(x)?(x>0?'+':'')+money(x):'—';
const price=x=>Number.isFinite(x)?priceFmt.format(x):'—';
const dateKey=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const id=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const blankPlan=()=>({id:id(),name:'Новая сделка',symbol:'',horizon:'day',side:'long',active:false,tick:'1',tickValue:'1',currency:'RUB',fx:'',fee:'0',entrySlip:'0',stopSlip:'1',targetSlip:'0',gap:'0',budget:'30000',goal:'90000',stop:'',entries:[{price:'',qty:'0'}],exits:[{price:'',qty:'0',stop:''}],specLabel:'',brokerGO:'',exchangeGO:'',marketSource:'',marketAt:'',expiry:'',imtime:'',quote:'',quoteAt:'',lockSpec:false,bias:'',breakout:'',retest:'',trigger:'',invalid:'',deadline:''});
const example=()=>({...blankPlan(),name:'Демо · условные цены',symbol:'DEMO',active:true,tick:'1',tickValue:'10',stop:'980',fee:'3',entrySlip:'1',stopSlip:'2',targetSlip:'1',gap:'5',budget:'15000',goal:'30000',entries:[{price:'1000',qty:'20'},{price:'995',qty:'30'}],exits:[{price:'1030',qty:'25',stop:'1000'},{price:'1045',qty:'12',stop:'1030'},{price:'1060',qty:'13',stop:''}],specLabel:'Учебный пример, не котировка реального контракта.'});
const fresh=()=>{let p=example();return {version:1,date:dateKey(),dailyLimit:'100000',realized:'0',externalRisk:'0',buffer:'10000',dailyGoal:'300000',plans:[p],selected:p.id}};
const toStr=(v,f='')=>['string','number'].includes(typeof v)?String(v).slice(0,200):f;
function normalize(raw){
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.plans)||!raw.plans.length||raw.plans.length>30)throw Error('Файл не является сохранённым торговым планом (до 30 сделок).');
 const result=fresh();for(const k of ['date','dailyLimit','realized','externalRisk','buffer','dailyGoal'])result[k]=toStr(raw[k],result[k]);
 result.plans=raw.plans.map(o=>{
  if(!o||typeof o!=='object')throw Error('Некорректная запись сделки.');
  const p=blankPlan();for(const k of Object.keys(p)){if(k!=='id'&&k!=='entries'&&k!=='exits'&&k!=='active')p[k]=toStr(o[k],p[k])}
  p.id=toStr(o.id,p.id);p.active=o.active===true;p.lockSpec=o.lockSpec===true||(!('lockSpec' in o)&&!!o.symbol);
  p.side=p.side==='short'?'short':'long';p.horizon=p.horizon==='swing'?'swing':'day';p.currency=p.currency==='USD'?'USD':'RUB';
  for(const kind of ['entries','exits']){
   if(!Array.isArray(o[kind])||o[kind].length>20)throw Error('Лимит: 20 ступеней каждого вида.');
   p[kind]=o[kind].map(r=>{const a={price:toStr(r?.price),qty:toStr(r?.qty,'0')};if(kind==='exits')a.stop=toStr(r?.stop);return a});
  }
  return p;
 });
 const used=new Set;result.plans.forEach(p=>{if(used.has(p.id))p.id=id();used.add(p.id)});
 result.selected=result.plans.some(p=>p.id===raw.selected)?raw.selected:result.plans[0].id;return result
}
let state;try{const raw=localStorage.getItem(KEY);state=raw?normalize(JSON.parse(raw)):fresh()}catch{state=fresh();$('storageStatus').textContent='Локальное сохранение недоступно'}
let refs=[],received='',lastToast=0;
const selected=()=>state.plans.find(p=>p.id===state.selected)||state.plans[0];
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));$('storageStatus').textContent='Сохранено в браузере'}catch{$('storageStatus').textContent='Не удалось сохранить локально'}}
function toast(msg){$('toast').textContent=msg;$('toast').style.display='block';clearTimeout(lastToast);lastToast=setTimeout(()=>$('toast').style.display='none',4500)}
function txt(el,value,tone){if(typeof el==='string')el=$(el);if(!el)return;el.textContent=value;if(tone!==undefined){el.classList.remove('positive','negative','neutral');if(tone)el.classList.add(tone)}}
function numericTone(x){return !Number.isFinite(x)?'neutral':x<0?'negative':x>0?'positive':''}
function groupInput(value,kind,idx,field,placeholder){
 const input=document.createElement('input');input.type='text';input.inputMode=field==='qty'?'numeric':'decimal';input.value=value;input.dataset.kind=kind;input.dataset.index=idx;input.dataset.field=field;input.placeholder=placeholder||'—';input.setAttribute('aria-label',(kind==='entries'?'Вход ':'Выход ')+(idx+1)+' · '+({price:'цена',qty:'контракты',stop:'новый стоп'}[field]));return input
}
function addCell(tr,child){const td=document.createElement('td');if(child instanceof Node)td.append(child);else td.textContent=child;tr.append(td);return td}
function resultCell(tr,identity){const td=addCell(tr,'—');td.id=identity;return td}
function deleteButton(kind,i){const b=document.createElement('button');b.textContent='×';b.type='button';b.dataset.remove=kind;b.dataset.index=i;b.title='Удалить ступень';b.setAttribute('aria-label','Удалить '+(kind==='entries'?'вход ':'выход ')+(i+1));return b}
function renderRows(){
 const p=selected(),entry=$('entryRows'),exit=$('exitRows');entry.replaceChildren();exit.replaceChildren();
 for(const [i,row] of p.entries.entries()){
  const tr=document.createElement('tr');addCell(tr,String(i+1));addCell(tr,groupInput(row.price,'entries',i,'price'));addCell(tr,groupInput(row.qty,'entries',i,'qty','0'));resultCell(tr,'er'+i);resultCell(tr,'ec'+i);addCell(tr,deleteButton('entries',i));entry.append(tr);
 }
 for(const [i,row] of p.exits.entries()){
  const tr=document.createElement('tr');addCell(tr,String(i+1));addCell(tr,groupInput(row.price,'exits',i,'price'));addCell(tr,groupInput(row.qty,'exits',i,'qty','0'));addCell(tr,groupInput(row.stop,'exits',i,'stop','Без смены'));resultCell(tr,'xp'+i);const cell=addCell(tr,'');const a=document.createElement('span'),b=document.createElement('small');a.id='xr'+i;b.id='xs'+i;a.className='cell-result';b.className='cell-result';a.textContent='—';b.textContent='—';cell.append(a,b);addCell(tr,deleteButton('exits',i));exit.append(tr);
 }
}
function renderTabs(){
 const tabs=$('tabs');tabs.replaceChildren();
 for(const p of state.plans){const b=document.createElement('button');b.className='tab';b.dataset.select=p.id;b.setAttribute('aria-pressed',String(p.id===state.selected));const dot=document.createElement('span');dot.className='tab-dot'+(p.active?' active':'');const title=document.createElement('span');title.className='tab-title';title.textContent=(p.symbol&&p.symbol!=='DEMO'?p.symbol+' · ':'')+(p.name||'Сделка');b.title=title.textContent;b.append(dot,title);tabs.append(b)}
 $('removePlan').disabled=state.plans.length===1;
 $('addPlan').disabled=state.plans.length>=30;
}
function renderForm(){
 const p=selected();$('symbol').value=p.symbol;for(const k of ['ladderStart','ladderEnd','ladderQty'])$(k).value='';document.querySelectorAll('[data-global]').forEach(el=>el.value=state[el.dataset.global]);document.querySelectorAll('[data-plan]').forEach(el=>{const v=p[el.dataset.plan];if(el.type==='checkbox')el.checked=!!v;else el.value=v??''});renderRows();renderTabs();refresh();
}
function message(text,kind='error'){const d=document.createElement('div');d.className='msg'+(kind==='warn'?' warn':kind==='ok'?' ok':'');d.textContent=text;$('messages').append(d)}
function scenarios(m){
 const box=$('scenarioBars');box.replaceChildren();if(m.errors.length||m.exitErrors?.length){box.textContent='Исправьте параметры для построения сценария.';return}
 const items=[['Начало',-m.risk],...m.exitRows.map(r=>['После TP'+(r.i+1),r.protectedPnl])],max=Math.max(1,...items.map(x=>Math.abs(x[1])));
 items.forEach(([label,val])=>{const row=document.createElement('div');row.className='scenario-row';const l=document.createElement('span');l.textContent=label;const track=document.createElement('div');track.className='scenario-track';const fill=document.createElement('div');fill.className='scenario-fill '+(val>=0?'pos':'neg');fill.style.width=Math.min(50,Math.abs(val)/max*50)+'%';track.append(fill);const b=document.createElement('b');b.className=numericTone(val);b.textContent=signed(val);row.append(l,track,b);box.append(row)})
}
function refresh(){
 const p=selected(),metrics=state.plans.map(plan=>({plan,m:E.evaluate(plan)})),m=metrics.find(x=>x.plan.id===p.id).m,d=E.daily(state,metrics);
 $('fxWrap').hidden=p.currency!=='USD';$('fx').disabled=p.currency!=='USD';
 const sp=E.spec(p);txt('pointValue',sp?'1 пункт = '+price(sp.vpp)+' ₽ · 1 шаг = '+price(sp.tickValue)+' ₽':'Проверьте параметры спецификации.');
 showMarket(p,metrics);
 txt('dayNote',state.date!==dateKey()?'Данные за '+state.date+'. Новый день сбрасывает фактический результат, но сохраняет планы.':'День '+state.date);
 txt('dailyRemaining',money(d.remaining),d.remaining<0?'negative':d.remaining>=0?'positive':'neutral');
 txt('dailySub',!d.valid?'Проверьте дневные параметры.':d.unknown?'Есть активный план без корректного стопа/входа.':d.remaining<0?'Лимит превышен.':'После учёта прочих позиций и резерва');
 txt('dailyUsed',d.unknown?'≥ '+money(d.risk):money(d.risk));
 const totalStress=E.num(state.externalRisk)+d.stress+Math.max(0,-E.num(state.realized))+E.num(state.buffer);
 txt('dailyStress',d.valid&&!d.unknown?money(totalStress):'—',d.valid&&totalStress>E.num(state.dailyLimit)?'negative':'');
 const effectiveUsed=d.risk+E.num(state.externalRisk)+Math.max(0,-E.num(state.realized))+E.num(state.buffer);
 const frac=d.valid&&E.num(state.dailyLimit)>0?effectiveUsed/E.num(state.dailyLimit):0;
 $('riskFill').style.width=Math.max(0,Math.min(100,frac*100))+'%';$('riskFill').className=frac>1?'over':frac>.8?'warn':'';
 const bar=$('riskFill').parentElement;bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',String(Math.round(Math.min(100,Math.max(0,frac*100)))));
 const potential=d.valid&&!d.targetUnknown?E.num(state.realized)+d.target:NaN;txt('dailyPotential',signed(potential),numericTone(potential));
 txt('dailyGoalStatus',Number.isFinite(potential)?'До цели '+money(Math.max(0,E.num(state.dailyGoal)-potential)):'Неполный сценарий');
 const good=!m.errors.length,exGood=good&&!m.exitErrors?.length;
 txt('qtyAvg',good?fmt.format(m.en.q)+' / '+price(m.en.avg):'—');txt('bePrice',good?'Безубыток по стопу: '+price(m.breakEven):'—');
 txt('tradeRisk',good?money(m.risk):'—','negative');txt('tradeStress',good?'Гэп: '+money(m.stress):'—');
 txt('tradeProfit',exGood?signed(m.total):'—',numericTone(exGood?m.total:NaN));txt('tradeRR',exGood?'Итог / риск: '+m.ratio.toFixed(2).replace('.',',')+'R':'—');
 const limit=E.maxEntry(p,adjustBudget());txt('entryLimit',limit.error?'—':(p.side==='short'?'≥ ':'≤ ')+price(limit.limit));txt('entryLimitNote',limit.error||('Для '+fmt.format(limit.q)+' контр. с учётом комиссии и проскальзывания.'));
 txt('entryTotal',good?'Комиссия за круг: '+money(m.fees)+' · стоимость пункта всех контрактов: '+money(m.en.q*m.sp.vpp):'—');
 txt('fullProfit',exGood?signed(m.total):'—',numericTone(exGood?m.total:NaN));txt('remainingQty',exGood?fmt.format(m.remaining)+' контр.':'—');txt('goalPrice',good&&m.goalPrice?price(m.goalPrice):'—');
 $('messages').replaceChildren();m.errors.forEach(x=>message(x));(m.exitErrors||[]).forEach(x=>message(x));
 if(good&&(!Number.isFinite(E.n(p.budget))||E.n(p.budget)<=0))message('Укажите положительный бюджет сделки.');
 else if(good&&m.risk>E.n(p.budget)+.01)message('Риск сделки превышает бюджет на '+money(m.risk-E.n(p.budget))+'.');
 if(good&&p.active&&d.valid&&!d.unknown&&d.remaining<-.01)message('Совокупный риск превышает дневной лимит на '+money(-d.remaining)+'.');
 if(good&&m.stress>m.risk&&m.stress>E.n(p.budget))message('При введённом дополнительном гэпе риск выше бюджета сделки.','warn');
 if(exGood)m.warnings.forEach(x=>message(x,'warn'));
 if(!p.active)message('Этот план не входит в дневной риск. Включите «Учитывать в риске» перед торговлей.','warn');
 for(let i=0;i<p.entries.length;i++){const r=good?m.entryRows.find(x=>x.i===i):null;txt('er'+i,r?money(r.risk):'—');txt('ec'+i,r?money(r.cum):'—')}
 for(let i=0;i<p.exits.length;i++){const r=exGood?m.exitRows.find(x=>x.i===i):null;txt('xp'+i,r?signed(r.pnl):'—',numericTone(r?.pnl));txt('xr'+i,r?fmt.format(r.remaining)+' контр.':'—');txt('xs'+i,r?signed(r.protectedPnl):'—',numericTone(r?.protectedPnl))}
 scenarios(m);
 const be=$('autoBe');be.disabled=!exGood||!m.exitRows?.length;
 $('addEntry').disabled=p.entries.length>=20;$('addExit').disabled=p.exits.length>=20;
 save();window.dispatchEvent(new Event('planchange'))
}
function adjustBudget(){const p=selected(),m=E.evaluate(p),d=E.daily(state,state.plans.map(plan=>({plan,m:E.evaluate(plan)})));
 if(!d.valid)return NaN;
 const other=state.plans.filter(x=>x.active&&x.id!==p.id).map(E.evaluate);
 if(other.some(x=>x.errors.length))return NaN;
 const otherRisk=other.reduce((sum,x)=>sum+x.risk,0);
 return Math.max(0,Math.min(E.n(p.budget),d.base-otherRisk))
}
function run(action){
 const p=selected();let r;switch(action){
 case 'solveStop':r=E.solveStop(p,adjustBudget());if(!r.error)p.stop=String(r.stop);break;
 case 'size':r=E.sizeToRisk(p,adjustBudget());if(!r.error)p.entries=r.entries;break;
 case 'autoTargets':r=E.autoTargets(p);if(!r.error)p.exits=r.exits;break;
 case 'autoBe':r=E.beStops(p);if(!r.error)p.exits=r.exits;break;
 }
 if(r?.error){toast(r.error);return}renderForm();toast(action==='size'?'Объём изменён. Проверьте количества на выходах.':action==='solveStop'?'Стоп рассчитан по меньшему из бюджетов сделки и свободного дневного риска.':r?.skipped?'Не все стопы можно перенести без пересечения цели.':'План пересчитан.')
}
const cme={MES:['Micro E-mini S&P 500',.25,1.25],ES:['E-mini S&P 500',.25,12.5],MNQ:['Micro E-mini Nasdaq-100',.25,.5],NQ:['E-mini Nasdaq-100',.25,5],MGC:['Micro Gold',.1,1],GC:['Gold',.1,10]};
const feed=new Map(),symKey=Market.key;
const preset=['GDH7','SFH7','NAH7','RBH7','MXH7','GDZ6','SFZ6','NAZ6'];
const fallback=[
 ['NAH7','NASD-3.27',null,1,null,'2027-03-19'],['NAZ6','NASD-12.26',null,1,null,'2026-12-18'],
 ['GDH7','GOLD-3.27',null,.1,null,'2027-03-19'],['GDZ6','GOLD-12.26',null,.1,null,'2026-12-18'],
 ['SFH7','SPYF-3.27',null,.01,null,'2027-03-19'],['SFZ6','SPYF-12.26',null,.01,null,'2026-12-18'],
 ['RBH7','RGBI-3.27',null,1,1,'2027-02-26'],['MXH7','MIX-3.27',null,25,25,'2027-03-18']];
let sourceDate='',busy=false;
const str=v=>v==null?'':String(v);
const moscow=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}):'';
const lookup=s=>refs.find(r=>symKey(r[0])===symKey(s))||fallback.find(r=>symKey(r[0])===symKey(s));
function fillCatalog(){
 const all=new Map([...fallback,...refs].map(r=>[symKey(r[0]),[r[0],r[1]]]));
 for(const [k,r] of feed)all.set(k,[r.id,r.name]);
 for(const [sym,row] of Object.entries(cme))if(!all.has(sym))all.set(sym,[sym,row[0]+' · CME']);
 const list=$('contracts');list.replaceChildren();
 for(const [value,name] of all.values()){const opt=document.createElement('option');opt.value=value;opt.label=name;list.append(opt)}
}
function marketFields(p,r,source){
 p.exchangeGO=str(r.margin);p.expiry=r.expiry;p.imtime=r.imtime;p.marketAt=r.stamp;
 p.specLabel=r.name;p.quote=str(r.last);p.quoteAt=r.time;p.marketSource=source;
 if(!p.lockSpec){p.tick=str(r.step);p.tickValue=str(r.value);p.currency='RUB'}
}
function useFallback(p,r){
 p.expiry=r[5]||'';p.specLabel=r[1];p.quote=str(r[2]);p.marketAt=sourceDate;p.marketSource='Справочник';
 if(!p.lockSpec){p.tick=str(r[3]);p.tickValue=str(r[4]);p.currency='RUB'}
}
function showMarket(p,metrics){
 const sym=symKey(p.symbol),r=feed.get(sym),value=Market.marginInfo(p),book=Market.book(state.plans);
 txt('marketTitle',[p.symbol,p.specLabel].filter(Boolean).join(' · ')||'Выберите контракт');
 txt('marketGO',E.pos(p.exchangeGO)?price(E.n(p.exchangeGO)):'—');
 txt('lastDay',p.expiry||'—');txt('lastPrice',E.pos(p.quote)?price(E.n(p.quote)):'—');
 txt('spread',price(r?.bid)+' / '+price(r?.ask));
 txt('planGO',money(value.total));txt('marginSource',!value.unit?'Укажите ГО вручную':value.manual?'По данным брокера':'По данным биржи');
 txt('bookGO',(book.unknown?'от ':'')+money(book.total)+(book.unknown?' · без ГО у '+book.unknown+' планов':''));
 const tech=metrics.filter(x=>x.plan.active&&/^(SF[HMUZ]\d|NA[HMUZ]\d|QQQF|SPYF|M?ES|M?NQ)$/.test(symKey(x.plan.symbol)));
 txt('equityRisk',tech.some(x=>x.m.errors.length)?'Проверьте планы':money(tech.reduce((a,x)=>a+x.m.risk,0)));
 txt('reference',[p.marketSource,p.marketAt&&('получено '+moscow(p.marketAt)+' МСК'),p.quoteAt&&('сделка '+p.quoteAt),p.imtime&&('расчёт ГО '+p.imtime),p.lockSpec&&'ручной шаг',p.marketSource==='Справочник'&&'справочная цена, без онлайн-ГО'].filter(Boolean).join(' · ')||'Данные вводятся вручную.');
 let notes=[];
 if(['NAZ6','SFZ6'].includes(sym))notes.push('18.12 в 19:00 МСК расчёт по NAV '+(sym==='NAZ6'?'QQQ за 17.12 × 41':'SPY за 17.12')+'. Цена исполнения не следует за пятничным движением США.');
 if(sym==='GDZ6')notes.push('Экспирация 18.12 в 14:00 МСК.');
 const today=new Date(Date.now()+10800000).toISOString().slice(0,10);
 if(/^\d{4}-\d{2}-\d{2}$/.test(p.expiry)&&p.expiry<=today)notes.unshift(p.expiry<today?'Торги завершены. Выберите другую серию.':'Сегодня последний день торгов. Проверьте время завершения.');
 if(p.marketAt&&Date.now()-Date.parse(p.marketAt)>3600000)notes.push('Снимок старше часа. Сверьте данные с терминалом.');
 if(p.marketSource&&p.marketSource!=='CME'&&!E.pos(p.exchangeGO))notes.push('Биржевое ГО недоступно.');
 txt('expiryHint',notes.join(' '));
 txt('extraQuotes',r?'Лот '+price(r.lot)+' · Границы цены '+price(r.low)+' — '+price(r.high)+' · Объём '+price(r.volume)+' · Открытые позиции '+price(r.oi)+' · Предыдущая расчётная цена '+price(r.settle):'Нет свежих данных по этому контракту.');
 $('useQuote').disabled=!E.pos(p.quote);$('symbol').placeholder=p.symbol||'Тикер или название';
 for(const b of $('quick').children)b.setAttribute('aria-pressed',String(b.dataset.sym===sym));
}
function changeSymbol(value){
 const raw=symKey(value);
 if(!raw||raw===symKey(selected().symbol)&&raw==='DEMO')return;
 const alias=refs.find(r=>symKey(r[1])===raw)||[...feed.values()].map(r=>[r.id,r.name]).find(r=>symKey(r[1])===raw);
 const sym=alias?symKey(alias[0]):raw;
 if(!/^[A-Z0-9._-]{1,24}$/.test(sym)){toast('Введите тикер, например NAH7.');return}
 let p=selected(),different=symKey(p.symbol)!==sym;
 const existing=state.plans.find(x=>symKey(x.symbol)===sym&&p.symbol);
 if(different&&existing){state.selected=existing.id;renderForm();toast('Открыт сохранённый план '+sym);return}
 const filled=p.entries.some(r=>E.pos(r.price)||E.pos(r.qty))||E.pos(p.stop)||p.exits.some(r=>E.pos(r.price)||E.pos(r.qty));
 if(different&&filled){
   if(state.plans.length>=30){toast('Уже открыто 30 планов.');return}
   const old=p;p=blankPlan();p.side=old.side;p.horizon=old.horizon;p.budget=old.budget;p.goal=old.goal;
   if(old.symbol==='DEMO')old.active=false;
   state.plans.push(p);state.selected=p.id;
 }
 if(different){
  Object.assign(p,{bias:'',breakout:'',retest:'',trigger:'',invalid:'',deadline:'',symbol:sym,brokerGO:'',exchangeGO:'',imtime:'',marketAt:'',marketSource:'',expiry:'',quote:'',quoteAt:'',specLabel:'',lockSpec:false,tick:'',tickValue:'',currency:'RUB'});
  if(!p.name||p.name==='Новая сделка')p.name=p.horizon==='day'?'Интрадей':'Среднесрочный';
 }
 const r=feed.get(sym),ref=lookup(sym);
 if(r){p.symbol=r.id;marketFields(p,r,r.source)}
 else if(ref){p.symbol=ref[0];if(different||!p.marketSource||p.marketSource==='Справочник')useFallback(p,ref)}
 else if(Object.hasOwn(cme,sym)){
   const [label,tick,val]=cme[sym];p.specLabel=label;p.marketSource='CME';
   if(!p.lockSpec){p.tick=String(tick);p.tickValue=String(val);p.currency='USD'}
 }
 renderForm();
 toast((different&&filled?'Отдельный план. ':'')+(r||ref?'Проверьте стоимость шага и ГО.':p.marketSource==='CME'?'Укажите курс и ГО брокера.':'Введите параметры вручную или обновите MOEX.'));
}
function applyMarketData(arr,source){
 for(const r of arr){r.source=source;feed.set(symKey(r.id),r)}
 for(const p of state.plans){
  const r=arr.find(x=>symKey(x.id)===symKey(p.symbol));
  if(r)marketFields(p,r,source)
 }
 fillCatalog();syncFields();
}
function syncFields(){
 const p=selected();for(const k of ['tick','tickValue','currency'])$(k).value=p[k];
 renderTabs();refresh();
}
async function loadMarket(){
 if(busy)return;
 busy=true;$('refreshAll').disabled=true;txt('feedStatus','Запрашиваю MOEX ISS и резервный справочник…');
 try{
  const fallbackLoad=fetch('../forts/reference.json',{cache:'no-store'}).then(r=>r.json()).then(data=>{
   if(!Array.isArray(data.rows))throw Error();
   refs=data.rows.filter(r=>Array.isArray(r)&&r.length>=6&&E.pos(r[3])&&E.pos(r[4]));sourceDate=data.received;
   fillCatalog();
   for(const p of state.plans){const ref=lookup(p.symbol);if(ref&&(!p.marketSource||p.marketSource==='Справочник'))useFallback(p,ref)}
   syncFields();
  });
  const [direct,backup]=await Promise.allSettled([Market.get(),fallbackLoad]);
  if(direct.status==='fulfilled'){
   const arr=direct.value;
   applyMarketData(arr,'MOEX ISS');
   const missing=state.plans.filter(p=>p.symbol&&p.symbol!=='DEMO'&&p.marketSource!=='CME'&&!arr.some(r=>symKey(r.id)===symKey(p.symbol)));
   txt('feedStatus','MOEX ISS · '+arr.length+' контрактов · '+moscow(arr[0].stamp)+' МСК. Возможна задержка.'+(missing.length?' Нет обновления для '+missing.map(p=>p.symbol).join(', ')+'. Сохранены предыдущие значения.':''));
  }else{
   txt('feedStatus','MOEX ISS не ответила. ГО не обновлено. '+(backup.status==='fulfilled'?'Резервный справочник от '+moscow(sourceDate)+' МСК. ':'')+'Можно ввести ГО брокера или загрузить снимок ISS.');
  }
 }finally{busy=false;$('refreshAll').disabled=false}
}
function startMarket(){
 $('downloadMoex').href=Market.url();
 for(const sym of preset){
  const b=document.createElement('button');b.textContent=sym;b.dataset.sym=sym;b.className='smallbtn';b.title=lookup(sym)[1];b.onclick=()=>changeSymbol(sym);$('quick').append(b)
 }
 $('symbol').onfocus=()=> $('symbol').select();
 $('symbol').onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();changeSymbol(ev.target.value)}};
 $('refreshAll').onclick=loadMarket;
 $('useQuote').onclick=()=>{
  const p=selected();if(!E.pos(p.quote))return;
  if(!p.entries.length)p.entries.push({price:'',qty:'0'});
  if(p.entries[0].price&&!confirm('Заменить первую цену входа на '+p.quote+'? Остальные уровни сохранятся.'))return;
  p.entries[0].price=p.quote;renderForm()
 };
 $('loadMoex').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
   if(file.size>5000000)throw Error();
   const arr=Market.parse(JSON.parse(await file.text()),new Date().toISOString());
   if(!arr.length)throw Error();
   applyMarketData(arr,'Файл ISS · время импорта');
   txt('feedStatus','Загружен файл ISS, контрактов '+arr.length+'. Проверьте дату расчёта ГО и время сделки.');
  }catch{toast('Нужен JSON со списком фьючерсов RFUD до 5 МБ.')}e.target.value=''
 };
 renderForm();loadMarket()
}

function addPlan(duplicate=false){
 if(state.plans.length>=30){toast('Максимум 30 планов.');return}
 const p=duplicate?JSON.parse(JSON.stringify(selected())):blankPlan();p.id=id();p.active=false;if(duplicate)p.name=(p.name||'Сделка')+' · копия';state.plans.push(p);state.selected=p.id;renderForm();toast(duplicate?'Копия создана без учёта в дневном риске.':'Новый план создан.')
}
function plain(p){
 const m=E.evaluate(p);let lines=[p.name+' | '+p.symbol+' | '+(p.side==='long'?'ЛОНГ':'ШОРТ')+' | '+(p.horizon==='day'?'Интрадей':'Среднесрочный'), 'Шаг '+p.tick+' · стоимость '+p.tickValue+' '+p.currency,'Входы: '+p.entries.map(r=>r.qty+' × '+r.price).join(' / '),'Начальный стоп: '+p.stop,'Выходы: '+p.exits.map(r=>r.qty+' × '+r.price+(r.stop?' → стоп '+r.stop:'')).join(' / ')];
 if(m.errors.length)lines.push('Ошибка: '+m.errors.join(' '));else{lines.push('Объём '+m.en.q+' · Средняя '+price(m.en.avg),'Риск '+money(m.risk)+' · стресс '+money(m.stress));if(m.exitErrors.length)lines.push('Ошибка целей: '+m.exitErrors.join(' '));else lines.push('Сценарий '+signed(m.total)+' · '+m.ratio.toFixed(2)+'R')}
 return lines.join('\n');
}
document.addEventListener('input',ev=>{
 const el=ev.target;const p=selected();if(el.dataset.global){state[el.dataset.global]=el.value;refresh()}
 else if(el.dataset.plan){p[el.dataset.plan]=el.type==='checkbox'?el.checked:el.value;if(['tick','tickValue','currency'].includes(el.dataset.plan)){p.lockSpec=true;$('lockSpec').checked=true}if(['name','symbol','active'].includes(el.dataset.plan))renderTabs();refresh()}
 else if(el.dataset.kind){const row=p[el.dataset.kind][+el.dataset.index];if(row){row[el.dataset.field]=el.value;refresh()}}
});
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.select){state.selected=b.dataset.select;renderForm();return}
 if(b.dataset.remove){const p=selected();p[b.dataset.remove].splice(+b.dataset.index,1);renderForm();return}
 switch(b.id){
 case 'addPlan':addPlan();break;case 'duplicate':addPlan(true);break;
 case 'removePlan':if(state.plans.length>1&&confirm('Удалить выбранный план?')){state.plans=state.plans.filter(p=>p.id!==state.selected);state.selected=state.plans[0].id;renderForm()}break;
 case 'addEntry':if(selected().entries.length<20){selected().entries.push({price:'',qty:'0'});renderForm()}break;
 case 'addExit':if(selected().exits.length<20){selected().exits.push({price:'',qty:'0',stop:''});renderForm()}break;
 case 'solveStop':case 'size':case 'autoTargets':case 'autoBe':run(b.id);break;
 case 'applySpec':changeSymbol($('symbol').value);break;
 case 'generateEntries':{const r=E.entryLadder(selected(),$('ladderStart').value,$('ladderEnd').value,$('ladderSteps').value,$('ladderQty').value);
  if(r.error){toast(r.error);break}selected().entries=r.entries;renderForm();toast('Лесенка создана. Проверьте стоп и выходы.');break}
 case 'newDay':if(confirm('Сбросить фактический результат дня? Лимиты и планы сохранятся.')){state.date=dateKey();state.realized='0';renderForm()}break;
 case 'copy':{const text=plain(selected());if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>toast('План скопирован.')).catch(()=>toast('Копирование недоступно. Используйте экспорт JSON.'));else toast('Копирование недоступно. Используйте экспорт JSON.');break}
 case 'export':{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='trade-plan-'+state.date+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);break}
 }
});
$('import').addEventListener('change',async ev=>{
 const file=ev.target.files[0];if(!file)return;try{if(file.size>1000000)throw Error('Файл слишком большой.');const next=normalize(JSON.parse(await file.text()));if(confirm('Заменить текущие локальные планы загруженными?')){state=next;renderForm();toast('Планы загружены.')}}catch(e){toast(e.message||'Не удалось открыть JSON.')}ev.target.value='';
});
startMarket();
