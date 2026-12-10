export class EventsLock {
  constructor(ctx,env){this.env=env;this.busy=false;}
  async fetch(){
    if(this.busy)return Response.json({skipped:true});
    this.busy=true;
    try{
      const vod=fetch(`${this.env.EVENTS_SITE_URL}/api/vod-summary`,{method:'POST',headers:{Authorization:`Bearer ${this.env.EVENTS_CRON_SECRET}`}}).then(async r=>{console.log('[VOD CRON]',r.status,await r.text())}).catch(e=>console.error('[VOD CRON]',e.message));
      const response=await fetch(`${this.env.EVENTS_SITE_URL}/api/events-snapshot`,{
        method:'POST',headers:{Authorization:`Bearer ${this.env.EVENTS_CRON_SECRET}`}
      });
      const body=await response.text();
      await vod;
      const identity=await fetch(`${this.env.EVENTS_SITE_URL}/api/vod-identities`,{method:"POST",headers:{Authorization:`Bearer ${this.env.EVENTS_CRON_SECRET}`}});console.log("[IDENTITIES]",identity.status,await identity.text());
      console.log('[EVENTS CRON]',response.status,body);
      return new Response(body,{status:response.status});
    }finally{this.busy=false;}
  }
}
export default {
  async scheduled(event,env,ctx){
    ctx.waitUntil((async()=>{
      const response=await env.EVENTS_LOCK.get(env.EVENTS_LOCK.idFromName('events')).fetch('https://internal/refresh');
      if(!response.ok)throw Error(`Snapshot HTTP ${response.status}`);
      await response.text();
    })());
  }
};
