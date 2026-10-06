import { mkdir, open, lstat, readFile } from 'node:fs/promises';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
const dir = new URL('../.private/', import.meta.url);
const file = new URL('faucet-wallet.json', dir);
await mkdir(dir, { recursive: true, mode: 0o700 });
const stat = await lstat(dir);
if (stat.isSymbolicLink() || (stat.mode & 0o077)) throw Error('Wallet directory must be private (700).');
try {
  const info = await lstat(file);
  if (info.isSymbolicLink() || !info.isFile() || (info.mode & 0o077)) throw Error('Wallet file permissions must be 600.');
  const saved = JSON.parse(await readFile(file, 'utf8'));
  if (Ed25519Keypair.fromSecretKey(saved.secretKey).toSuiAddress() !== saved.address) throw Error('Wallet mismatch.');
  console.log(JSON.stringify({address:saved.address,created:false}));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
  const key = new Ed25519Keypair();
  const wallet = {address:key.toSuiAddress(),secretKey:key.getSecretKey(),purpose:'Workshop faucet treasury',createdAt:new Date().toISOString()};
  const handle = await open(file, 'wx', 0o600);
  try { await handle.writeFile(JSON.stringify(wallet,null,2)+'\n'); await handle.sync(); } finally { await handle.close(); }
  console.log(JSON.stringify({address:wallet.address,created:true}));
}
