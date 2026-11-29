# AI-native development notes

PulseLattice was developed in a human-directed, AI-assisted workflow over a seven-day hackathon timeline. Human direction determined the architecture, threat model, safety boundaries, test cases, deployment target, and final acceptance criteria. AI assistance accelerated implementation, refactoring, documentation, dashboard design, and validation; it did not replace human review or authorize claims beyond the demonstrator evidence.

## Required AI-native workflow

### 1. Strict ML-DSA boundary

The first directed workflow asked the AI to build and test a strict post-quantum command boundary. Every command must carry a valid ML-DSA-87 signature before the agent, actuator, Cosmos anchoring path, or EVM vault can be reached. The resulting verifier was kept isolated from patient state, the glucose twin, the agent, and chain clients, and the classical-only stolen-key replay was required to stop before downstream calls.

### 2. MsgAnchorDecision schema correction

During integration, the AI was directed to fix the `MsgAnchorDecision` phantom schema rather than preserve an unsupported message type. The implementation switched to a standard `MsgSend` with a memo carrying the decision anchor, using the documented Diana transaction path. This change was human-directed and validated against the available SDK and testnet behavior; it avoids claiming a custom chain message that the deployed schema does not provide.

### 3. Physiological twin and simulated ZK circuit

The AI was directed to generate the deterministic physiological twin and the simulated zero-knowledge circuit layer. The twin uses synthetic 12-sample glucose trajectories to evaluate safe-band behavior. The circuit layer creates a commitment and signed attestation that can be verified by the dashboard. It is explicitly labeled simulated: it is not a SNARK, does not prove malicious-agent computation in zero knowledge, and does not use real patient data.

## Human direction and review

Human review selected the QoreChain Diana testnet, required the 10U single-dose and 30U daily on-chain rules, required agent-only veto pause behavior, required ML-DSA-87 verification through the Diana precompile integration point, and required explicit real-versus-simulated disclosures. Human review also rejected unsupported schema assumptions, checked transaction scopes, reviewed the deployment configuration, and ran the regression demos before submission.

## Security and honesty checks

- ML-DSA-87 and ML-KEM-1024 operations use the QoreChain packages rather than handwritten cryptographic implementations.
- The standalone verifier imports only `@qorechain/pqc` and does not import patient state, the glucose twin, the agent, or the chain client.
- The commitment verifier is labeled a simulated circuit and is not presented as a SNARK.
- The stolen-key replay asserts zero agent, actuator, and anchor calls for a classical-only command.
- The EVM vault compiles independently and reports an explicit offline/mock state when the Diana precompile or vault configuration is unavailable.
- Credentials remain in the ignored `.env` file and are never published in this document.

## Validation commands

```bash
npm run build
npx tsc --noEmit --strict --target ES2022 --module ES2022 --moduleResolution Bundler --lib ES2022,DOM dashboard/app.ts
npm run demo:boundary
npm run demo:veto
npm run demo:horizon
npm run demo:attack
npm run deploy:vault
```

The final two commands have different purposes: `demo:attack` is an offline regression path, while `deploy:vault` is an explicitly configured Diana EVM deployment path and must not be run without funded testnet credentials, the required clinician and agent parameters, and operator confirmation for any broadcast.
