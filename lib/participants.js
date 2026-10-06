export const COOKIE='sbc-profile';
export const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
export async function hash(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
export function token(request){return request.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';}
export async function profile(request,db){const t=token(request);return /^[a-f0-9]{64}$/.test(t)?db.prepare('SELECT id,name,mode,wallet,listed,wallet_public,joined_at FROM participants WHERE session_hash=?').bind(await hash(t)).first():null;}
export async function body(request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)throw Object.assign(Error('Same-origin request required.'),{status:403});
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw Object.assign(Error('JSON required.'),{status:415});
 const text=await request.text();if(text.length>4096)throw Object.assign(Error('Request too large.'),{status:413});
 try{return JSON.parse(text);}catch{throw Object.assign(Error('Invalid JSON.'),{status:400});}
}
// "Ayşe", "ayse" and " AYSE " are the same name. Invisible format characters are dropped.
export function nameKey(name){return String(name).normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu,'').replace(/ı/g,'i').toLowerCase().replace(/\s+/g,' ').trim();}
export const nameTaken=()=>Object.assign(Error('This name is already taken. Choose another one.'),{status:409});
export function validate(input){
 const name=typeof input?.name==='string'?input.name.trim():'';
 const wallet=typeof input?.wallet==='string'?input.wallet.trim().toLowerCase():'';
 if(name.length<2||name.length>60||nameKey(name).length<2||/[\p{Cc}]/u.test(name)||!['human','agent'].includes(input?.mode)||typeof input?.listed!=='boolean')throw Object.assign(Error('Enter a name (2–60 characters), and your build mode.'),{status:400});
 if(wallet&&!/^0x[0-9a-f]{64}$/.test(wallet))throw Object.assign(Error('Use a full Sui public address: 0x followed by 64 hexadecimal characters.'),{status:400});
 if(wallet&&/^0x0+$/.test(wallet))throw Object.assign(Error('Use your own non-zero Sui wallet address.'),{status:400});
 return {name,wallet,mode:input.mode,listed:input.listed?1:0,wallet_public:input.listed&&input.walletPublic===true?1:0};
}
// Atomic bounded window shared across worker instances.
export async function limit(db,key,max,ms){
 const now=Date.now();
 const row=await db.prepare(`INSERT INTO workshop_limits(key,until_ms,hits) VALUES(?,?,1)
 ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN until_ms<=? THEN 1 ELSE hits+1 END,
 until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END
 WHERE until_ms<=? OR hits<? RETURNING hits`).bind(key,now+ms,now,now,now,max).first();
 return Boolean(row);
}
export async function ipKey(request){return hash(request.headers.get('CF-Connecting-IP')||'local');}
export function errorResponse(e){return json({error:e.status?e.message:'Workshop service unavailable. Please retry.'},e.status||503);}
