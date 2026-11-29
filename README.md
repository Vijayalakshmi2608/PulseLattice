# PulseLattice

[![License: MIT](https://img.shields.io/badge/License-MIT-55f2c0.svg)](LICENSE) [![Network: QoreChain Diana](https://img.shields.io/badge/Network-QoreChain%20Diana-8dcfff.svg)](https://qorechain.com) [![Category: Post-Quantum AI Agents](https://img.shields.io/badge/Category-Post--Quantum%20AI%20Agents-c7a5ff.svg)](#four-pillars-of-pulselattice) [![Crypto: ML-DSA-87 | ML-KEM-1024](https://img.shields.io/badge/Crypto-ML--DSA--87%20%7C%20ML--KEM--1024-ffc66d.svg)](#real-vs-simulated)

**Category:** Post-Quantum AI Agents · **Secondary award:** Q-Day Survivor

> **One-line pitch:** PulseLattice makes a valid insulin command earn permission three times: at the post-quantum boundary, inside an independent physiological veto, and inside an on-chain EVM spending guard.

## The problem

Medical implants can remain in service for a decade or longer, while the cryptographic assumptions protecting their command channels can change much sooner. A stolen classical signing key creates a harvest-now, decrypt-later risk: an attacker can preserve today’s traffic and prepare tomorrow’s command path for a device that still has years of operational life.

The safety problem is not solved by cryptography alone. A command can be authentic and still be physiologically dangerous. PulseLattice therefore separates command integrity from dosing authority and makes each layer observable in one judge-facing console. The design is informed by the [FDA February 2026 medical-device cybersecurity guidance](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/cybersecurity-medical-devices-quality-management-system-considerations-and-content-premarket) and [MITRE’s April 2026 medical-device cybersecurity risk analysis](https://www.mitre.org/sites/default/files/2026-04/PR-26-0682-Cybersecurity-Risk-Analysis.pdf).

## Four pillars of PulseLattice

- **The Boundary — post-quantum command integrity.** Every dosing command must carry a valid ML-DSA-87 signature. A classical-only signature is rejected before the agent, actuator, chain anchor, or EVM vault is reachable.

- **The AI Veto — independent physiological authority.** A cryptographically valid command is evaluated against a deterministic 12-sample glucose twin. If the predicted trajectory crosses below 70 mg/dL or above 180 mg/dL, the agent vetoes it and the actuator remains untouched.

- **The Scoped EVM Window — on-chain spending rules.** `contracts/DosingVault.sol` enforces a 10U maximum single dose, a 30U daily limit, ML-DSA-87 signature verification through Diana’s `0x0a01` precompile, and an agent-only pause. A veto calls `triggerAgentVeto()` on the vault.

- **The Q-Day Horizon — cryptographic continuity.** The dashboard exposes the estimated secure lifetime of the active key material. An ML-KEM re-key moves the demonstrator from a seven-year horizon to a 24-year horizon without weakening the boundary.

## Architecture

```mermaid
sequenceDiagram
    participant C as Clinician
    participant B as PQ Boundary
    participant A as AI Agent
    participant V as EVM Smart Vault
    participant P as Actuator
    C->>B: Hybrid command + ML-DSA-87
    alt Classical-only or invalid PQC signature
        B-->>C: Reject before evaluation
    else ML-DSA-87 valid
        B->>A: Evaluate 12-sample trajectory
        alt Predicted glucose leaves 70–180 mg/dL
            A->>V: triggerAgentVeto()
            V-->>A: isPaused = true
            A-->>C: Veto + commitment attestation
        else Safe trajectory
            A->>V: administerDose(units, signature)
            V-->>P: On-chain dose policy passes
            P-->>C: Actuate within scoped window
        end
    end
```

## The Q-Day Survivor replay

Run the deterministic stolen-key scenario:

```bash
npm run demo:attack
```

Expected judge-facing assertions:

```text
[ATTACK] stage 1: leaked classical key, 15U bolus
[ASSERT] boundary rejects: true
[ASSERT] agent.evaluate called 0 times
[ASSERT] actuator fired 0 times
[ASSERT] anchorDecision called 0 times
[ATTACK] stage 2: leaked ML-DSA-87 key too
[ASSERT] boundary passes: true
[ASSERT] predicted minimum: 55.25 mg/dL (judge target ≈55)
[ASSERT] agent vetoes: true
[ASSERT] verifySafety(proveSafety(...)): true
[ASSERT] anchor landed or mock: true
[SURVIVAL] horizon unchanged at 24 years — attack fully contained.
```

The second stage demonstrates the important boundary: even after the attacker obtains the ML-DSA-87 key, the physiological veto prevents actuator delivery. The dashboard can then verify the commitment without exposing raw glucose values.

## Real vs. simulated

| Real | Simulated | Honest boundary of the claim |
|---|---|---|
| ML-DSA-87 signatures | Deterministic glucose twin | The patient and trajectory are synthetic. |
| ML-KEM-1024 re-key flow | Adversary replay | The attack is a controlled demonstrator scenario. |
| SHAKE-256 commitments | Commitment verifier UI labeled “simulated circuit” | This is not a SNARK and does not prove malicious-agent computation in zero knowledge. |
| Solidity `DosingVault` spending rules | Actuator | The actuator is represented by a local pipeline hook. |
| Diana hybrid-signed Cosmos memo anchors | Patient records | No real patient or pump data is used. |
| EVM `pqcVerify` integration point | Public Diana precompile availability | If governance has not activated the precompile, the adapter reports offline/mock rather than claiming on-chain verification. |

## Quick start

```bash
npm install
npm run build
npm run demo:boundary
npm run demo:veto
npm run demo:horizon
npm run demo:attack
npm run dev
```

Open `http://localhost:3000`. The interactive console includes:

- Live command-stream filters for accepted, vetoed, and rejected events.
- A glucose trajectory chart with safe-band and veto overlays.
- Commitment verification with the exact label `(simulated circuit, real commitment)`.
- Animated Q-Day re-keying from seven to 24 years.
- Live EVM policy status, daily budget utilization, and Active / Paused by AI state.
- Diana chain status and explorer links for real receipts.

## Diana EVM vault

Compile and deploy the smart-account guard on Diana with:

```bash
npm run deploy:vault
```

The deployment script compiles `contracts/DosingVault.sol` with `solc`, derives the EVM wallet from the configured mnemonic, pins EVM chain ID `9800`, and prints the deployed address. Configure `QORECHAIN_EVM_VAULT_ADDRESS` after deployment so the pipeline can call `administerDose` for a clear decision and `triggerAgentVeto` for a veto.

The EVM adapter requires `QORECHAIN_EVM_RPC`, `QORECHAIN_EVM_VAULT_ADDRESS`, and `QORECHAIN_MNEMONIC`. Without a vault address it uses an explicit `[EVM-MOCK]` path. The existing Cosmos lane remains Diana-testnet-only and uses standard 1uqor memo-bearing transfers.

## 🔗 Live Testnet Proof

The following identifiers are scoped to the QoreChain Diana testnet. The contract address and transaction hashes below were verified from Diana receipts; no credential or private key belongs here.

| Item | Diana testnet value |
|---|---|
| Native Testnet Address | `qor1nl5slez3qguklwu7jgyqdkvqdf6kmknaa3wyxf` |
| EVM Derived Address | `0xbDC3238CC54fFaC31766BaddceDF35da946DdD61` |
| EVM Deployer Native Address | `qor1hhpj8rx9flavx9mxhtwuahe4m22xmhtpaetdme` |
| PQC Registration Tx Hash | `4AD5293D5E81FF5D332F16E9E8C41E17D5098CA2F338856C0A3D89FD51B6D7F6` |
| EVM Contract Address | `0x7d858925A211286ce464861f9F1fb2E00F23ff2A` |
| Authorization Window Tx Hash | `A0512E051987B02863877E0E846D0629CDCB9D29C4E9F2AA89D5BD1776CF497F` |
| Contract Deployment Tx Hash | `0xdacf0f607dd5794700afc7839aa1588366071404b43ce661078ef00fd38b171c` |

Real Diana explorer receipts from the Cosmos anchoring flow:

- **Accepted command:** [870CF11958C4E6A95D91C6617813D1C48979B21A24B73292B47DE38C484809A2](https://explorer-testnet.qore.host/tx/870CF11958C4E6A95D91C6617813D1C48979B21A24B73292B47DE38C484809A2)
- **Agent veto:** [8DE72BC80BC41BB0EBA0223449E51B8321429772D0E80B7FA5513FAE57E6C705](https://explorer-testnet.qore.host/tx/8DE72BC80BC41BB0EBA0223449E51B8321429772D0E80B7FA5513FAE57E6C705)
- **Re-key attestation:** [BFF11779D564B344732964EC3305B86375F43784B3EE821049219D1D905F8AAE](https://explorer-testnet.qore.host/tx/BFF11779D564B344732964EC3305B86375F43784B3EE821049219D1D905F8AAE)
- **Boundary rejection:** no transaction by design; the command is stopped before the chain client.

## Production deployment: Vercel + Render

The repository contains a split deployment configuration for the existing application:

- **Vercel:** serves the compiled static dashboard from `public/`. It is not a Vite or Next.js app; `vercel.json` uses `npm ci`, `npm run build:frontend`, and `public` as the output directory.
- **Render:** runs the persistent Node backend because the command pipeline and SSE telemetry require a long-lived process. `render.yaml` builds with `npm ci && npm run build`, starts `dist/server.js`, and checks `GET /health`.

Deploy the backend first. Create a Render Blueprint from `render.yaml`, then set these values in Render's secure environment settings:

```text
CORS_ORIGIN=https://YOUR-VERCEL-DOMAIN
QORECHAIN_REST=https://api-testnet.qore.host
QORECHAIN_EVM_RPC=https://evm-testnet.qore.host
QORECHAIN_EVM_VAULT_ADDRESS=0x7d858925A211286ce464861f9F1fb2E00F23ff2A
QORECHAIN_AGENT_ADDRESS=0xbDC3238CC54fFaC31766BaddceDF35da946DdD61
QORECHAIN_PATIENT_ID=SYNTH-001
ENABLE_STARTUP_DEMO=false
```

The recommended first deployment is read-only for Diana: set the vault address, but leave the mnemonic and clinician signing secrets unset. The backend can then read the real vault rules without being able to broadcast a dose or veto transaction. Startup demonstrations are disabled by default; keep `ENABLE_STARTUP_DEMO=false` in production. Only add the QoreChain mnemonic, clinician public key, clinician secret key, and recipient values when the live command lane is intentionally enabled and a fresh authorization window has been explicitly approved. Keep those values in Render secrets; never place them in Vercel variables or the repository. The deployed vault is preserved and must not be redeployed.

After Render provides its actual service URL, deploy the repository to Vercel with the default project root. Set the browser-safe build variable `VITE_API_BASE_URL` to that exact Render URL and redeploy the Vercel project. The frontend build generates `public/config.js` from this value; it never embeds wallet or signing credentials. Then replace `CORS_ORIGIN` in Render with the exact Vercel production origin and redeploy the backend.

Verify the actual URLs supplied by the platforms:

```bash
curl -fsS https://YOUR-RENDER-SERVICE.onrender.com/health
curl -fsS https://YOUR-VERCEL-DOMAIN/
```

The health response identifies the service, Diana chain ID `9800`, preserved vault address, and synthetic-data boundary. Do not treat a local or mock response as proof of a public deployment. No Vercel or Render URL is claimed here until the platform confirms it.

## AI-native development

See [AI_USAGE.md](AI_USAGE.md) for the implementation notes, validation approach, and explicit boundaries around the commitment verifier and synthetic safety model.

## License

MIT. This is a synthetic-data hackathon demonstrator. It is not medical software and must never control a real pump.

## 📚 Open Source Credits & Acknowledgements

PulseLattice uses and acknowledges the following open-source packages and tools:

- [`@qorechain/sdk`](https://www.npmjs.com/package/@qorechain/sdk) and [`@qorechain/pqc`](https://www.npmjs.com/package/@qorechain/pqc) for QoreChain integration, ML-DSA-87 signatures, ML-KEM-1024 key encapsulation, hybrid signing, and post-quantum verification.
- [`@qorechain/evm`](https://www.npmjs.com/package/@qorechain/evm) for Diana EVM authorization-window helpers and EVM-lane integration.
- [`ethers.js`](https://github.com/ethers-io/ethers.js) for EVM wallet handling, contract deployment, ABI interaction, and transaction receipts.
- [`solc`](https://github.com/ethereum/solidity) for compiling `DosingVault.sol`.
- [`tsx`](https://github.com/privatenumber/tsx) for running TypeScript scripts and the local server directly.
- [`TypeScript`](https://github.com/microsoft/TypeScript) for the type-safe application, pipeline, dashboard, and validation code.
- [`@types/node`](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node) for Node.js type definitions used by the TypeScript build.

Package versions are pinned or range-constrained in [`package.json`](package.json), with the resolved dependency graph recorded in `package-lock.json`.
