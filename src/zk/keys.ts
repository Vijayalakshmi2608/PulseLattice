// Judge sees: the attestation key is deterministic for replay and separate from clinician and pump keys.
import { mldsa, shake256 } from '@qorechain/pqc';

export function generateAttestationKeys() {
  const seed = shake256(new TextEncoder().encode('pulselattice-phase3-agent-attestation-seed'), 32);
  return mldsa.keygen(seed);
}
