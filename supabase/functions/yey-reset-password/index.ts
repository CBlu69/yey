import { createClient } from 'npm:@supabase/supabase-js@2.108.0';
const origin='https://cblu69.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const respond=(status:number, ok=false)=>new Response(JSON.stringify({ok}),{headers,status});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return respond(405);
 if(req.headers.get('origin') && req.headers.get('origin')!==origin)return respond(403);
 try{
  const header=req.headers.get('authorization')||'';
  if(!header.startsWith('Bearer '))return respond(401);
  const url=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!, secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const member=createClient(url,anon,{...options,global:{headers:{Authorization:header}}});
  const {data:{user},error:authError}=await member.auth.getUser(header.slice(7));
  if(authError || !user?.email)return respond(401);
  const {data:profile}=await member.rpc('yey_profile').maybeSingle();
  if(!profile || profile.role!=='admin')return respond(403);
  const {target,password,current}=await req.json();
  if(typeof target!=='string' || !/^user_\d{3,8}$/.test(target) || target===profile.id || typeof password!=='string' || password.length<12 || new TextEncoder().encode(password).length>72 || typeof current!=='string' || current.length>200)return respond(400);
  const verification=createClient(url,anon,options);
  const {data:confirmed,error:denied}=await verification.auth.signInWithPassword({email:user.email,password:current});
  if(denied || confirmed.user?.id!==user.id)return respond(403);
  await verification.auth.signOut({scope:'local'});
  const service=createClient(url,secret,options);
  const {data:targetMember}=await service.from('yey_members').select('auth_user_id,role').eq('id',target).maybeSingle();
  if(!targetMember?.auth_user_id || targetMember.role==='admin')return respond(404);
  const {error}=await service.auth.admin.updateUserById(targetMember.auth_user_id,{password});
  return error?respond(400):respond(200,true);
 }catch{return respond(400);}
});
