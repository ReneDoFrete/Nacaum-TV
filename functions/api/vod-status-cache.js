const MINUTE=60000, TTL=600000;
export async function cachedVodStatus(env,probe){
 const db=env.DB;
 if(!db)throw Error('Binding D1 DB ausente');
 const read=()=>db.prepare('SELECT * FROM vod_status_cache_v2 WHERE id=1').first();
 let row;
 try{row=await read();}catch(e){
  await db.prepare('CREATE TABLE IF NOT EXISTS vod_status_cache_v2 (id INTEGER PRIMARY KEY, valid INTEGER, version TEXT, confirmed INTEGER NOT NULL DEFAULT 0, attempted INTEGER NOT NULL DEFAULT 0)').run();
 }
 if(!row){await db.prepare('INSERT OR IGNORE INTO vod_status_cache_v2(id) VALUES(1)').run();row=await read();}
 const now=Date.now();
 // D1 coordinates requests; never share a fetch Promise across Workers requests.
 if(now-row.attempted>=MINUTE){
  try{
   const claim=await db.prepare('UPDATE vod_status_cache_v2 SET attempted=? WHERE id=1 AND attempted<=?').bind(now,now-MINUTE).run();
   if(claim.meta.changes){
    const v=await probe();
    if(v&&(v.valid===false||(v.valid===true&&v.version))){
     await db.prepare('UPDATE vod_status_cache_v2 SET valid=?,version=?,confirmed=? WHERE id=1 AND attempted=?').bind(v.valid?1:0,v.valid?String(v.version):null,Date.now(),now).run();
    }else console.warn('[VOD status] Verificação indisponível; mantendo confirmação anterior');
   }
  }catch(e){console.warn('[VOD status] Revalidação falhou:',e.message);}
  try{row=await read()||row;}catch(e){console.warn('[VOD status] Releitura falhou:',e.message);}
 }
 if(!row.confirmed||Date.now()-row.confirmed>=TTL)return null;
 return {valid:row.valid===1,version:row.version,confirmedAt:row.confirmed};
}
