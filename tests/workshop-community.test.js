import test from 'node:test';
import assert from 'node:assert/strict';
import {validate,body} from '../lib/participants.js';
import {sendTestnetSui} from '../lib/faucet.js';
const wallet='0x'+'1'.repeat(64);
test('profile validates complete public Sui addresses and explicit listing choice',()=>{
 assert.equal(validate({name:'Ada',bio:'Builder',wallet,mode:'agent',listed:false}).listed,0);
 for(const patch of [{wallet:'secret'},{wallet:'0x1'},{wallet:'0x'+'0'.repeat(64)},{name:'a'},{mode:'admin'},{listed:'true'}])assert.throws(()=>validate({name:'Ada',wallet,mode:'human',listed:false,...patch}));
});
test('mutations reject cross-origin and oversized requests',async()=>{
 await assert.rejects(body(new Request('https://workshop.test/api/participants',{method:'POST',headers:{Origin:'https://other.test','Content-Type':'application/json'},body:'{}'})),{status:403});
 await assert.rejects(body(new Request('https://workshop.test/api/participants',{method:'POST',headers:{Origin:'https://workshop.test','Content-Type':'application/json'},body:'x'.repeat(4097)})),{status:413});
});
test('faucet only targets testnet and requires a real receipt before sent state',async()=>{
 const sent=await sendTestnetSui(wallet,async(url,options)=>{assert.equal(url,'https://faucet.testnet.sui.io/v2/gas');assert.equal(JSON.parse(options.body).FixedAmountRequest.recipient,wallet);return Response.json({status:'Success',coins_sent:[{transferTxDigest:'A'.repeat(44)}]});});
 assert.equal(sent.status,'sent');
 const missing=await sendTestnetSui(wallet,async()=>Response.json({status:'Success',coins_sent:[]}));assert.equal(missing.status,'unknown');
 const fail=await sendTestnetSui(wallet,async()=>Response.json({status:{Failure:{internal:'error'}}}));assert.equal(fail.status,'failed');
 const limited=await sendTestnetSui(wallet,async()=>new Response('',{status:429}));assert.equal(limited.status,'limited');
 const timeout=await sendTestnetSui(wallet,async()=>{throw Error('timeout');});assert.equal(timeout.status,'unknown');
});
