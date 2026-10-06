import test from 'node:test';
import assert from 'node:assert/strict';
import { bcs } from '@mysten/sui/bcs';
import { fromBase64 } from '@mysten/sui/utils';
import { makeClaimTransaction, transferOutcome, createFaucetSender } from '../lib/faucet-sender.js';
const sender='0x'+'1'.repeat(64),recipient='0x'+'2'.repeat(64);
test('payout is exactly 3 SUI to the supplied public address, with a bounded gas budget',()=>{
 const tx=makeClaimTransaction(sender,recipient).getData();
 assert.equal(tx.sender,sender);assert.equal(tx.gasData.budget,'10000000');
 assert.equal(bcs.u64().parse(fromBase64(tx.inputs[0].Pure.bytes)),'3000000000');
 assert.equal('0x'+Buffer.from(fromBase64(tx.inputs[1].Pure.bytes)).toString('hex'),recipient);
 assert.equal(tx.commands.length,2);assert.ok(tx.commands[0].SplitCoins);assert.ok(tx.commands[1].TransferObjects);
});
test('invalid, zero and treasury recipients cannot become transfers',()=>{
 for(const to of ['0x1','0x'+'0'.repeat(64),sender,'secret']) assert.throws(()=>makeClaimTransaction(sender,to));
});
test('only a matching confirmed execution can be marked sent',()=>{
 assert.equal(transferOutcome({$kind:'Transaction',Transaction:{digest:'abc',status:{success:true}}},'abc'),'sent');
 assert.equal(transferOutcome({$kind:'Transaction',Transaction:{digest:'other',status:{success:true}}},'abc'),'unknown');
 assert.equal(transferOutcome({$kind:'FailedTransaction',FailedTransaction:{digest:'abc',status:{success:false}}},'abc'),'failed');
 assert.equal(transferOutcome(null,'abc'),'unknown');
});
test('sender fails closed without an explicit network and credentials',()=>{
 assert.throws(()=>createFaucetSender({}),/network/);
 assert.throws(()=>createFaucetSender({FAUCET_NETWORK:'devnet'}),/network/);
 assert.throws(()=>createFaucetSender({FAUCET_NETWORK:'testnet'}),/signer/);
});
