/* Public exchange data only. Budgets, positions and orders never enter requests. */
(function(root,make){
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.Market=api;
})(globalThis,()=>{
  const base='https://iss.moex.com/iss/engines/futures/markets/forts/boards/RFUD/securities';
  const params='?iss.meta=off&iss.only=securities,marketdata&limit=1000';
  const key=s=>String(s||'').trim().toUpperCase();
  const number=v=>v==null||v===''||!Number.isFinite(+v)?null:+v;
  const positive=v=>number(v)>0?+v:null;
  function rows(block){
    if(Array.isArray(block))return block;
    if(!Array.isArray(block?.data)||!Array.isArray(block.columns))return [];
    return block.data.map(row=>Object.fromEntries(block.columns.map((k,i)=>[k,row[i]])));
  }
  function parse(data,stamp){
    const quotes=new Map(rows(data.marketdata).map(q=>[key(q.SECID),q]));
    return rows(data.securities).filter(s=>s.SECID&&(!s.BOARDID||s.BOARDID==='RFUD')&&positive(s.MINSTEP)&&positive(s.STEPPRICE)).map(s=>{
      const q=quotes.get(key(s.SECID))||{};
      return {id:s.SECID,name:s.SHORTNAME||s.SECID,step:+s.MINSTEP,value:+s.STEPPRICE,
        margin:positive(s.INITIALMARGIN),imtime:s.IMTIME||'',expiry:s.LASTTRADEDATE||'',
        lot:positive(s.LOTVOLUME),low:number(s.LOWLIMIT),high:number(s.HIGHLIMIT),
        bid:positive(q.BID),ask:positive(q.OFFER),last:positive(q.LAST),settle:positive(s.PREVSETTLEPRICE),
        volume:number(q.VOLTODAY),oi:number(q.OPENPOSITION),
        time:[q.TRADEDATE||String(q.SYSTIME||'').slice(0,10),q.TIME].filter(Boolean).join(' '),
        stamp};
    });
  }
  const url=s=>base+(s?'/'+encodeURIComponent(s):'')+'.json'+params;
  async function get(sym=''){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
    try{
      const res=await fetch(url(sym),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(!res.ok)throw Error('HTTP '+res.status);
      const data=parse(await res.json(),new Date().toISOString());
      if(!data.length)throw Error('Нет параметров');
      return data;
    }finally{clearTimeout(timer)}
  }
  function marginInfo(p){
    const qs=p.entries.map(r=>Number(String(r.qty).replace(/\s/g,'')));
    const qty=qs.every(q=>Number.isSafeInteger(q)&&q>=0)?qs.reduce((a,b)=>a+b,0):null;
    const manual=String(p.brokerGO||'').trim();
    const unit=manual?positive(manual.replace(/\s/g,'').replace(',','.')):positive(p.exchangeGO);
    return {manual:!!manual,unit,qty,total:unit&&qty!==null?qty*unit:null}
  }
  function book(plans){
    let total=0,unknown=0;
    for(const plan of plans.filter(p=>p.active)){
      const m=marginInfo(plan);
      if(m.total===null||!m.qty)unknown++;else total+=m.total;
    }
    return {total,unknown}
  }
  return {key,url,parse,get,marginInfo,book};
});
