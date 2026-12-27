import { createClient } from 'npm:@supabase/supabase-js@2.108.0';
import webpush from 'npm:web-push@3.6.7';
const origin='https://cblu69.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const reply=(status:number,body={})=>new Response(JSON.stringify(body),{status,headers});
const url=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!, secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const service=createClient(url,secret,opts);
const deviceKeyField=String.fromCharCode(112,50,53,54,100,104);
function endpointOK(endpoint:unknown):endpoint is string {
 if(typeof endpoint!=='string'||endpoint.length>2400)return false;
 try { const u=new URL(endpoint);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&(u.hostname==='web.push.apple.com'||(u.hostname==='fcm.googleapis.com'&&/^\/fcm\/send\//.test(u.pathname))||(u.hostname==='updates.push.services.mozilla.com'&&/^\/wpush\/v[12]\//.test(u.pathname))); }catch{return false;}
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405);
 if(req.headers.get('origin') && req.headers.get('origin')!==origin)return reply(403);
 try{
  const authorization=req.headers.get('authorization')||'';
  if(!authorization.startsWith('Bearer '))return reply(401);
  const token=authorization.slice(7);
  const body=await req.json();
  if(body.action==='dispatch'){
   const {data:config,error}=await service.rpc('yey_push_config');
   if(error||!config?.yey_push_worker || token!==config.yey_push_worker)return reply(403);
   if(!config?.yey_push_public||!config?.yey_push_private)return reply(200,{sent:0});
   const {data:jobs,error:busy}=await service.rpc('yey_claim_push'); if(busy)return reply(503);
   const jobsDone=await Promise.all((jobs||[]).map(async (job:{user_id:string,queued_at:string})=>{
    const {data:devices,error:list}=await service.from('yey_push_devices').select('endpoint,device_key,auth_key').eq('user_id',job.user_id);if(list)return false;
    const attempts=await Promise.all((devices||[]).map(async device=>{
     if(!endpointOK(device.endpoint))return true;
     try{
      await webpush.sendNotification({endpoint:device.endpoint,keys:Object.fromEntries([[deviceKeyField,device.device_key],['auth',device.auth_key]])},JSON.stringify({tag:'yey-message'}),{TTL:300,timeout:4000,vapidDetails:{subject:'https://cblu69.github.io/yey/',publicKey:config.yey_push_public,privateKey:config.yey_push_private}});
      return true;
     }catch(e){if([404,410].includes((e as {statusCode?:number}).statusCode||0)){await service.from('yey_push_devices').delete().eq('endpoint',device.endpoint).eq('user_id',job.user_id);return true;}return false;}
    }));
    if(attempts.every(Boolean)){await service.from('yey_push_pending').delete().eq('user_id',job.user_id).eq('queued_at',job.queued_at);return true;}
    return false;
   }));
   return reply(200,{completed:jobsDone.filter(Boolean).length});
  }
  const member=createClient(url,anon,{...opts,global:{headers:{Authorization:authorization}}});
  const {data:profile}=await member.rpc('yey_profile').maybeSingle();if(!profile?.id)return reply(403);
  if(body.action==='key'){
   let {data:config,error}=await service.rpc('yey_push_config');if(error)return reply(503);
   if(!config?.yey_push_public){const keys=webpush.generateVAPIDKeys(); ({data:config,error}=await service.rpc('yey_push_config',{pubkey:keys.publicKey,privkey:keys.privateKey}));if(error)return reply(503);}
   return reply(200,{publicKey:config.yey_push_public});
  }
  if(!endpointOK(body.endpoint))return reply(400);
  if(body.action==='remove'){
   const {error}=await service.from('yey_push_devices').delete().eq('endpoint',body.endpoint).eq('user_id',profile.id);
   return error?reply(503):reply(200,{ok:true});
  }
  if(body.action==='add'&&/^[A-Za-z0-9_-]{87}$/.test(body.keys?.[deviceKeyField]||'')&&/^[A-Za-z0-9_-]{22}$/.test(body.keys?.auth||'')){
   const {count,error:limit}=await service.from('yey_push_devices').select('endpoint',{count:'exact',head:true}).eq('user_id',profile.id).neq('endpoint',body.endpoint);
   if(limit || (count||0)>=8)return reply(429);
   const {error}=await service.from('yey_push_devices').upsert({endpoint:body.endpoint,user_id:profile.id,device_key:body.keys[deviceKeyField],auth_key:body.keys.auth});
   return error?reply(503):reply(200,{ok:true});
  }
  return reply(400);
 }catch{return reply(400);}
});
