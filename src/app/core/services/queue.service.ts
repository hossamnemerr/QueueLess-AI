import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, map, tap, throwError } from 'rxjs';
import {
  ActiveQueueTicket,
  Laboratory,
  PredictionResponse,
  VisitType,
} from '../models/queue.model';
import { API_BASE_URL } from '../tokens/api.token';

const TICKET_STORAGE_KEY = 'queueless_active_ticket';

// Offline estimate = base minutes + one average service time per waiting patient.
// avgServiceTimeMin below is the mean service_duration per lab in the training data (AI/),
// and the base matches the intercept of wait_time vs. patients ahead in that data.
const FALLBACK_BASE_MIN = 2.5;

// Must match PEAK_HOURS in AI/ai.py so the refreshed explanation uses the same wording.
const PEAK_HOURS = new Set([11, 12, 13, 14, 17, 18, 19, 20]);

/** "N-031" + 1 -> "N-032"; "N-031" - 1 -> "N-030" (keeps prefix and zero padding). */
function shiftTicketNumber(ticket: string, delta: number): string {
  const match = /^(.*?)(\d+)$/.exec(ticket);
  if (!match) return ticket;
  const [, prefix, digits] = match;
  const next = Math.max(0, Number(digits) + delta);
  return `${prefix}${String(next).padStart(digits.length, '0')}`;
}

function nextTicketNumber(ticket: string): string {
  return shiftTicketNumber(ticket, 1);
}

const INITIAL_LABS: Laboratory[] = [
  {
    id: 'clearview',
    labCode: 'LAB_01',
    name: 'Clearview Clinical Lab',
    area: 'Eastside',
    address: '98 Sunrise Street',
    waitingCount: 1,
    nowServingNumber: 'C-014',
    nextTicketNumber: 'C-016',
    activeDoctors: 1,
    avgServiceTimeMin: 10.7,
    hours: '8:30 AM–10:30 PM',
    services: ['Routine blood tests', 'Thyroid panel', 'Vitamin screening'],
    description:
      'Modern diagnostic center offering quick walk-in sample collection with minimal waiting.',
  },
  {
    id: 'harbor',
    labCode: 'LAB_02',
    name: 'Harbor Medical Lab',
    area: 'Riverside',
    address: '42 Harbor Road',
    waitingCount: 3,
    nowServingNumber: 'H-018',
    nextTicketNumber: 'H-022',
    activeDoctors: 1,
    avgServiceTimeMin: 10.9,
    hours: '8:30 AM–10:30 PM',
    services: ['Complete blood count', 'Glucose tests', 'Allergy panel'],
    description:
      'Accessible riverside laboratory focused on transparent first-come, first-served patient flow.',
  },
  {
    id: 'northstar',
    labCode: 'LAB_03',
    name: 'Northstar Diagnostics',
    area: 'Central District',
    address: '18 Oak Avenue',
    waitingCount: 6,
    nowServingNumber: 'N-024',
    nextTicketNumber: 'N-031',
    activeDoctors: 1,
    avgServiceTimeMin: 10.9,
    hours: '8:30 AM–10:30 PM',
    services: ['Routine blood tests', 'Glucose tests', 'Lipid profile'],
    description:
      'A neighborhood medical laboratory for routine diagnostic testing. Join the virtual queue, keep an eye on your place, and visit when your turn is approaching.',
  },
  {
    id: 'evergreen',
    labCode: 'LAB_04',
    name: 'Evergreen Pathology',
    area: 'West End',
    address: '7 Cedar Lane',
    waitingCount: 8,
    nowServingNumber: 'E-041',
    nextTicketNumber: 'E-050',
    activeDoctors: 1,
    avgServiceTimeMin: 11.0,
    hours: '8:30 AM–10:30 PM',
    services: ['Pathology diagnostics', 'Hormone assays', 'Lipid profile'],
    description: 'Comprehensive clinical pathology facility with live virtual queue tracking.',
  },
];

@Injectable({ providedIn: 'root' })
export class QueueStateService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_BASE_URL);

  private readonly _labs = signal<Laboratory[]>(INITIAL_LABS);
  private readonly _activeTicket = signal<ActiveQueueTicket | null>(null);
  private readonly _loading = signal<boolean>(false);
  private readonly _apiError = signal<string | null>(null);
  private readonly _mlConnected = signal<boolean>(false);
  private readonly _estimates = signal<Record<string, number>>({});

  readonly labs = this._labs.asReadonly();
  readonly activeTicket = this._activeTicket.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly apiError = this._apiError.asReadonly();
  readonly mlConnected = this._mlConnected.asReadonly();
  readonly estimates = this._estimates.asReadonly();

  readonly hasTicket = computed(() => this._activeTicket() !== null);

  constructor() {
    this.restoreFromStorage();
    // Catch up immediately after a refresh instead of waiting for the first tracker tick.
    this.refreshQueueProgress();
  }

  getLabById(id: string): Laboratory | undefined {
    return this._labs().find((l) => l.id === id);
  }

  /** Local estimate (minutes), used only while the ML API has not answered. */
  fallbackWait(lab: Laboratory): number {
    return (lab.waitingCount * lab.avgServiceTimeMin) / lab.activeDoctors + FALLBACK_BASE_MIN;
  }

  /** Best available estimate for a lab: the model's answer if we have it, else the fallback. */
  estimatedWait(lab: Laboratory): number {
    return this._estimates()[lab.id] ?? this.fallbackWait(lab);
  }

  // Single place that talks to POST /predict.
  // queue_length includes the arriving patient; the model also takes the lab and arrival hour.
  private predict(lab: Laboratory) {
    return this.http
      .post<PredictionResponse>(`${this.apiUrl}/predict`, {
        lab_id: lab.labCode,
        queue_length: lab.waitingCount + 1,
        arrival_hour: new Date().getHours(),
      })
      .pipe(
        // The API server may run in UTC, so recompute the ETA in the visitor's local time.
        map((res) => ({
          ...res,
          estimated_turn_time: this.formatTurnTime(res.predicted_wait_minutes),
        }))
      );
  }

  private storeEstimate(labId: string, res: PredictionResponse): void {
    this._estimates.update((map) => ({ ...map, [labId]: res.predicted_wait_minutes }));
    this._mlConnected.set(true);
  }

  private clearEstimate(labId: string): void {
    this._estimates.update((map) => {
      const next = { ...map };
      delete next[labId];
      return next;
    });
  }

  // Live preview call to the FastAPI ML model when viewing a lab
  fetchLabEstimate(lab: Laboratory) {
    return this.predict(lab).pipe(
      tap((res) => {
        this.storeEstimate(lab.id, res);
        this._apiError.set(null);
      }),
      catchError((err: Error) => {
        this._mlConnected.set(false);
        this._apiError.set(err.message);
        return throwError(() => err);
      })
    );
  }

  // Silent health check so the status strip is accurate on every page load.
  checkMlStatus(): void {
    this.http.get<{ status: string }>(`${this.apiUrl}/`).subscribe({
      next: () => this._mlConnected.set(true),
      error: () => this._mlConnected.set(false),
    });
  }

  // Silent background estimates for the laboratory cards (cards fall back locally if offline).
  loadLabEstimates(): void {
    for (const lab of this._labs()) {
      if (this._estimates()[lab.id] !== undefined) continue;
      this.predict(lab).subscribe({
        next: (res) => this.storeEstimate(lab.id, res),
        error: () => {
          // Keep the local estimate on the card; the details page reports the offline state.
        },
      });
    }
  }

  // Join virtual queue and store live ML prediction
  joinLaboratoryQueue(lab: Laboratory, patientName: string, visitType: VisitType) {
    if (this._activeTicket()) {
      return throwError(
        () => new Error('You already have an active queue ticket. Leave it before joining another.')
      );
    }

    this._loading.set(true);
    this._apiError.set(null);

    return this.predict(lab).pipe(
      tap((res) => {
        const now = new Date();
        this._activeTicket.set({
          ...res,
          ticketNumber: lab.nextTicketNumber,
          patientName,
          visitType,
          laboratory: lab,
          joinedAt: now,
          lastUpdated: now,
          initialWaitingCount: lab.waitingCount,
          initialPredictedWaitMinutes: res.predicted_wait_minutes,
        });
        this.occupySpot(lab.id);
        this._mlConnected.set(true);
        this._loading.set(false);
        this.persistTicket();
      }),
      catchError((err: Error) => {
        this._loading.set(false);
        this._apiError.set(err.message);
        return throwError(() => err);
      })
    );
  }

  // The patient takes the next ticket number and adds one to the lab's waiting line.
  private occupySpot(labId: string): void {
    this._labs.update((list) =>
      list.map((item) =>
        item.id === labId
          ? {
              ...item,
              waitingCount: item.waitingCount + 1,
              nextTicketNumber: nextTicketNumber(item.nextTicketNumber),
            }
          : item
      )
    );
    this.clearEstimate(labId); // the cached estimate for this lab is now stale
  }

  // Leaving frees the spot in the line. Ticket numbers are never reused.
  private releaseSpot(labId: string): void {
    this._labs.update((list) =>
      list.map((item) =>
        item.id === labId ? { ...item, waitingCount: Math.max(0, item.waitingCount - 1) } : item
      )
    );
    this.clearEstimate(labId);
  }

  private formatTurnTime(minutes: number): string {
    const turn = new Date(Date.now() + Math.max(0, minutes) * 60_000);
    return turn.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  /** True once the user's wait has reached zero and they are being served. */
  isTicketYourTurn(ticket: ActiveQueueTicket): boolean {
    return ticket.patients_ahead <= 0 && ticket.predicted_wait_minutes <= 0.1;
  }

  /** The ticket currently at the counter. */
  servingNumber(ticket: ActiveQueueTicket): string {
    if (this.isTicketYourTurn(ticket)) return ticket.ticketNumber;
    return shiftTicketNumber(ticket.ticketNumber, -(ticket.patients_ahead + 1));
  }

  /** Real sequential ticket numbers for the waiting line, ending with the user's ticket. */
  queueNumbers(ticket: ActiveQueueTicket): string[] {
    if (this.isTicketYourTurn(ticket)) return [];
    const total = Math.max(1, ticket.patients_ahead + 1);
    return Array.from({ length: total }, (_, index) =>
      shiftTicketNumber(ticket.ticketNumber, index - (total - 1))
    );
  }

  /**
   * Recomputes the ticket from real elapsed time. The initial ML wait is treated as the
   * total wait, so the queue position and the countdown both advance with the clock instead
   * of losing one patient every 15 seconds.
   */
  refreshQueueProgress(): void {
    const current = this._activeTicket();
    if (!current) return;

    const initialAhead = Math.max(0, current.initialWaitingCount);
    const totalWait = Math.max(
      0,
      Number.isFinite(current.initialPredictedWaitMinutes)
        ? current.initialPredictedWaitMinutes
        : current.predicted_wait_minutes
    );
    const elapsedMinutes = Math.max(0, (Date.now() - current.joinedAt.getTime()) / 60_000);
    const remainingWait = Math.max(0, totalWait - elapsedMinutes);
    // The wait covers the patient already in service plus everyone waiting ahead, so split
    // it over (ahead + 1) service slots. This leaves a real "You're next" phase at the end.
    const perPatientMinutes = totalWait / (initialAhead + 1);

    const servedCount =
      initialAhead > 0 && perPatientMinutes > 0
        ? Math.min(initialAhead, Math.floor(elapsedMinutes / perPatientMinutes))
        : 0;
    let patientsAhead = Math.max(0, initialAhead - servedCount);
    if (remainingWait <= 0.1) patientsAhead = 0;

    const waitMinutes = Math.round(remainingWait * 10) / 10;
    const servingNumber = this.servingNumber({
      ...current,
      patients_ahead: patientsAhead,
      predicted_wait_minutes: waitMinutes,
    });
    const updated: ActiveQueueTicket = {
      ...current,
      patients_ahead: patientsAhead,
      predicted_wait_minutes: waitMinutes,
      estimated_turn_time: this.formatTurnTime(waitMinutes),
      explanation: this.buildExplanation(current, patientsAhead, waitMinutes),
      lastUpdated: new Date(),
      laboratory: {
        ...current.laboratory,
        nowServingNumber: servingNumber,
      },
    };

    this._activeTicket.set(updated);
    // Keep the laboratory snapshot in sync when the user visits the lab page again.
    this._labs.update((list) =>
      list.map((lab) =>
        lab.id === updated.laboratory.id ? { ...lab, nowServingNumber: servingNumber } : lab
      )
    );
    this.persistTicket();
  }

  private buildExplanation(
    ticket: ActiveQueueTicket,
    patientsAhead: number,
    waitMinutes: number
  ): string {
    const periodLabel = PEAK_HOURS.has(ticket.joinedAt.getHours())
      ? 'peak hours'
      : 'regular hours';
    return (
      `Estimated wait is ~${Math.round(waitMinutes)} mins at ${ticket.laboratory.name} ` +
      `with queue position #${patientsAhead + 1} (${patientsAhead} patient(s) ahead) ` +
      `during ${periodLabel}.`
    );
  }

  leaveQueue(): void {
    const ticket = this._activeTicket();
    if (!ticket) return;
    this._activeTicket.set(null);
    this.releaseSpot(ticket.laboratory.id);
    this.persistTicket();
  }

  dismissError(): void {
    this._apiError.set(null);
  }

  // --- persistence: the active ticket survives a page refresh -----------------------------

  private persistTicket(): void {
    try {
      const ticket = this._activeTicket();
      if (ticket) {
        localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(ticket));
      } else {
        localStorage.removeItem(TICKET_STORAGE_KEY);
      }
    } catch {
      // Storage can be unavailable (private mode / quota); the app keeps working in memory.
    }
  }

  private restoreFromStorage(): void {
    try {
      const saved = localStorage.getItem(TICKET_STORAGE_KEY);
      if (!saved) return;
      const ticket = JSON.parse(saved) as ActiveQueueTicket;
      if (!this.getLabById(ticket.laboratory?.id)) throw new Error('Unknown laboratory');

      this._activeTicket.set({
        ...ticket,
        joinedAt: new Date(ticket.joinedAt),
        lastUpdated: new Date(ticket.lastUpdated),
        // Older saved tickets predate this field; fall back to their current estimate.
        initialPredictedWaitMinutes: Number.isFinite(ticket.initialPredictedWaitMinutes)
          ? ticket.initialPredictedWaitMinutes
          : ticket.predicted_wait_minutes,
      });
      // The lab list resets on refresh, so re-apply the spot this ticket occupies.
      this.occupySpot(ticket.laboratory.id);
    } catch {
      try {
        localStorage.removeItem(TICKET_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
  }
}
