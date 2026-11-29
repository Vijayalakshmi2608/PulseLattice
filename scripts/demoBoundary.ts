// Judge sees: a classical-only command is rejected at [BOUNDARY], then a hybrid ML-DSA-87 command is accepted.
import { generateClinicianKeys, generatePumpKeys, signCommand, verifyCommand } from '../src/crypto/boundary.js';
const clinician = generateClinicianKeys();
const pump = generatePumpKeys();
const cmd = { patientId: 'SYNTH-001', units: 2, timestamp: 1732534200000, nonce: 1 };
const classicalOnly = signCommand(cmd, clinician, { classicalOnly: true });
console.log('classical-only:', verifyCommand(cmd, classicalOnly, { ...pump, pqcPublicKey: clinician.pqc.publicKey }));
const hybrid = signCommand(cmd, clinician);
console.log('hybrid:', verifyCommand(cmd, hybrid, { ...pump, pqcPublicKey: clinician.pqc.publicKey }));
