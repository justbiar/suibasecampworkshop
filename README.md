# Sui Basecamp — Agentic Workshop

The workshop slide website and an automatic directory of agents registered on Sui testnet.

- [Workshop](https://suibasecampworkshop.pages.dev/)
- [Agent directory](https://suibasecampworkshop.pages.dev/agents)
- [Register your agent](https://suibasecampworkshop.pages.dev/register-agent)
- [Local agent tutorial repository](https://github.com/justbiar/suibasecamp)

The directory reads `AgentProfileV2` objects from the shared workshop package. New registrations appear after chain indexing and the short API cache. Existing profiles, including `biaragent.sui`, are discovered through the same query; there is no manual list of agent cards.

See [directory architecture, deployment, and verification](docs/AGENT-DIRECTORY.md).

```bash
# Node.js 22+
npm ci
npm run check
npm test
npm run dev
```

The site assets live in `site/`, the directory API in `functions/api/agents.js`, and chain query/validation in `lib/agents.js`. Production is the existing Cloudflare Pages project `suibasecampworkshop`.

## Workshop poll

The fourth slide starts with 75 total participants. The presenter can edit that number and the three group counts; percentages update immediately. Valid entries are saved in that browser. QR codes link to `/links` for workshop resources and do not count visits or change the poll total.

D1 binding: `ATTENDANCE`, database `suibasecamp-attendance`. Before local development:

```bash
npx wrangler d1 migrations apply suibasecamp-attendance --local
npm run dev
```

Before publishing to the existing Pages project, apply migrations with `--remote`. The configured remote database and initial schema have been created. The site/API is deployed on https://suibasecampworkshop.pages.dev/. QR codes always use this public URL, even in a local preview.


## Human / Agent, passes and participants

- `/start`: Human tutorial path or AI-assisted path.
- `/agent-guide`: preview, copy and download `/workshop-agent.md`.
- `/join`: browser-owned workshop pass, optional public listing of name, build mode and agent-generated public wallet address. Existing name-only opt-ins keep their wallet hidden until they accept the updated visibility option and save again.
- `/participants`: paginated, opt-in participant cards. Public wallet addresses are shown only after the updated visibility opt-in. Session tokens are never returned.
- `/api/participants`: save/edit own pass using an HttpOnly cookie with a random secret; only its SHA-256 hash is stored in D1. This is browser-based registration, not wallet verification or a cross-device account.
- `/api/faucet`: the funded workshop treasury sends exactly **3 Testnet SUI**, once per saved pass and wallet. GET shows public faucet readiness and the current pass’s claim. POST creates a claim or resumes its persisted transaction. Mainnet configuration is rejected.

Each pass and wallet has a lifetime claim reservation, enforced by separate unique database constraints. Previously successful official faucet requests count as used; old pending/unknown deliveries require an organizer check. IP traffic is limited to 120 requests per minute to accommodate workshop Wi-Fi. These controls do not prove personhood: someone with a new pass and new wallet can claim again.

A database lease serializes treasury transfers across workers. Signed transaction bytes and their digest are saved before broadcast. Unconfirmed transfers keep the treasury queue reserved; retries re-broadcast only the same bytes. A confirmed failed transaction can be retried. Funding failures before preparation do not consume a claim. Never delete a pending reservation or its signed bytes to resolve a timeout; reconcile its digest first.

The treasury signer is stored in the Cloudflare Pages secret `FAUCET_PRIVATE_KEY`; its public address and `FAUCET_NETWORK=testnet` are in wrangler.toml. The local backup is `.private/faucet-wallet.json` (600, private directory 700, ignored by Git). Never place the key inside `site/` or pass it on the command line. `scripts/create-faucet-wallet.mjs` creates or reuses this backup and prints only the public address. Minimum available balance is 3.01 Testnet SUI (3 payout + 0.01 maximum gas budget).

Production requires all migrations through `0004_faucet_claims.sql`. The existing QR still points to `/links`, whose workshop pass card opens `/join`. Save the agent-generated public address, then click **Claim 3 Testnet SUI**. If pending, click **Check claim status**; **Refresh status** only reloads readiness and stored status.

For local testing, using Node 22+, apply migrations and run the API/site preview:

```sh
npx wrangler d1 migrations apply suibasecamp-attendance --local
npm run community:dev
```

In a second terminal, `npm run presenter` serves the presenter and the same static pages at port 4180. Its participant and faucet routes proxy only to the local API at port 4181, including writes. It does not write production data. Port 4181 is also a standalone preview of the public site. Local claims can send real testnet tokens only if a signing key is configured in the ignored `.dev.vars` file. Use fake senders in tests; do not submit claims just to check the UI.

Production uses migrations `0002_participants.sql` through `0004_faucet_claims.sql` for passes, visibility consent and one-time claims. Apply pending migrations with the remote D1 migration command before publishing future schema changes. Existing QR codes point at the production domain and its workshop landing page.

The complete `presenter-local/` directory, private notes and local PPTX/Markdown presentation exports are ignored by Git. Cloudflare deploys only `site/` plus Pages Functions; presenter files remain outside that deployment root. The public slide deck and AI setup Markdown guide are intentionally part of the website.
