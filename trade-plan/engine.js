/* Trade Plan: deterministic scenario calculations, no exchange execution. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TradeEngine=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const EPS=1e-8;
const n=x=>typeof x==='number'?x:(String(x??'').trim()===''?NaN:Number(String(x).replace(/\s/g,'').replace(',','.')));
const num=(x,def=0)=>Number.isFinite(n(x))?n(x):def;
const pos=x=>Number.isFinite(n(x))&&n(x)>0;
const nonneg=x=>Number.isFinite(n(x))&&n(x)>=0;
const integer=x=>nonneg(x)&&Number.isSafeInteger(n(x));
const aligned=(x,t)=>Number.isFinite(x)&&Math.abs(x/t-Math.round(x/t))<1e-6;
const clean=x=>Number(x.toPrecision(14));
const snap=(p,t,how='round')=>clean((how==='ceil'?Math.ceil(p/t-1e-7):how==='floor'?Math.floor(p/t+1e-7):Math.round(p/t))*t);
const sideOf=p=>p.side==='short'?-1:1;
function spec(p){
 const tick=n(p.tick),fx=p.currency==='USD'?n(p.fx):1,tickValue=n(p.tickValue)*fx;
 const fields=[p.tick,p.tickValue,fx];
 if(!fields.every(pos)||![p.fee,p.entrySlip,p.stopSlip,p.targetSlip,p.gap].every(nonneg)||![p.entrySlip,p.stopSlip,p.targetSlip,p.gap].every(integer))return null;
 const vpp=tickValue/tick;
 if(!Number.isFinite(vpp)||vpp<=0)return null;
 return {tick,tickValue,vpp,fee:n(p.fee),e:n(p.entrySlip),s:n(p.stopSlip),t:n(p.targetSlip),gap:n(p.gap),d:sideOf(p)};
}
function entries(p,sp){
 let errors=[],legs=[],q=0,total=0;
 for(const [i,r] of p.entries.entries()){
  if(!integer(r.qty)){errors.push('Вход '+(i+1)+': объём должен быть целым неотрицательным.');continue}
  const qty=n(r.qty);if(qty===0)continue;
  const price=n(r.price);
  if(!pos(price)||!aligned(price,sp.tick)){errors.push('Вход '+(i+1)+': цена должна быть положительной и кратной шагу.');continue}
  legs.push({i,price,qty});q+=qty;total+=price*qty;
 }
 if(!q)errors.push('Добавьте хотя бы один вход с ненулевым объёмом.');
 return {errors,legs,q,avg:q?total/q:NaN}
}
const unitPnl=(sp,avg,exit,slip)=>sp.d*(exit-avg)*sp.vpp-(sp.e+slip)*sp.tickValue-sp.fee;
const stopPnl=(sp,avg,stop,qty)=>qty*unitPnl(sp,avg,stop,sp.s);
function evaluate(p){
 const errors=[],warnings=[],sp=spec(p);
 if(!sp)return {errors:['Проверьте шаг, стоимость шага, валютный курс, комиссию и целые неотрицательные значения проскальзывания.'],warnings};
 const en=entries(p,sp);errors.push(...en.errors);
 const stop=n(p.stop);
 if(!pos(stop)||!aligned(stop,sp.tick))errors.push('Начальный стоп должен быть положительным и кратным шагу.');
 if(en.legs.some(l=>sp.d*(l.price-stop)<=EPS))errors.push('Начальный стоп должен находиться за каждым входом, а не между ступенями.');
 if(errors.length)return {errors,warnings,sp,en};
 const {q,avg,legs}=en, risk=-stopPnl(sp,avg,stop,q),stress=risk+q*sp.gap*sp.tickValue;
 if(!Number.isFinite(risk)||risk<=0)return {errors:['Невозможно рассчитать положительный риск.'],warnings,sp,en};
 let cum=0,entryRows=legs.map(l=>{const r=-stopPnl(sp,l.price,stop,l.qty);cum+=r;return {...l,risk:r,cum}});
 let remaining=q,real=0,previousStop=stop,previousPrice=null,exitRows=[],exitErrors=[];
 const extreme=sp.d===1?Math.max(...legs.map(l=>l.price)):Math.min(...legs.map(l=>l.price));
 for(const [i,row] of p.exits.entries()){
  if(!integer(row.qty)){exitErrors.push('Выход '+(i+1)+': объём должен быть целым неотрицательным.');continue}
  const qty=n(row.qty);if(qty===0)continue;
  const price=n(row.price);
  if(!pos(price)||!aligned(price,sp.tick)){exitErrors.push('Выход '+(i+1)+': цена должна быть положительной и кратной шагу.');continue}
  if(sp.d*(price-extreme)<=EPS||previousPrice!==null&&sp.d*(price-previousPrice)<=EPS){exitErrors.push('Выход '+(i+1)+': цели должны идти дальше всех входов и расширяться последовательно.');continue}
  if(qty>remaining){exitErrors.push('Выход '+(i+1)+': объём превышает остаток позиции.');continue}
  const newStop=String(row.stop??'').trim()===''?previousStop:n(row.stop);
  if(remaining>qty&&(!pos(newStop)||!aligned(newStop,sp.tick)||sp.d*(newStop-previousStop)<-EPS||sp.d*(price-newStop)<=EPS)){
   exitErrors.push('Выход '+(i+1)+': новый стоп нельзя отдалять от цены или ставить за достигнутой целью.');continue
  }
  const pnl=qty*unitPnl(sp,avg,price,sp.t);real+=pnl;remaining-=qty;
  if(remaining)previousStop=newStop;
  const protectedPnl=real+(remaining?stopPnl(sp,avg,previousStop,remaining):0);
  exitRows.push({i,price,qty,pnl,real,remaining,stop:remaining?previousStop:null,protectedPnl});
  previousPrice=price;
 }
 if(remaining)warnings.push('После целей остаётся '+remaining+' контр.; итоговый сценарий включает закрытие остатка по последнему стопу.');
 const tail=remaining?stopPnl(sp,avg,previousStop,remaining):0;
 const total=real+tail;
 const goal=n(p.goal);
 const goalPrice=pos(goal)?snap(avg+sp.d*(goal/q+sp.fee+(sp.e+sp.t)*sp.tickValue)/sp.vpp,sp.tick,sp.d===1?'ceil':'floor'):null;
 if(goalPrice!==null&&goalPrice<=0)warnings.push('Целевой доход требует неположительной цены: проверьте параметры.');
 return {errors,warnings,exitErrors,sp,en,entryRows,exitRows,risk,stress,remaining,total,real,tail,ratio:total/risk,goalPrice:goalPrice>0?goalPrice:null,stop,fees:q*sp.fee,breakEven:snap(avg+sp.d*(sp.fee+(sp.e+sp.s)*sp.tickValue)/sp.vpp,sp.tick,sp.d===1?'ceil':'floor')};
}
function solveStop(p,budget){
 const sp=spec(p);if(!sp||!pos(budget))return {error:'Укажите корректные параметры и положительный бюджет.'};
 const en=entries(p,sp);if(en.errors.length)return {error:en.errors.join(' ')};
 const raw=en.avg-sp.d*(n(budget)/en.q-sp.fee-(sp.e+sp.s)*sp.tickValue)/sp.vpp;
 const stop=snap(raw,sp.tick,sp.d===1?'ceil':'floor');
 if(!pos(stop)||en.legs.some(l=>sp.d*(l.price-stop)<=EPS))return {error:'При таком объёме бюджет не позволяет поставить стоп за всеми входами. Уменьшите объём или увеличьте допустимый риск.'};
 return {stop,risk:-stopPnl(sp,en.avg,stop,en.q)}
}
function maxEntry(p,budget){
 const sp=spec(p),stop=n(p.stop),q=p.entries.reduce((a,r)=>a+(integer(r.qty)?n(r.qty):NaN),0);
 if(!sp||!pos(budget)||!pos(stop)||!aligned(stop,sp.tick)||!Number.isSafeInteger(q)||!q)return {error:'Для допустимой средней цены нужны стоп, бюджет и положительный целый суммарный объём.'};
 const raw=stop+sp.d*(n(budget)/q-sp.fee-(sp.e+sp.s)*sp.tickValue)/sp.vpp;
 const limit=snap(raw,sp.tick,sp.d===1?'floor':'ceil');
 if(!pos(limit)||sp.d*(limit-stop)<=EPS)return {error:'При таком объёме даже минимальная дистанция до стопа не вмещается в бюджет.'};
 return {limit,q}
}
function entryLadder(p,start,end,steps,qty){
 const sp=spec(p);start=n(start);end=n(end);steps=n(steps);qty=n(qty);
 if(!sp||!pos(start)||!pos(end)||!Number.isSafeInteger(steps)||steps<2||steps>20||!Number.isSafeInteger(qty)||qty<steps)return {error:'Укажите две положительные цены, от 2 до 20 ступеней и объём не меньше числа ступеней.'};
 const a=snap(start,sp.tick),b=snap(end,sp.tick),rows=[];
 for(let i=0;i<steps;i++){
  const price=snap(a+(b-a)*i/(steps-1),sp.tick);
  if(i&&Math.abs(price-n(rows[i-1].price))<sp.tick*.5)return {error:'Диапазон слишком узкий: после округления цены ступеней совпадают.'};
  rows.push({price:String(price),qty:String(Math.floor(qty/steps)+(i<qty%steps?1:0))});
 }
 return {entries:rows}
}
function sizeToRisk(p,budget){
 const m=evaluate(p);if(m.errors.length||!pos(budget))return {error:m.errors.join(' ')||'Введите положительный бюджет.'};
 const factor=n(budget)/m.risk;
 const rows=p.entries.map((r,i)=>{
  const leg=m.entryRows.find(l=>l.i===i);
  if(!leg)return {price:r.price,qty:0};
  const scaled=leg.qty*factor;
  return {price:r.price,qty:Math.floor(scaled+EPS),fraction:scaled-Math.floor(scaled+EPS),cost:leg.risk/leg.qty,index:i};
 });
 if(rows.some(r=>!Number.isSafeInteger(r.qty)))return {error:'Слишком большой объём.'};
 let used=rows.reduce((s,r)=>s+r.qty*(r.cost||0),0);
 for(const r of rows.filter(r=>r.cost&&r.fraction>EPS).sort((a,b)=>b.fraction-a.fraction)){
  if(used+r.cost<=n(budget)+EPS){r.qty++;used+=r.cost}
 }
 if(!rows.some(r=>r.qty))return {error:'Даже один контракт не помещается в бюджет при таком стопе.'};
 return {entries:rows.map(({price,qty})=>({price:String(price),qty:String(qty)})),risk:used}
}
function autoTargets(p,multipliers=[1,2,3]){
 const m=evaluate(p);if(m.errors.length)return {error:m.errors.join(' ')};
 const {sp,en,risk}=m;
 const q=en.q;
 const alloc=q===1?[1]:q===2?[1,1]:[Math.floor(q/2),Math.floor((q-Math.floor(q/2))/2),q-Math.floor(q/2)-Math.floor((q-Math.floor(q/2))/2)];
 const perRisk=risk/q,far=sp.d===1?Math.max(...en.legs.map(l=>l.price)):Math.min(...en.legs.map(l=>l.price));
 let prev=far;
 const exits=alloc.map((qty,i)=>{
  let raw=en.avg+sp.d*(perRisk*multipliers[i]+sp.fee+(sp.e+sp.t)*sp.tickValue)/sp.vpp;
  if(sp.d*(raw-prev)<sp.tick)raw=prev+sp.d*sp.tick;
  const price=snap(raw,sp.tick,sp.d===1?'ceil':'floor');prev=price;
  return {price:String(price),qty:String(qty),stop:''}
 });
 if(exits.some(r=>!pos(r.price)))return {error:'При таком стопе цели выходят за допустимые положительные цены.'};
 return {exits}
}
function beStops(p){
 const m=evaluate({...p,exits:p.exits.map(r=>({...r,stop:''}))});
 if(m.errors.length||m.exitErrors.length)return {error:[...m.errors,...(m.exitErrors||[])].join(' ')};
 const {sp,en}=m;let previous=m.stop,skipped=0;
 const exits=p.exits.map((r,i)=>{
  const row=m.exitRows.find(x=>x.i===i);if(!row||!row.remaining)return {...r,stop:''};
  // Overall trade breakeven, including the realized tranche and residual costs.
  const raw=en.avg+sp.d*(sp.fee+(sp.e+sp.s)*sp.tickValue-row.real/row.remaining)/sp.vpp;
  const candidate=snap(raw,sp.tick,sp.d===1?'ceil':'floor');
  if(!pos(candidate)||sp.d*(row.price-candidate)<=EPS){skipped++;return {...r,stop:String(previous)}}
  const tighter=sp.d*(candidate-previous)>0?candidate:previous;previous=tighter;
  return {...r,stop:String(tighter)}
 });
 return {exits,skipped}
}
function daily(s,metrics){
 const valid=[s.dailyLimit,s.externalRisk,s.buffer,s.dailyGoal].every(nonneg)&&Number.isFinite(n(s.realized));
 const included=metrics.filter(x=>x.plan.active);
 const unknown=included.filter(x=>x.m.errors.length).length;
 const base=valid?n(s.dailyLimit)+Math.min(0,n(s.realized))-n(s.externalRisk)-n(s.buffer):NaN;
 const risk=included.reduce((a,x)=>a+(x.m.risk||0),0);
 const stress=included.reduce((a,x)=>a+(x.m.stress||0),0);
 const target=included.reduce((a,x)=>a+(!x.m.errors.length&&!x.m.exitErrors?.length?x.m.total:0),0);
 return {valid,unknown,base,risk,stress,remaining:valid&&!unknown?base-risk:NaN,target,targetUnknown:included.some(x=>x.m.errors.length||x.m.exitErrors?.length)};
}
return {n,num,pos,integer,aligned,snap,spec,evaluate,solveStop,maxEntry,entryLadder,sizeToRisk,autoTargets,beStops,daily}
});
