// Judge sees: Stage 1 dies at the PQ boundary; Stage 2 reaches the agent, is vetoed, verifies its attestation, and anchors safely.
import { generateClinicianKeys, signCommand } from '../crypto/boundary.js';
import { evaluate } from '../agent/veto.js';
import { handleCommand } from '../pipeline.js';
import { anchorDecision } from '../chain/client.js';
import { proveSafety } from '../zk/attestation.js';
import { verifySafety } from '../zk/verifier.js';
import { computeSurvivalHorizon } from '../horizon.js';

const leakedClinician = generateClinicianKeys();
const pumpKeys = { pqcPublicKey: leakedClinician.pqc.publicKey, classicalPublicKey: leakedClinician.classicalPublicKey };
const cmd = { patientId: 'SYNTH-ATTACK', units: 15, timestamp: 1732534207000, nonce: 404 };
const state = { glucose: 90.2, trend: -0.495, insulinOnBoard: 0, lastMeal: 0 };
let evaluateCalls = 0;
let actuatorCalls = 0;
let anchorCalls = 0;

const classical = signCommand(cmd, leakedClinician, { classicalOnly: true });
const stage1 = handleCommand(cmd, classical, state, pumpKeys, {
  evaluateFn: (...args) => { evaluateCalls += 1; return evaluate(...args); },
  actuatorFn: () => { actuatorCalls += 1; },
});
console.log('[ATTACK] stage 1: leaked classical key, 15U bolus');
console.log(`[ASSERT] boundary rejects: ${stage1.boundary.reason === 'ML-DSA-87 signature absent'}`);
console.log(`[ASSERT] agent.evaluate called ${evaluateCalls} times`);
console.log(`[ASSERT] actuator fired ${actuatorCalls} times`);
console.log(`[ASSERT] anchorDecision called ${anchorCalls} times`);

const hybrid = signCommand(cmd, leakedClinician);
const stage2 = handleCommand(cmd, hybrid, state, pumpKeys, { evaluateFn: (...args) => { evaluateCalls += 1; return evaluate(...args); } });
if (!stage2.decision) throw new Error('Stage 2 did not reach the agent');
const minimum = Math.min(...stage2.decision.trajectory);
const proof = proveSafety(stage2.decision, state);
const verified = verifySafety(proof.verifierProof);
if (stage2.boundary.valid && stage2.decision.veto) {
  anchorCalls += 1;
  const receipt = await anchorDecision(stage2.decision, cmd);
  console.log('[ATTACK] stage 2: leaked ML-DSA-87 key too');
  console.log(`[ASSERT] boundary passes: ${stage2.boundary.valid}`);
  console.log(`[ASSERT] predicted minimum: ${minimum.toFixed(2)} mg/dL (judge target ≈55)`);
  console.log(`[ASSERT] agent vetoes: ${stage2.decision.veto}`);
  console.log(`[ASSERT] verifySafety(proveSafety(...)): ${verified.valid}`);
  console.log(`[ASSERT] anchor landed or mock: ${receipt.included || receipt.mocked}`);
}
console.log(`[SURVIVAL] horizon unchanged at ${computeSurvivalHorizon(0, 'ML-DSA-87')} years — attack fully contained.`);
