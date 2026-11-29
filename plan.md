# PulseLattice implementation plan

## Product shape

PulseLattice is a synthetic-data command-integrity demonstrator. The server exposes the Phase 1 pipeline and Phase 2 receipt/re-key/horizon surfaces. The browser dashboard is a deliberately glanceable observability surface rather than a patient-control UI.

## Implementation

The cryptographic boundary uses the real `@qorechain/pqc` ML-DSA-87 and SHAKE-256 primitives. A hybrid signature carries the PQC signature plus a classical placeholder lane. Verification requires the PQC half and never falls back to the classical lane. The classical lane is explicitly marked as a demo stub because a real secp256k1 private-key implementation is outside this Phase 1 boundary.

The glucose twin is deterministic and synthetic. The veto evaluates all 12 five-minute samples against the 70–180 mg/dL manifold and commits to the trajectory with SHAKE-256. The orchestration emits boundary, agent, and actuator traces.

Phase 2 adds a Diana testnet adapter. With `QORECHAIN_MNEMONIC` and `QORECHAIN_RECIPIENT` configured, the adapter retains the real SDK path for hybrid transactions. Without credentials or when the network cannot be reached, it emits deterministic `[CHAIN-MOCK]` receipts so the dashboard remains repeatable.

## Project structure

- `src/types.ts`: shared command, patient, decision, and verification types.
- `src/crypto/boundary.ts`: ML-DSA-87 key generation, signing, and strict verification.
- `src/agent/glucoseTwin.ts`: deterministic toy physiology model.
- `src/agent/veto.ts`: safety-manifold decision and trajectory commitment.
- `src/pipeline.ts`: boundary → agent → actuator orchestration.
- `src/chain/*`: Diana client, receipt fallback, and re-keying.
- `src/server.ts`: HTTP + SSE API and static dashboard server.
- `dashboard/*`: watchable single-page dashboard.
- `scripts/*`: deterministic judge-facing CLI demos.
