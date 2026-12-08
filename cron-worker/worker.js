export class EventsLock {
  constructor(ctx,env){this.env=env;this.busy=false;}
  async fetch(){
    if(this.busy)return Response.json({skipped:true});
    this.busy=true;
    try{
      const response=await fetch(`${this.env.EVENTS_SITE_URL}/api/events-snapshot`,{
        method:'POST',headers:{Authorization:`Bearer ${this.env.EVENTS_CRON_SECRET}`}
      });
      const body=await response.text();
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
