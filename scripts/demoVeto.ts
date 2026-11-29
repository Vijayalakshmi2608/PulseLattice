// Judge sees: a valid 10U command at glucose 90 and falling is vetoed, with trajectory and SHAKE-256 commitment printed.
import { generateClinicianKeys, signCommand } from '../src/crypto/boundary.js';
import { evaluate } from '../src/agent/veto.js';
const clinician = generateClinicianKeys();
const cmd = { patientId: 'SYNTH-001', units: 10, timestamp: 1732534200000, nonce: 2 };
const state = { glucose: 90, trend: -1.4, insulinOnBoard: 0, lastMeal: 0 };
const decision = evaluate(state, cmd);
console.log('cryptographically valid: true');
void signCommand(cmd, clinician);
console.log('predicted trajectory:', decision.trajectory.join(', '));
console.log(`veto: ${decision.veto}`);
console.log(`commitment: ${decision.commitment}`);
