// O serviço VOD valida suas próprias credenciais e geração.
export async function vodFetch(env,path,params='',headers={},method='GET'){
 if(!env.VOD_SYNC_URL||!env.VOUVER_TOKEN)return null;
 return fetch(env.VOD_SYNC_URL.replace(/\/$/,'')+path+(params?'?'+params:''),{
  method,headers:{...headers,Authorization:'Bearer '+env.VOUVER_TOKEN},
  signal:AbortSignal.timeout(20000),cache:'no-store'
 });
}
export async function extra(env,path,params=''){
 try{
  if(path!=='/version'&&!await vodAvailable(env))return null;
  const r=await vodFetch(env,path,params);
  return r?.ok?await r.json():null;
 }catch{return null;}
}
// Estado compartilhado entre regiões; falhas de transporte não equivalem a credenciais inválidas.
export async function vodStatus(env){
 const now=Date.now();let db=env.DB,row=null;
 try{
  await db.prepare('CREATE TABLE IF NOT EXISTS vod_validation (id INTEGER PRIMARY KEY, checked INTEGER NOT NULL, valid INTEGER NOT NULL, version TEXT, failures INTEGER NOT NULL)').run();
  row=await db.prepare('SELECT * FROM vod_validation WHERE id=1').first();
 }catch(e){console.warn('[VOD] validation storage',e.message);db=null;}
 const result=r=>({valid:!!r.valid&&r.failures<11,version:r.valid&&r.failures<11?r.version:null,failures:r.failures,uncertain:r.failures>0});
 if(row&&now-row.checked<60000)return result(row);
 const v=await extra(env,'/version');
 const confirmed=v?.valid===false||v?.valid===true&&!!v.version;
 const next={checked:now,valid:confirmed?Number(v.valid):Number(row?.valid||0),version:confirmed?(v.valid?String(v.version):null):(row?.version||null),failures:confirmed?0:(row?.failures||0)+1};
 if(db)try{
  await db.prepare('INSERT INTO vod_validation(id,checked,valid,version,failures) VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,valid=excluded.valid,version=excluded.version,failures=excluded.failures WHERE vod_validation.checked <= excluded.checked-60000').bind(next.checked,next.valid,next.version,next.failures).run();
  const saved=await db.prepare('SELECT * FROM vod_validation WHERE id=1').first();if(saved)return result(saved);
 }catch(e){console.warn('[VOD] validation write',e.message);}
 return result(next);
}
export async function vodAvailable(env){return (await vodStatus(env)).valid;}
export async function onRequestGet({env,request}){
 const p=new URL(request.url).searchParams,details=p.has('title')||p.has('id');
 return Response.json(await extra(env,details?'/sources':'/catalog',p.toString())||(details?{}:[]),{headers:{'Cache-Control':'no-store'}});
}
