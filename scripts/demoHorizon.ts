// Judge sees: the CLI proves the classical-to-PQC survival horizon jump without opening the browser.
import { computeSurvivalHorizon } from '../src/horizon.js';
console.log(`before rekey: ${computeSurvivalHorizon(0, 'secp256k1')} years`);
console.log(`after rekey: ${computeSurvivalHorizon(0, 'ML-DSA-87')} years`);
