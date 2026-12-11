// Validação centralizada do VOD: usa o status real do serviço de credenciais
// via sincronizador VouVer, além do estado do sincronizador de filmes/séries.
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
export async function vodAvailable(env){
 if(!env.VOUVER_SYNC_URL||!env.VOUVER_TOKEN)return false;
 try{
  // Leitura somente do cabeçalho: não baixa os milhares de canais na API do VOD.
  const [v,live]=await Promise.all([
   extra(env,'/version'),
   fetch(env.VOUVER_SYNC_URL,{headers:{Authorization:'Bearer '+env.VOUVER_TOKEN},signal:AbortSignal.timeout(10000),cache:'no-store'})
  ]);
  const active=live.ok&&live.headers.get('X-VOD-Valid')==='true';
  await live.body?.cancel();
  // Compatível também com /version Python legado ({version}), após atualizar o vouver-sync.
  return !!(active&&v?.version&&v.valid!==false);
 }catch{return false;}
}
export async function onRequestGet({env,request}){
 const p=new URL(request.url).searchParams,details=p.has('title')||p.has('id');
 return Response.json(await extra(env,details?'/sources':'/catalog',p.toString())||(details?{}:[]),{headers:{'Cache-Control':'no-store'}});
}
