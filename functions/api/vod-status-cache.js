// Shared D1 state: refresh at most once/minute; expire after 10 minutes without confirmation.
const MINUTE=60000, TTL=600000;
const pending=new WeakMap();
export async function cachedVodStatus(env,probe){
 if(!env.DB)return await probe();
 if(pending.has(env.DB))return pending.get(env.DB);
 const task=(async()=>{
  const db=env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS vod_status_cache_v2 (id INTEGER PRIMARY KEY, valid INTEGER, version TEXT, confirmed INTEGER NOT NULL DEFAULT 0, attempted INTEGER NOT NULL DEFAULT 0)').run();
  await db.prepare('INSERT OR IGNORE INTO vod_status_cache_v2(id) VALUES(1)').run();
  const read=()=>db.prepare('SELECT * FROM vod_status_cache_v2 WHERE id=1').first();
  let row=await read(), now=Date.now();
  if(now-row.attempted>=MINUTE){
   const claim=await db.prepare('UPDATE vod_status_cache_v2 SET attempted=? WHERE id=1 AND attempted<=?').bind(now,now-MINUTE).run();
   if(claim.meta.changes){
    const v=await probe();
    if(v&&(v.valid===false||(v.valid===true&&v.version))){
     await db.prepare('UPDATE vod_status_cache_v2 SET valid=?,version=?,confirmed=? WHERE id=1 AND attempted=?').bind(v.valid?1:0,v.valid?String(v.version):null,Date.now(),now).run();
    }
   }
   row=await read();
  }
  if(!row.confirmed||Date.now()-row.confirmed>=TTL)return null;
  return {valid:row.valid===1,version:row.version,confirmedAt:row.confirmed};
 })();
 pending.set(env.DB,task);
 try{return await task;}finally{pending.delete(env.DB);}
}
