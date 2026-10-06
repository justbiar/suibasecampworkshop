import test from 'node:test';
import assert from 'node:assert/strict';
import { getActivity } from '../lib/activity.js';
const wallet = '0x' + 'b'.repeat(64);
const tx = (digest, status, timestamp) => ({ digest, effects: { status, timestamp } });
const reply = page => async () => ({ ok: true, json: async () => page });
const payload = nodes => ({ data: { transactions: { nodes } } });
test('orders the last transactions newest-first and builds explorer links', async () => {
  const nodes = [tx('old', 'SUCCESS', '2026-01-01T00:00:00Z'), tx('new', 'FAILURE', '2026-01-02T00:00:00Z')];
  const result = await getActivity(wallet, reply(payload(nodes)));
  assert.deepEqual(result.transactions.map(t => t.digest), ['new', 'old']);
  assert.equal(result.transactions[0].status, 'FAILURE');
  assert.equal(result.transactions[0].url, 'https://testnet.suivision.xyz/txblock/new');
});
test('malformed or incomplete transaction records are dropped, not guessed', async () => {
  const nodes = [tx('ok', 'SUCCESS', '2026-01-01T00:00:00Z'), tx('bad-status', 'PENDING', '2026-01-01T00:00:00Z'),
    tx('bad-time', 'SUCCESS', 'not-a-date'), { digest: '', effects: { status: 'SUCCESS', timestamp: '2026-01-01T00:00:00Z' } }];
  const result = await getActivity(wallet, reply(payload(nodes)));
  assert.deepEqual(result.transactions.map(t => t.digest), ['ok']);
});
test('an invalid wallet address never reaches the network', async () => {
  await assert.rejects(getActivity('not-a-wallet', async () => { throw new Error('should not be called'); }));
});
test('transport and GraphQL errors cannot become a successful empty feed', async () => {
  await assert.rejects(getActivity(wallet, async () => ({ ok: false })));
  await assert.rejects(getActivity(wallet, reply({ errors: [{ message: 'offline' }], data: { transactions: { nodes: [] } } })));
  await assert.rejects(getActivity(wallet, reply({ data: {} })));
});
