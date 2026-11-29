# Paid in Bytes: Why Sui Can Go Post-Quantum Without Changing Your Address, and What It Costs

On October 13, a few days after Sui Basecamp in Singapore, Kostas Chalkias posted a screenshot of a very boring transaction: 1,000 MIST sent to `0x…0001` on Devnet, checkpoint 264,197. What made it news was the signature. It was ML-DSA-65, the lattice-based scheme NIST standardized as FIPS 204, running natively in the Sui protocol (Devnet v1.82.0).

Most coverage stopped at "Sui is quantum-safe on Devnet." That framing misses the two questions that actually matter:

1. **Why can Sui offer a migration path that keeps your address, when Bitcoin and Ethereum largely cannot?**
2. **What does it cost?** Post-quantum signatures are not free, and the bill shows up somewhere specific.

The short answer to the first is a design decision made years ago, before anyone was thinking about quantum: how Sui derives keys. The short answer to the second is that the quantum tax on Sui is paid almost entirely in bytes, not in CPU time.

---

## Part 1: The structural advantage

### What a quantum computer actually breaks

Shor's algorithm, run on a large enough fault-tolerant quantum computer, recovers an elliptic-curve private key from its public key. On a blockchain, your public key stops being private the moment you send your first transaction. Sui's own write-up puts it bluntly: onchain, the key is "exposed permanently the moment an account transacts."

That creates the "harvest now, forge later" problem. An attacker needs no quantum hardware today. They only need to record public keys, which are already sitting in every block explorer, and wait.

So the real question for any chain is not "can we add a post-quantum signature scheme?" Every chain can add one. The question is: **once Q-day arrives, how does the chain tell the real owner apart from an attacker who has recovered the same private key?**

### Why ECDSA chains have nothing left to prove

On Bitcoin and Ethereum, accounts are secured by ECDSA over secp256k1. The private key is a 256-bit scalar, and that scalar is the whole secret. If Shor's algorithm hands an attacker the scalar, the attacker knows exactly what the owner knows. There is no remaining secret the owner can use to say "it's really me."

That is why both ecosystems' plans revolve around moving funds:

- **Bitcoin:** BIP-360 was merged into the BIPs repository in February 2026 and renamed from P2QRH to Pay-to-Merkle-Root (P2MR). It defines a new output type that never exposes a public key in the address. It is not activated, and coins only become protected if their owner actively moves them to a new address. A companion proposal, BIP-361 (April 2026), proposes sunsetting legacy signature types, which raises the uncomfortable question of what happens to coins whose owners never move them, including early P2PK outputs whose public keys have been visible since 2009–2010.
- **Ethereum:** The plan routes account-level post-quantum signatures through account abstraction, via EIP-8141, targeted for the Hegotá fork with core protocol work aimed at roughly 2029. Users get "signature agility" by moving to smart accounts. Again, an existing EOA whose public key is exposed has to migrate while its owner is still the only one who can sign.

Both plans work for active, attentive users who move early. Both struggle with dormant accounts and with anyone who is late.

### Why EdDSA chains do

Sui's default account type uses Ed25519, which follows RFC 8032. In EdDSA, your secret is not the scalar. Your secret is a 32-byte **seed**. The signing scalar is derived by hashing that seed:

```
seed (32 bytes, secret)
  └─ SHA-512(seed) ─┬─ first half  → clamped → scalar a   → public key A = a·G
                    └─ second half → nonce prefix
```

Shor's algorithm run against the public key `A` gives the attacker the scalar `a`. It does **not** give them the seed, because getting from `a` back to the seed means inverting SHA-512, and quantum computers offer no shortcut there beyond Grover's square-root speedup, which still leaves an astronomically large search.

So on an EdDSA chain, after Q-day, the real owner still knows something the attacker does not. That is the core insight of *Post-Quantum Readiness in EdDSA Chains* (IACR ePrint 2025/1368, appearing at Financial Cryptography 2026), by Foteini Baldimtsi, Kostas Chalkias and Arnab Roy of Mysten Labs and Mahdi Sedaghat of KU Leuven. The protocol: prove in zero knowledge that you know the seed behind this address, and use that proof to bind a new post-quantum public key to the same address. No new address, no exposed secret, and it works even for accounts whose public keys were published years ago.

The paper names Sui, Solana and Near as chains that share this property. It is a structural feature of EdDSA, not a Sui-only trick. What Sui adds is the machinery around it.

### How Sui turns the property into a migration plan

Sui's announced design has three layers, and it is worth separating them because they protect against different scenarios.

**1. Address aliases (already deployed).** An existing account can update its authorization key to a post-quantum key while keeping its address and every object it owns. This is the main path for active users. Its limitation is timing: the switch is authorized with your current Ed25519 key, so it is only safe *before* Q-day. After that, an attacker with your recovered scalar could authorize the same switch.

**2. Same recovery phrase (new derivation path).** The ML-DSA-65 key is derived from the mnemonic users already hold, on a new path: `m/94'/784'/0'/0'/0'` instead of today's `m/44'/784'/0'/0'/0'`. (The 94 is a nod to 1994, the year Peter Shor published his algorithm.) An ML-DSA private key is itself just a 32-byte seed, so wallet backups do not change. This matters more than it sounds. Every migration that requires users to write down a new phrase loses a percentage of them.

**3. The zk proof of seed knowledge (zkPQ-EdDSA, deferred).** This is the piece that rescues dormant and late accounts, and the piece that ECDSA chains have no equivalent for. Sui has explicitly **not** shipped it yet. Chalkias and Sedaghat describe it as a "killswitch" rather than a launch feature, because once it ships, the proof system itself becomes part of every account's security. That is the right call. The paper's proof of concept reported 6.2 s proving time, 2.3 s verification and a 5.4 MB proof on the Ligetron zkVM. Those are research numbers, not something you put in every transaction today, but they are entirely acceptable for a one-time emergency migration.

A subtle point that most coverage glosses over: this rescue only works if the chain, at some point, **stops accepting plain Ed25519 signatures** for accounts that have not migrated. The attacker with your scalar can still produce perfectly valid Ed25519 signatures, because verification never checks the seed. The zk path gives the honest owner a way back in, but someone has to close the old door. Deciding when to flip that switch is a governance question that Sui has not yet answered publicly, and it is the single most important thing to watch on this roadmap.

### How this compares

| | Sui | Solana | Ethereum | Bitcoin |
|---|---|---|---|---|
| Account signature today | Ed25519 (EdDSA) | Ed25519 (EdDSA) | ECDSA secp256k1 | ECDSA / Schnorr secp256k1 |
| Seed-based rescue possible in principle | Yes | Yes | No (generally) | No (generally) |
| Keep address when migrating | Yes, via address aliases | Not announced | Via smart accounts | No, move to new P2MR output |
| Chosen PQ scheme | ML-DSA-65 native, SLH-DSA in Move | Falcon (reported, client teams, April 2026) | Open, via EIP-8141 | Framework only, no mandated scheme |
| Status | Devnet live, Mainnet Q1 2027 | Opt-in Winternitz vault, PQ testnets | Roadmap, ~2029 | BIP merged, not activated |

Solana is the interesting comparison, because it has the same cryptographic advantage. It has had an opt-in, hash-based Winternitz vault since January 2025, and its client teams Anza and Firedancer reportedly selected Falcon in April 2026. Sui looked at Falcon and declined it, for reasons that connect directly to the seed argument: Falcon (FN-DSA, FIPS 206) is not yet final, has no canonical seed-to-key derivation, which would break the 32-byte backup property, and relies on floating-point Gaussian sampling, which is notoriously hard to implement without side channels. Falcon's signatures are much smaller (666 bytes at Level 1), so this is a real tradeoff, not an obvious win. Sui chose recoverability and implementation safety over size.

---

## Part 2: The bill

### The numbers that matter

Sui's serialized signature is `flag || signature || public key`. Using the sizes from the FIPS 204 and FIPS 205 standards:

| Scheme | Signature | Public key | Sui signature blob | vs Ed25519 |
|---|---|---|---|---|
| Ed25519 (today) | 64 B | 32 B | 97 B | 1× |
| ML-DSA-44 (Level 2, declined) | 2,420 B | 1,312 B | 3,733 B | ~38× |
| **ML-DSA-65 (Level 3, chosen)** | **3,309 B** | **1,952 B** | **5,262 B** | **~54×** |
| FN-DSA-512 / Falcon (declined) | 666 B | 897 B | 1,564 B | ~16× |
| SLH-DSA-SHA2-128s (vaults, in Move) | 7,856 B | 32 B | n/a (Move argument) | ~81× signature alone |

That ~54× matches Sui's own "roughly 50x per transaction" figure for the signature. It is worth being precise about what it means, though. A simple transfer's transaction data is a few hundred bytes on its own, so the **whole** transaction grows by something closer to one order of magnitude, not 50×. Still large, just not apocalyptic.

### CPU is not the problem

Here is the counterintuitive part. Sui benchmarked ML-DSA-65 verification at **23.2 µs** on an Apple M2 Max through its fastcrypto library, which it describes as at parity with Ed25519 and slightly faster. Signing takes about 66 µs on a client device. Falcon at Level 5 verified in 49.8 µs, about twice as slow.

So validators do not get slower at checking signatures. The extra cost is in everything that touches raw bytes: gossip bandwidth, consensus payloads, checkpoint storage and archival nodes.

A rough sense of scale, assuming every transaction used ML-DSA-65 (which will not happen soon, since adoption is opt-in):

- Extra bytes per transaction: 5,262 − 97 = **5,165 B**
- At a sustained 1,000 TPS: about **5.2 MB/s**, or roughly **446 GB/day** of additional signature data
- With public-key caching (submit the key once, then send only signatures, a technique Sui already uses for zkLogin but has *not* enabled in version zero): about 3.2 KB extra per transaction, roughly **278 GB/day**

These are back-of-the-envelope numbers, not Sui projections. But they show where the engineering pressure will land. Sui says per-signature network cost does not rise, and that is true for computation. The bytes still have to be carried and stored by every validator and every archive, and how that cost is priced over the long run is an open question.

### Where Sui's architecture absorbs the cost

Three things make the size penalty more tolerable on Sui than on most chains:

- **Programmable transaction blocks.** One signature can authorize up to 1,024 commands. If you batch a dozen operations into one PTB, the 5 KB signature is paid once. On chains where every action is its own signed transaction, the overhead multiplies.
- **A 128 KB transaction size limit.** An ML-DSA-65 blob uses about 4% of it, which leaves room even for hybrid multisig.
- **Public-key caching**, when it ships, removes the 1,952-byte key from every transaction after the first.

### The price of a safety margin: Level 3 vs Level 2

Sui chose ML-DSA-65 (NIST Level 3, roughly AES-192 strength) over the cheaper ML-DSA-44. From the table above, that margin costs **1,529 extra bytes per transaction**, about 41% more than Level 2.

The stated reason is a July 2026 incident. According to Sui, an AI model cut the effective key strength of HAWK, a lattice-based signature candidate that had survived two years of expert review, roughly in half in about 60 hours. Sui is clear that this does not affect ML-DSA. The argument is about the *pace* of cryptanalysis: when attacks can arrive that fast, you buy margin instead of taking the cheapest parameters available. In the words of the announcement, "the speed of it is reason to carry margin rather than take the cheapest parameters on offer."

I could only find this incident described in Sui's own materials and the coverage that cites them, so treat the specifics with appropriate caution. The reasoning holds either way. Signatures on a blockchain are permanent. A parameter choice made in 2026 has to survive cryptanalysis from 2040, and you cannot quietly re-sign history. Level 3 is also where Chrome and Cloudflare landed for post-quantum key exchange, so Sui is not an outlier here.

### Two schemes, two kinds of math

The vault design is the most conservative part of the plan, and arguably the smartest.

High-value vaults will use **SLH-DSA-SHA2-128s** (FIPS 205), the standardized form of SPHINCS+. Its security rests only on the hash function. No lattices and no new structured assumptions, just SHA-256. Its public key is tiny (32 bytes) but its signature is huge (7,856 bytes) and signing is slow. Those are bad properties for a daily wallet and perfectly fine for a treasury you touch once a month.

Two design choices stand out:

1. **Different math from the native scheme.** If a lattice breakthrough ever hits ML-DSA, vaults secured by hashes are unaffected. That is real diversification, not two flavors of the same assumption.
2. **It lives in Move, not the protocol.** Vault verification is contract code, so Sui can follow whatever hash-based standards the industry converges on without a protocol upgrade. Vaults are also scheduled to reach Mainnet *before* native accounts (2026 vs Q1 2027), which means the people with the most at stake can opt in first.

Add to that hybrid multisig: Sui's existing multisig can require **both** an Ed25519 and an ML-DSA-65 signature. That means neither the classical scheme (vulnerable to quantum) nor the new one (young, possibly buggy) is a single point of failure during the transition. For anyone running a protocol treasury, this is probably the configuration to use on day one.

### The real risk is implementation, not math

One detail from Sui's technical post deserves more attention than it got. In 2026 alone, ML-DSA *implementations* produced several CVEs, while the math itself held:

- an out-of-bounds write in libgcrypt's signing path (CVE-2026-41990)
- a timing side channel in the RustCrypto `ml-dsa` crate (CVE-2026-22705)
- **a verifier that accepted signatures with duplicate hint indices (CVE-2026-24850)**, a malleability bug
- a fault-injection weakness in wolfSSL on embedded targets (CVE-2026-3503)

The third one is the blockchain nightmare. If two validators run different verifiers and one accepts a malleable signature that the other rejects, consensus can split. Sui's answer is to wrap **mldsa-native**, a formally verified C implementation maintained under the Linux Foundation's PQ Code Package, expose exactly one signing mode, and treat the 32-byte seed as the only private key format. Sui says it has verified signature interoperability with Ledger's FIPS 204 support in both directions, and that independent external audits are underway. Those audits, more than any benchmark, are what determine whether the Q1 2027 date holds.

---

## What to watch

The Devnet transaction is a milestone, but the interesting decisions are still ahead:

1. **When does the zk killswitch ship, and who decides when Ed25519 stops being accepted for unmigrated accounts?** This is what turns the structural advantage from a paper result into real protection for dormant users.
2. **Public-key caching.** It is the single biggest lever on the byte cost, and it is not in version zero.
3. **Who pays for the bytes.** Computation cost per signature does not rise. Storage and bandwidth do. Whether that shows up in gas or simply gets absorbed by validators will shape whether ML-DSA becomes the default or stays an opt-in for the cautious.
4. **Wallet defaults.** The new derivation path means wallets can offer post-quantum keys without new backups. Whether they make it the default is a product decision, not a cryptographic one.
5. **Audit results** for the native implementation and the Move vaults.

## Conclusion

Most chains are approaching the quantum problem as a migration: new addresses, new keys, and a deadline by which users must move or be left behind. Sui's position is different for a reason that has nothing to do with the last few months of work. Because Ed25519 keys come from a hashed seed, the honest owner of a Sui account still holds a secret that Shor's algorithm cannot reach. Sui has built the pieces to use that fact: aliases for active users now, the same recovery phrase for new keys, a hash-based vault on separate math for high-value funds, and a zk rescue path held in reserve.

The bill is real: about 5 KB per signature, around 50 times today's size, paid in bandwidth and storage rather than CPU. Sui has chosen to pay a bit more of it (Level 3 over Level 2, ML-DSA over Falcon) in exchange for margin, recoverability and implementation safety. Given that every signature on a blockchain is permanent, that looks like the right side of the trade.

---

### Sources

- Sui Foundation, [Making Sui Quantum Ready](https://www.sui.io/blog/making-sui-quantum-ready)
- Kostas Chalkias and Mahdi Sedaghat, [Sui's Post-Quantum Signature Schemes](https://www.sui.io/blog/suis-post-quantum-signature-schemes) (August 18, 2026)
- Baldimtsi, Chalkias, Roy, Sedaghat, [Post-Quantum Readiness in EdDSA Chains](https://eprint.iacr.org/2025/1368), IACR ePrint 2025/1368 (FC 2026)
- The Crypto Times, [Sui Adds Quantum-Resistant Signature Support to Devnet](https://www.cryptotimes.io/2026/10/13/sui-adds-quantum-resistant-signature-support-to-devnet/)
- The Block, [Sui to add post-quantum signature schemes](https://www.theblock.co/news/web3/2026-08-06-sui-post-quantum-signature-scheme-410968)
- NIST FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), for key and signature sizes
- Ethereum.org, [Post-quantum cryptography on Ethereum](https://ethereum.org/roadmap/security/quantum-resistance/); CoinDesk, [Ethereum Foundation launches post-quantum security hub](https://www.coindesk.com/tech/2026/03/25/ethereum-foundation-prepares-for-quantum-threat-with-new-cryptography-roadmap)
- Bitcoin Suisse, [Bitcoin Takes First Steps Toward Post-Quantum Resistance](https://bitcoinsuisse.com/industry-blog/bitcoin-takes-first-steps-toward-post-quantum-resistance); Project Eleven, [A look at post quantum proposals for Bitcoin](https://www.projecteleven.com/blog/a-look-at-post-quantum-proposals-for-bitcoin)
- Sanctum, [Solana and Quantum Computing: The Complete 2026 Guide](https://sanctum.so/blog/quantum-computing-solana-2026-guide); The Quantum Insider, [Solana Takes A Step Toward PQC Era With Quantum-Resistant Vault](https://thequantuminsider.com/2025/01/04/solana-takes-a-step-toward-pqc-era-with-quantum-resistant-vault/)
