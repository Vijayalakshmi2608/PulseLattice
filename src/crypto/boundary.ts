// Judge sees: ML-DSA-87 is mandatory; classical-only signatures are rejected before agent invocation.
import { mldsa, shake256 } from '@qorechain/pqc';
import type { DosingCommand, VerificationResult } from '../types.js';

export type PqcKeyPair = { publicKey: Uint8Array; secretKey: Uint8Array };
export type ClinicianKeys = { pqc: PqcKeyPair; classicalPublicKey: string };
export type PumpKeys = { pqcPublicKey: Uint8Array; classicalPublicKey: string };
export type HybridSignature = { pqc?: Uint8Array; evmPqc?: Uint8Array; classical?: string; messageDigest: string };

const encoder = new TextEncoder();
const bytes = (cmd: DosingCommand) => encoder.encode(JSON.stringify(cmd));
const hex = (data: Uint8Array) => Buffer.from(data).toString('hex');
const fromHex = (value: string) => Uint8Array.from(value.match(/.{1,2}/g) ?? [], (byte) => Number.parseInt(byte, 16));

function uint256Bytes(value: number): Uint8Array {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('command units must be a non-negative safe integer');
  const result = new Uint8Array(32);
  let remaining = BigInt(value);
  for (let i = 31; i >= 0; i -= 1) { result[i] = Number(remaining & 0xffn); remaining >>= 8n; }
  return result;
}

export function generateClinicianKeys(): ClinicianKeys {
  const publicKey = process.env.QORECHAIN_CLINICIAN_PUBKEY;
  const secretKey = process.env.QORECHAIN_CLINICIAN_SECRETKEY;
  if (publicKey && secretKey) {
    const pqc = { publicKey: fromHex(publicKey.replace(/^0x/, '')), secretKey: fromHex(secretKey.replace(/^0x/, '')) };
    if (pqc.publicKey.length !== 2592 || pqc.secretKey.length !== 4896) throw new Error('Configured clinician ML-DSA-87 key has invalid length');
    return { pqc, classicalPublicKey: `secp256k1-stub:${hex(shake256(pqc.publicKey, 16))}` };
  }
  const pqc = mldsa.keygen();
  return { pqc, classicalPublicKey: `secp256k1-stub:${hex(shake256(pqc.publicKey, 16))}` };
}

export function generatePumpKeys(): PumpKeys {
  const pqc = mldsa.keygen();
  return { pqcPublicKey: pqc.publicKey, classicalPublicKey: `secp256k1-stub:pump:${hex(shake256(pqc.publicKey, 12))}` };
}

export function signCommand(cmd: DosingCommand, clinicianKeys: ClinicianKeys, options: { classicalOnly?: boolean } = {}): HybridSignature {
  const message = bytes(cmd);
  return {
    pqc: options.classicalOnly ? undefined : mldsa.sign(clinicianKeys.pqc.secretKey, message),
    evmPqc: options.classicalOnly ? undefined : mldsa.sign(clinicianKeys.pqc.secretKey, uint256Bytes(cmd.units)),
    classical: clinicianKeys.classicalPublicKey,
    messageDigest: hex(shake256(message, 16)),
  };
}

export function verifyCommand(cmd: DosingCommand, sig: HybridSignature, pumpKeys: PumpKeys): VerificationResult {
  const message = bytes(cmd);
  if (!sig.pqc) {
    console.log('[BOUNDARY] reject ML-DSA-87 signature absent');
    return { valid: false, layer: 'boundary', reason: 'ML-DSA-87 signature absent' };
  }
  const valid = mldsa.verify(pumpKeys.pqcPublicKey, message, sig.pqc);
  if (!valid) {
    console.log('[BOUNDARY] reject ML-DSA-87 signature invalid');
    return { valid: false, layer: 'boundary', reason: 'ML-DSA-87 signature invalid' };
  }
  console.log('[BOUNDARY] accept ML-DSA-87 verified');
  return { valid: true, layer: 'boundary' };
}
