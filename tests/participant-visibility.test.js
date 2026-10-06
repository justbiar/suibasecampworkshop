import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequestGet, onRequestPost } from '../functions/api/participants.js';
import { hash } from '../lib/participants.js';
const address='0x'+'1'.repeat(64), secret='a'.repeat(64);
async function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../migrations/0002_participants.sql',import.meta.url),'utf8'));
 sqlite.prepare('INSERT INTO participants(id,session_hash,name,mode,wallet,listed) VALUES(?,?,?,?,?,?)').run('old',await hash(secret),'Existing builder','human',address,1);
 sqlite.exec(readFileSync(new URL('../migrations/0003_wallet_visibility.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('../migrations/0005_unique_names.sql',import.meta.url),'utf8'));
 const db={prepare(sql){const statement=sqlite.prepare(sql);const wrap=(args=[])=>({bind(...v){return wrap(v)},async first(){return statement.get(...args)||null},async all(){return {results:statement.all(...args)}},async run(){return statement.run(...args)}});return wrap()}};
 return {sqlite,env:{ATTENDANCE:db}};
}
const request=(data,existing=true)=>new Request('https://workshop.test/api/participants',{method:'POST',headers:{Origin:'https://workshop.test','Content-Type':'application/json',...(existing?{Cookie:'sbc-profile='+secret}:{})},body:JSON.stringify(data)});
async function listing(env){return (await (await onRequestGet({request:new Request('https://workshop.test/api/participants'),env})).json()).participants;}
test('migration preserves old name-only consent without exposing a saved wallet',async()=>{
 const {sqlite,env}=await fixture();try{const people=await listing(env);assert.equal(people.length,1);assert.equal(people[0].wallet,'');assert.equal('session_hash' in people[0],false);}finally{sqlite.close();}
});
test('explicit updated consent shows the wallet, and opting out removes the profile',async()=>{
 const {sqlite,env}=await fixture();try{
 const data={name:'Existing builder',mode:'agent',wallet:address,listed:true,walletPublic:true};
 assert.equal((await onRequestPost({request:request(data),env})).status,200);
 assert.equal((await listing(env))[0].wallet,address);
 assert.equal((await onRequestPost({request:request({...data,listed:false}),env})).status,200);
 assert.equal((await listing(env)).length,0);
 assert.equal(sqlite.prepare('SELECT wallet_public FROM participants').get().wallet_public,0);
 }finally{sqlite.close();}
});
test('old clients cannot turn name-only listing into wallet consent',async()=>{
 const {sqlite,env}=await fixture();try{
 assert.equal((await onRequestPost({request:request({name:'Existing builder',mode:'human',wallet:address,listed:true}),env})).status,200);
 assert.equal((await listing(env))[0].wallet,'');
 }finally{sqlite.close();}
});
const nameCheck=async(env,name,existing=false)=>(await (await onRequestGet({request:new Request('https://workshop.test/api/participants?name='+encodeURIComponent(name),{headers:existing?{Cookie:'sbc-profile='+secret}:{}}),env})).json()).available;
test('a name belongs to one pass, ignoring case, accents and spacing',async()=>{
 const {sqlite,env}=await fixture();try{
 assert.equal(sqlite.prepare('SELECT name_key FROM participants').get().name_key,'existing builder');
 const taken=await onRequestPost({request:request({name:'  EXISTING   Builder ',mode:'agent',wallet:'',listed:false},false),env});
 assert.equal(taken.status,409);assert.match((await taken.json()).error,/already taken/);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM participants').get().n,1);
 assert.equal(await nameCheck(env,'existing builder'),false);
 assert.equal(await nameCheck(env,'existing builder',true),true);
 assert.equal((await onRequestPost({request:request({name:'Existing Builder',mode:'human',wallet:address,listed:true}),env})).status,200);
 assert.equal((await onRequestPost({request:request({name:'Ayşe',mode:'human',wallet:'',listed:false},false),env})).status,200);
 assert.equal((await onRequestPost({request:request({name:'AYSE',mode:'human',wallet:'',listed:false},false),env})).status,409);
 assert.equal(await nameCheck(env,'Someone new'),true);
 }finally{sqlite.close();}
});
test('migration keeps the earliest pass for an existing duplicate name',()=>{
 const sqlite=new DatabaseSync(':memory:');try{
 for(const f of ['0002_participants.sql','0003_wallet_visibility.sql'])sqlite.exec(readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
 const add=sqlite.prepare("INSERT INTO participants(id,session_hash,name,mode,joined_at) VALUES(?,?,?,'human',?)");
 add.run('first','h1','Relax','2026-10-01');add.run('second','h2','relax ','2026-10-02');
 sqlite.exec(readFileSync(new URL('../migrations/0005_unique_names.sql',import.meta.url),'utf8'));
 assert.deepEqual(sqlite.prepare('SELECT id,name_key FROM participants ORDER BY id').all().map(r=>({...r})),[{id:'first',name_key:'relax'},{id:'second',name_key:null}]);
 }finally{sqlite.close();}
});
test('new profiles can publish their agent wallet without exposing session credentials',async()=>{
 const {sqlite,env}=await fixture();try{
 const response=await onRequestPost({request:request({name:'New builder',mode:'agent',wallet:address,listed:true,walletPublic:true},false),env});
 assert.equal(response.status,200);assert.match(response.headers.get('Set-Cookie'),/HttpOnly/);
 const person=(await listing(env)).find(p=>p.name==='New builder');assert.equal(person.wallet,address);assert.equal('session_hash' in person,false);
 }finally{sqlite.close();}
});
