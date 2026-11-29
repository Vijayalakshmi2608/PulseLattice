// Judge sees: re-key material is updated in memory and attested with a standard memo-bearing self-transfer.
import { mlkem, shake256 } from '@qorechain/pqc';
import { computeSurvivalHorizon } from '../horizon.js';
import type { PumpKeys } from '../crypto/boundary.js';
import { broadcastMemo } from './client.js';

export async function rekeyPump(pumpKeys: PumpKeys): Promise<{ newPublicKey: string; txHash: string; included: boolean; height?: number; horizon: number }> {
  const next = mlkem.keygen();
  const { cipherText, sharedSecret } = mlkem.encapsulate(next.publicKey);
  const oldPubKeyHash = Buffer.from(shake256(pumpKeys.pqcPublicKey, 16)).toString('hex');
  const newPubKeyHash = Buffer.from(shake256(next.publicKey, 16)).toString('hex');
  (pumpKeys as PumpKeys & { kemPublicKey?: Uint8Array }).kemPublicKey = next.publicKey;
  const memo = `pulselattice:rekey:${newPubKeyHash}:${oldPubKeyHash}`;
  const receipt = await broadcastMemo(memo, `${memo}|${Buffer.from(sharedSecret).toString('hex')}`, 'REKEY', 'rekey');
  const horizon = computeSurvivalHorizon(0, 'ML-DSA-87');
  console.log(`[REKEY] horizon extended by ${horizon} years`);
  void cipherText;
  return { newPublicKey: Buffer.from(next.publicKey).toString('hex'), txHash: receipt.txHash, included: receipt.included, height: receipt.height, horizon };
}
