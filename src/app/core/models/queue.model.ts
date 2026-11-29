export type VisitType = 'New Consultation' | 'Follow-up' | 'Urgent';

export interface Laboratory {
  id: string;
  /** Identifier used by the trained ML model (AI/ai.py). */
  labCode: 'LAB_01' | 'LAB_02' | 'LAB_03' | 'LAB_04';
  name: string;
  area: string;
  address: string;
  waitingCount: number;
  nowServingNumber: string;
  nextTicketNumber: string;
  activeDoctors: number;
  avgServiceTimeMin: number;
  hours: string;
  services: string[];
  description: string;
}

export interface PredictionResponse {
  patients_ahead: number;
  predicted_wait_minutes: number;
  estimated_turn_time: string;
  explanation: string;
}

export interface ActiveQueueTicket extends PredictionResponse {
  ticketNumber: string;
  patientName: string;
  visitType: VisitType;
  laboratory: Laboratory;
  joinedAt: Date;
  lastUpdated: Date;
  initialWaitingCount: number;
  /** ML estimate at join time, kept so the remaining wait can count down in real time. */
  initialPredictedWaitMinutes: number;
}
