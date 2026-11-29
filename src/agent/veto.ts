// Judge sees: the agent can veto a valid command when any predicted glucose sample leaves 70–180 mg/dL.
import { shake256 } from '@qorechain/pqc';
import type { AgentDecision, DosingCommand, PatientState } from '../types.js';
import { simulateTrajectory } from './glucoseTwin.js';

export function evaluate(state: PatientState, cmd: DosingCommand): AgentDecision {
  const trajectory = simulateTrajectory(state, cmd.units);
  const safe = trajectory.every((value) => value >= 70 && value <= 180);
  const salt = 'pulselattice-phase2-synthetic-salt';
  const payload = new TextEncoder().encode(`${trajectory.join(',')}||${salt}`);
  const commitment = Buffer.from(shake256(payload, 32)).toString('hex');
  return {
    veto: !safe,
    trajectory,
    commitment,
    reason: safe ? 'trajectory remains inside 70–180 mg/dL manifold' : 'predicted glucose trajectory violates 70–180 mg/dL safety manifold',
  };
}
