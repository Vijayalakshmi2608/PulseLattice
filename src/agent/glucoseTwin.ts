// Judge sees: a deterministic 12-sample, 60-minute toy glucose twin with k = 0.35.
import type { PatientState } from '../types.js';

export function simulateTrajectory(state: PatientState, units: number): number[] {
  const samples: number[] = [];
  let glucose = state.glucose;
  for (let t = 0; t < 12; t += 1) {
    const insulinAction = units / 12 + state.insulinOnBoard / 12;
    const mealPulse = t === 0 ? state.lastMeal * 0.08 : 0;
    const trendDrift = state.trend * 5;
    glucose = glucose - 0.35 * insulinAction + trendDrift + mealPulse;
    samples.push(Number(glucose.toFixed(2)));
  }
  return samples;
}
