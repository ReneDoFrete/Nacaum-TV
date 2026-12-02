import { fetchFotmobGuide } from './fotmob-source.js';
export async function onRequestGet({env}) {
 try {return Response.json(await fetchFotmobGuide(env),{headers:{'Cache-Control':'public, max-age=60'}});}
 catch(e){return Response.json({error:'Falha ao consultar FotMob',detail:e.message},{status:502});}
}
