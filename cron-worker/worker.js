export class EventsLock {
  constructor(ctx, env) { this.env = env; this.busy = false; }

  async fetch(request) {
    if (this.busy) return Response.json({ skipped: true });
    this.busy = true;
    try {
      const path = new URL(request.url).pathname;
      const headers = { Authorization: `Bearer ${this.env.EVENTS_CRON_SECRET}` };

      if(path === '/refresh/channels'){
        const r=await fetch(`${this.env.EVENTS_SITE_URL}/api/channels`,{method:'POST',headers});
        const body=await r.text();console.log('[CHANNELS]',r.status,body);return new Response(body,{status:r.status});
      }
      if (path === '/refresh/events') {
        const response = await fetch(`${this.env.EVENTS_SITE_URL}/api/events-snapshot`, {
          method: 'POST', headers
        });
        const body = await response.text();
        console.log('[EVENTS CRON]', response.status, body);
        return new Response(body, { status: response.status });
      }

      if (path === '/refresh/vod') {
        const summary = await fetch(`${this.env.EVENTS_SITE_URL}/api/vod-summary`, {
          method: 'POST', headers
        });
        const summaryBody = await summary.text();
        console.log('[VOD CRON]', summary.status, summaryBody);

        const identity = await fetch(`${this.env.EVENTS_SITE_URL}/api/vod-identities`, {
          method: 'POST', headers
        });
        const identityBody = await identity.text();
        console.log('[IDENTITIES]', identity.status, identityBody);

        const ok = summary.ok && identity.ok;
        return Response.json({ summary: summary.status, identities: identity.status }, { status: ok ? 200 : 502 });
      }

      return new Response('Not found', { status: 404 });
    } finally {
      this.busy = false;
    }
  }
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      if(event.cron==='* * * * *'){
        const r=await fetch(`${env.EVENTS_SITE_URL}/api/stream-generation?kind=vod`,{cache:'no-store'});
        await r.text();
        const c=await env.EVENTS_LOCK.get(env.EVENTS_LOCK.idFromName('/refresh/channels')).fetch('https://internal/refresh/channels');
        await c.text();return;
      }
      const path = event.cron === '*/15 * * * *' ? '/refresh/events' : '/refresh/vod';
      const response = await env.EVENTS_LOCK.get(env.EVENTS_LOCK.idFromName(path))
        .fetch(`https://internal${path}`);
      if (!response.ok) throw Error(`Snapshot HTTP ${response.status}`);
      await response.text();
    })());
  }
};
