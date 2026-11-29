// Judge sees: shared typed records for commands, synthetic patient state, agent decisions, and verification layers.
export type DosingCommand = {
  patientId: string;
  units: number;
  timestamp: number;
  nonce: number;
};

export type PatientState = {
  glucose: number;
  trend: number;
  insulinOnBoard: number;
  lastMeal: number;
};

export type AgentDecision = {
  veto: boolean;
  trajectory: number[];
  commitment: string;
  reason: string;
};

export type VerificationResult = {
  valid: boolean;
  layer: 'boundary' | 'agent' | 'actuator';
  reason?: string;
};
