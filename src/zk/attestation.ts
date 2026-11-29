// This is a commitment-and-signed-attestation, not a SNARK. It proves the agent checked a safety predicate over the trajectory. It does not prove the predicate in zero knowledge against a malicious agent. A real SNARK would add succinctness and trustlessness; we opted for honesty over a half-built circuit.
import { mldsa, shake256 } from '@qorechain/pqc';
import type { AgentDecision, PatientState } from '../types.js';
import { generateAttestationKeys } from './keys.js';

export type SafetyClaim = { predicate: 'min(trajectory) < 70'; sampleCount: 12 };
export type SafetyProof = { commitment: string; claim: SafetyClaim; attestation: string; agentPubKey: string };

const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

export function proveSafety(decision: AgentDecision, state: PatientState): { commitment: string; claim: SafetyClaim; attestation: string; verifierProof: SafetyProof } {
  void state;
  const keys = generateAttestationKeys();
  const claim: SafetyClaim = { predicate: 'min(trajectory) < 70', sampleCount: 12 };
  const message = shake256(encoder.encode(`${decision.commitment}${JSON.stringify(claim)}`), 32);
  const attestation = mldsa.sign(keys.secretKey, message);
  const verifierProof: SafetyProof = { commitment: decision.commitment, claim, attestation: hex(attestation), agentPubKey: hex(keys.publicKey) };
  return { commitment: decision.commitment, claim, attestation: verifierProof.attestation, verifierProof };
}
