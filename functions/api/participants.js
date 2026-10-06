import {COOKIE,json,hash,profile,body,validate,limit,ipKey,errorResponse,nameKey,nameTaken} from '../../lib/participants.js';
// The unique index is the real guard; this lookup only gives an early answer.
async function nameFree(db,key,ownId){
 const row=await db.prepare('SELECT id FROM participants WHERE name_key=?').bind(key).first();
 return !row||row.id===ownId;
}
export async function onRequestGet({request,env}){
 try{
  const url=new URL(request.url),db=env.ATTENDANCE;
  if(url.searchParams.has('me'))return json({profile:await profile(request,db)});
  if(url.searchParams.has('name')){
   const key=nameKey(url.searchParams.get('name').slice(0,60));
   if(key.length<2)return json({available:false});
   if(!await limit(db,'name-check:'+await ipKey(request),120,60000))return json({error:'Too many checks. Please wait a minute.'},429);
   return json({available:await nameFree(db,key,(await profile(request,db))?.id)});
  }
  const offset=Math.max(0,Math.min(100000,parseInt(url.searchParams.get('offset')||'0',10)||0));
  const {results}=await db.prepare("SELECT id,name,mode,CASE WHEN wallet_public=1 THEN wallet ELSE '' END AS wallet,joined_at FROM participants WHERE listed=1 ORDER BY joined_at DESC,id LIMIT 60 OFFSET ?").bind(offset).all();
  const count=await db.prepare('SELECT COUNT(*) AS total FROM participants WHERE listed=1').first();
  return json({participants:results,total:count.total,nextOffset:offset+results.length<count.total?offset+results.length:null});
 }catch(e){return errorResponse(e);}
}
export async function onRequestPost({request,env}){
 try{
  const input=validate(await body(request)),db=env.ATTENDANCE,key=nameKey(input.name);
  if(!await limit(db,'profile:'+await ipKey(request),40,60000))return json({error:'Too many updates. Please wait a minute.'},429);
  const current=await profile(request,db);
  const id=current?.id||crypto.randomUUID();
  if(!await nameFree(db,key,id))throw nameTaken();
  const secret=current?null:[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
  try{
   if(current)await db.prepare('UPDATE participants SET name=?,name_key=?,mode=?,wallet=?,listed=?,wallet_public=? WHERE id=?').bind(input.name,key,input.mode,input.wallet,input.listed,input.wallet_public,id).run();
   else await db.prepare('INSERT INTO participants(id,session_hash,name,name_key,mode,wallet,listed,wallet_public) VALUES(?,?,?,?,?,?,?,?)').bind(id,await hash(secret),input.name,key,input.mode,input.wallet,input.listed,input.wallet_public).run();
  }catch(e){if(/UNIQUE.*name_key/.test(e?.message))throw nameTaken();throw e;}
  const extra=secret?{'Set-Cookie':`${COOKIE}=${secret}; HttpOnly; SameSite=Lax; Path=/; Max-Age=15552000${new URL(request.url).protocol==='https:'?'; Secure':''}`} : {};
  return json({saved:true,profile:{id,...input}},200,extra);
 }catch(e){return errorResponse(e);}
}
