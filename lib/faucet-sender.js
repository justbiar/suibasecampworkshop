import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { fromBase64 } from '@mysten/sui/utils';

export const CLAIM_MIST = 3_000_000_000n;
export const GAS_BUDGET_MIST = 10_000_000n;
const addressPattern = /^0x[0-9a-f]{64}$/;

// The server owns the amount, network and signer; request input cannot override them.
export function makeClaimTransaction(sender, recipient) {
  if (!addressPattern.test(sender) || !addressPattern.test(recipient) || /^0x0+$/.test(recipient) || sender === recipient) {
    throw new Error('Invalid faucet recipient.');
  }
  const tx = new Transaction();
  tx.setSender(sender);
  tx.setGasBudget(GAS_BUDGET_MIST);
  const coin = tx.splitCoins(tx.gas, [tx.pure.u64(CLAIM_MIST)]);
  tx.transferObjects([coin], tx.pure.address(recipient));
  return tx;
}

export function createFaucetSender(env) {
  // Deployment must explicitly select an allowed network. No silent mainnet fallback.
  if (env.FAUCET_NETWORK !== 'testnet') throw new Error('Faucet network is not configured.');
  if (!env.FAUCET_PRIVATE_KEY || !env.FAUCET_ADDRESS) throw new Error('Faucet signer is not configured.');
  const signer = Ed25519Keypair.fromSecretKey(env.FAUCET_PRIVATE_KEY);
  if (signer.toSuiAddress() !== env.FAUCET_ADDRESS) throw new Error('Faucet signer mismatch.');
  const client = new SuiGrpcClient({ network: env.FAUCET_NETWORK, baseUrl: 'https://fullnode.testnet.sui.io:443', fetch: (url, options = {}) => fetch(url, {...options, signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)}) });
  return {
    address: env.FAUCET_ADDRESS,
    async balance() {
      const { balance } = await client.getBalance({ owner: env.FAUCET_ADDRESS, signal: AbortSignal.timeout(10000) });
      return BigInt(balance.balance);
    },
    async prepare(recipient) {
      if (await this.balance() < CLAIM_MIST + GAS_BUDGET_MIST) throw new Error('Faucet needs funding.');
      const tx = makeClaimTransaction(env.FAUCET_ADDRESS, recipient);
      const bytes = await tx.build({ client });
      const signed = await signer.signTransaction(bytes);
      return { bytes: signed.bytes, signature: signed.signature, digest: await Transaction.from(bytes).getDigest() };
    },
    async lookup(digest) {
      return client.getTransaction({ digest, signal: AbortSignal.timeout(10000) });
    },
    async execute(prepared) {
      // Callers must persist these exact signed bytes before the first broadcast.
      // Retry only the same bytes: a timeout must never produce a second transfer.
      return client.executeTransaction({ transaction: fromBase64(prepared.bytes), signatures: [prepared.signature], signal: AbortSignal.timeout(20000) });
    },
  };
}

export function transferOutcome(result, expectedDigest) {
  const tx = result?.Transaction ?? result?.FailedTransaction;
  if (!tx || tx.digest !== expectedDigest) return 'unknown';
  if (result.$kind === 'Transaction' && tx.status?.success === true) return 'sent';
  if (result.$kind === 'FailedTransaction' && tx.status?.success === false) return 'failed';
  return 'unknown';
}
