import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { claimOnce, claimState } from '../lib/faucet-claims.js';
const wallet=n=>'0x'+String(n).repeat(64);
function fixture(){
 const sql=new DatabaseSync(':memory:');
 for(const f of ['0002_participants.sql','0003_wallet_visibility.sql','0004_faucet_claims.sql']) sql.exec(readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
 for(const n of [1,2,3])sql.prepare('INSERT INTO participants(id,session_hash,name,mode,wallet) VALUES(?,?,?,?,?)').run('p'+n,'s'+n,'Person '+n,'human',wallet(n));
 const db={prepare(query){const stmt=sql.prepare(query);const wrap=(args=[])=>({bind(...v){return wrap(v)},async first(){return stmt.get(...args)||null},async run(){return stmt.run(...args)},async all(){return {results:stmt.all(...args)}}});return wrap()}};
 let prepares=0,executes=0;const chain=new Map();
 const sender={address:wallet(9),async balance(){return 100_000_000_000n},async prepare(to){const digest='digest-'+(++prepares);return {bytes:'bytes-'+digest,signature:'sig',digest}},async lookup(digest){if(!chain.has(digest))throw Error('not found');return chain.get(digest)},async execute(tx){executes++;const result={$kind:'Transaction',Transaction:{digest:tx.digest,status:{success:true}}};chain.set(tx.digest,result);return result}};
 return {sql,db,sender,chain,counts:()=>({prepares,executes}),me:{id:'p1',wallet:wallet(1)}};
}
test('one successful payout survives retries and a profile wallet change',async()=>{
 const f=fixture();try{
 assert.equal((await claimOnce(f.db,f.me,f.sender)).status,'sent');
 assert.equal((await claimOnce(f.db,f.me,f.sender)).alreadyClaimed,true);
 assert.equal((await claimOnce(f.db,{...f.me,wallet:wallet(3)},f.sender)).alreadyClaimed,true);
 assert.deepEqual(f.counts(),{prepares:1,executes:1});
 }finally{f.sql.close()}
});
test('new browser profile with the same wallet cannot receive twice',async()=>{
 const f=fixture();try{await claimOnce(f.db,f.me,f.sender);assert.equal((await claimOnce(f.db,{id:'p2',wallet:f.me.wallet},f.sender)).alreadyClaimed,true);assert.equal(f.counts().executes,1);}finally{f.sql.close()}
});
test('simultaneous claims serialize; retries cannot double pay',async()=>{
 const f=fixture();try{
 const results=await Promise.allSettled([claimOnce(f.db,f.me,f.sender),claimOnce(f.db,f.me,f.sender)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.counts().executes,1);
 await claimOnce(f.db,f.me,f.sender);assert.equal(f.counts().executes,1);
 }finally{f.sql.close()}
});
test('timeout after chain acceptance reconciles the saved digest without another transfer',async()=>{
 const f=fixture();try{
 const execute=f.sender.execute;f.sender.execute=async tx=>{await execute(tx);throw Error('timeout')};
 assert.equal((await claimOnce(f.db,f.me,f.sender)).status,'pending');
 assert.equal((await claimOnce(f.db,f.me,f.sender,{resumeOnly:true})).status,'sent');
 assert.deepEqual(f.counts(),{prepares:1,executes:1});
 assert.equal(f.sql.prepare('SELECT active_claim FROM faucet_dispatch').get().active_claim,null);
 }finally{f.sql.close()}
});
test('unconfirmed broadcasts only retry identical persisted bytes; no new payment is built',async()=>{
 const f=fixture();try{
 const attempts=[];f.sender.execute=async tx=>{attempts.push(tx);throw Error('disconnected')};
 await claimOnce(f.db,f.me,f.sender);await claimOnce(f.db,f.me,f.sender,{resumeOnly:true});
 assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);assert.equal(f.counts().prepares,1);
 await assert.rejects(claimOnce(f.db,{id:'p2',wallet:wallet(2)},f.sender),{status:409});assert.equal(f.counts().prepares,1);
 }finally{f.sql.close()}
});
test('empty treasury does not reserve or consume a claim',async()=>{
 const f=fixture();try{f.sender.balance=async()=>0n;await assert.rejects(claimOnce(f.db,f.me,f.sender),/funding/);assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM faucet_claims').get().n,0);}finally{f.sql.close()}
});
test('a failed on-chain execution can be retried without counting as a paid claim',async()=>{
 const f=fixture();try{
 const execute=f.sender.execute;
 f.sender.execute=async tx=>({$kind:'FailedTransaction',FailedTransaction:{digest:tx.digest,status:{success:false}}});
 assert.equal((await claimOnce(f.db,f.me,f.sender)).status,'failed');
 f.sender.execute=execute;assert.equal((await claimOnce(f.db,f.me,f.sender)).status,'sent');assert.equal(f.counts().prepares,2);
 }finally{f.sql.close()}
});
test('an expired lease cannot save or broadcast a late prepared transaction',async()=>{
 const f=fixture();try{
 const prepare=f.sender.prepare;f.sender.prepare=async to=>{const tx=await prepare(to);f.sql.prepare('UPDATE faucet_dispatch SET lease_until=0').run();return tx};
 await assert.rejects(claimOnce(f.db,f.me,f.sender),{status:409});assert.equal(f.counts().executes,0);assert.equal(f.sql.prepare('SELECT tx_bytes FROM faucet_claims').get().tx_bytes,null);
 f.sender.prepare=prepare;assert.equal((await claimOnce(f.db,f.me,f.sender)).status,'sent');
 }finally{f.sql.close()}
});
test('prior official faucet success and unknown delivery block new funded claims',async()=>{
 for(const status of ['sent','pending','unknown']){
 const f=fixture();try{f.sql.prepare('INSERT INTO faucet_requests(id,participant_id,wallet,status,message) VALUES(?,?,?,?,?)').run('legacy','p1',wallet(1),status,'legacy');await assert.rejects(claimOnce(f.db,f.me,f.sender),{status:409});assert.equal(f.counts().executes,0);}finally{f.sql.close()}}
});
test('status-only checks do not start a new claim or disclose signed bytes',async()=>{
 const f=fixture();try{assert.equal(await claimOnce(f.db,f.me,f.sender,{resumeOnly:true}),null);await claimOnce(f.db,f.me,f.sender);const state=await claimState(f.db,f.me);assert.equal('tx_bytes' in state,false);assert.equal('signature' in state,false);assert.equal('participant_id' in state,false);}finally{f.sql.close()}
});
