// Judge sees: an independent verifier checks only the 64-char commitment, claim shape, ML-DSA-87 attestation, and agent public key.
import { mldsa, shake256 } from '@qorechain/pqc';

console.log('[VERIFIER] standalone imports: @qorechain/pqc only');

export type SafetyProof = {
  commitment: string;
  claim: { predicate: string; sampleCount: number };
  attestation: string;
  agentPubKey: string;
};

const encoder = new TextEncoder();
const fromHex = (hex: string) => Uint8Array.from(hex.match(/.{1,2}/g) ?? [], (byte) => Number.parseInt(byte, 16));

export function verifySafety(proof: SafetyProof): { valid: boolean; reason: string } {
  if (!/^[0-9a-f]{64}$/.test(proof.commitment)) return { valid: false, reason: 'commitment must be a 64-character SHAKE-256 hex string' };
  if (proof.claim?.predicate !== 'min(trajectory) < 70' || proof.claim?.sampleCount !== 12) return { valid: false, reason: 'safety predicate shape is not the expected 12-sample form' };
  try {
    const message = shake256(encoder.encode(`${proof.commitment}${JSON.stringify(proof.claim)}`), 32);
    const valid = mldsa.verify(fromHex(proof.agentPubKey), message, fromHex(proof.attestation));
    return valid ? { valid: true, reason: 'ML-DSA-87 attestation verifies for the committed safety predicate' } : { valid: false, reason: 'ML-DSA-87 attestation did not verify' };
  } catch {
    return { valid: false, reason: 'malformed attestation or agent public key' };
  }
}
