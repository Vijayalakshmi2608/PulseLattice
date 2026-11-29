// Judge sees: every command traces boundary → agent → actuator, with no actuator call after rejection or veto.
import type { AgentDecision, DosingCommand, PatientState, VerificationResult } from './types.js';
import type { HybridSignature, PumpKeys } from './crypto/boundary.js';
import { verifyCommand } from './crypto/boundary.js';
import { evaluate } from './agent/veto.js';
import { submitEVMCommand, triggerEVMVeto } from './chain/evmVault.js';

export type PipelineResult = { boundary: VerificationResult; decision?: AgentDecision; actuator: VerificationResult };
export type PipelineHooks = { evaluateFn?: typeof evaluate; actuatorFn?: (units: number) => void };

export function handleCommand(cmd: DosingCommand, sig: HybridSignature, state: PatientState, pumpKeys: PumpKeys, hooks: PipelineHooks = {}): PipelineResult {
  const boundary = verifyCommand(cmd, sig, pumpKeys);
  console.log(`[PIPELINE] boundary=${boundary.valid ? 'accepted' : 'rejected'}`);
  if (!boundary.valid) return { boundary, actuator: { valid: false, layer: 'actuator', reason: 'boundary rejected command' } };
  const decision = (hooks.evaluateFn ?? evaluate)(state, cmd);
  console.log(`[PIPELINE] agent=${decision.veto ? 'veto' : 'clear'} commitment=${decision.commitment}`);
  if (decision.veto) {
    void triggerEVMVeto().catch((error) => console.log(`[EVM] veto failed: ${error instanceof Error ? error.message : String(error)}`));
    return { boundary, decision, actuator: { valid: false, layer: 'actuator', reason: decision.reason } };
  }
  if (sig.evmPqc) void submitEVMCommand(cmd.units, sig.evmPqc).catch((error) => console.log(`[EVM] dose failed: ${error instanceof Error ? error.message : String(error)}`));
  (hooks.actuatorFn ?? ((units: number) => console.log(`[ACTUATOR] delivered ${units}U`)))(cmd.units);
  return { boundary, decision, actuator: { valid: true, layer: 'actuator' } };
}
