import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import {
  ActiveQueueTicket,
  Laboratory,
  PredictionResponse,
  VisitType,
} from '../models/queue.model';
import { API_BASE_URL } from '../tokens/api.token';

const INITIAL_LABS: Laboratory[] = [
  {
    id: 'clearview',
    labCode: 'LAB_01',
    prefix: 'C',
    name: 'Clearview Clinical Lab',
    area: 'Eastside',
    address: '98 Sunrise Street',
    waitingCount: 1,
    nowServingNumber: 'C-014',
    nextTicketNumber: 'C-016',
    activeDoctors: 1,
    avgServiceTimeMin: 12.0,
    hours: '8:30 AM–10:30 PM',
    services: ['Routine blood tests', 'Thyroid panel', 'Vitamin screening'],
    description:
      'Modern diagnostic center offering quick walk-in sample collection with minimal waiting.',
  },
  {
    id: 'harbor',
    labCode: 'LAB_02',
    prefix: 'H',
    name: 'Harbor Medical Lab',
    area: 'Riverside',
    address: '42 Harbor Road',
    waitingCount: 3,
    nowServingNumber: 'H-018',
    nextTicketNumber: 'H-022',
    activeDoctors: 1,
    avgServiceTimeMin: 8.0,
    hours: '8:30 AM–10:30 PM',
    services: ['Complete blood count', 'Glucose tests', 'Allergy panel'],
    description:
      'Accessible riverside laboratory focused on transparent first-come, first-served patient flow.',
  },
  {
    id: 'northstar',
    labCode: 'LAB_03',
    prefix: 'N',
    name: 'Northstar Diagnostics',
    area: 'Central District',
    address: '18 Oak Avenue',
    waitingCount: 6,
    nowServingNumber: 'N-024',
    nextTicketNumber: 'N-031',
    activeDoctors: 1,
    avgServiceTimeMin: 6.5,
    hours: '8:30 AM–10:30 PM',
    services: ['Routine blood tests', 'Glucose tests', 'Lipid profile'],
    description:
      'A neighborhood medical laboratory for routine diagnostic testing. Join the virtual queue, keep an eye on your place, and visit when your turn is approaching.',
  },
  {
    id: 'evergreen',
    labCode: 'LAB_04',
    prefix: 'E',
    name: 'Evergreen Pathology',
    area: 'West End',
    address: '7 Cedar Lane',
    waitingCount: 8,
    nowServingNumber: 'E-041',
    nextTicketNumber: 'E-050',
    activeDoctors: 1,
    avgServiceTimeMin: 6.2,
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

  getLabById(id: string): Laboratory | undefined {
    return this._labs().find((l) => l.id === id);
  }

  // Payload expected by the trained model in AI/ai.py.
  // queue_length includes the arriving patient; the model also uses the lab and arrival hour.
  private buildPredictionPayload(lab: Laboratory, visitType: VisitType) {
    return {
      lab_id: lab.labCode,
      queue_length: lab.waitingCount + 1,
      arrival_hour: new Date().getHours(),
      // Extra context kept in the API contract (the current model does not use these fields).
      patients_ahead: lab.waitingCount,
      active_doctors: lab.activeDoctors,
      avg_service_time_min: lab.avgServiceTimeMin,
      visit_type: visitType,
    };
  }

  // Live preview call to FastAPI ML model when viewing a lab
  fetchLabEstimate(lab: Laboratory, visitType: VisitType = 'New Consultation') {
    return this.http
      .post<PredictionResponse>(
        `${this.apiUrl}/predict`,
        this.buildPredictionPayload(lab, visitType)
      )
      .pipe(
        tap((res) => {
          this._mlConnected.set(true);
          this._apiError.set(null);
          this._estimates.update((map) => ({ ...map, [lab.id]: res.predicted_wait_minutes }));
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
      this.http
        .post<PredictionResponse>(
          `${this.apiUrl}/predict`,
          this.buildPredictionPayload(lab, 'New Consultation')
        )
        .subscribe({
          next: (res) => {
            this._estimates.update((map) => ({ ...map, [lab.id]: res.predicted_wait_minutes }));
            this._mlConnected.set(true);
          },
          error: () => {
            // Keep the local estimate on the card; the details page reports the offline state.
          },
        });
    }
  }

  // Join virtual queue and store live ML prediction
  joinLaboratoryQueue(lab: Laboratory, patientName: string, visitType: VisitType) {
    this._loading.set(true);
    this._apiError.set(null);

    return this.http
      .post<PredictionResponse>(
        `${this.apiUrl}/predict`,
        this.buildPredictionPayload(lab, visitType)
      )
      .pipe(
        tap((res) => {
          const now = new Date();
          const ticket: ActiveQueueTicket = {
            ...res,
            ticketNumber: lab.nextTicketNumber,
            patientName,
            visitType,
            laboratory: lab,
            joinedAt: now,
            lastUpdated: now,
            initialWaitingCount: lab.waitingCount,
          };

          this._activeTicket.set(ticket);
          this._mlConnected.set(true);
          this._loading.set(false);

          // Update lab waiting count immutably
          this._labs.update((list) =>
            list.map((item) =>
              item.id === lab.id ? { ...item, waitingCount: item.waitingCount + 1 } : item
            )
          );

          // The cached estimate for this lab is now stale.
          this._estimates.update((map) => {
            const next = { ...map };
            delete next[lab.id];
            return next;
          });
        }),
        catchError((err: Error) => {
          this._loading.set(false);
          this._apiError.set(err.message);
          return throwError(() => err);
        })
      );
  }

  advanceQueueStep(): void {
    this._activeTicket.update((t) => {
      if (!t || t.patients_ahead <= 0) return t;
      const newAhead = t.patients_ahead - 1;
      const ratio = t.patients_ahead > 0 ? newAhead / t.patients_ahead : 0;
      return {
        ...t,
        patients_ahead: newAhead,
        predicted_wait_minutes: Math.round(t.predicted_wait_minutes * ratio * 10) / 10,
        lastUpdated: new Date(),
      };
    });
  }

  restoreFromStorage(ticket: ActiveQueueTicket): void {
    this._activeTicket.set({
      ...ticket,
      joinedAt: new Date(ticket.joinedAt),
      lastUpdated: new Date(ticket.lastUpdated),
    });
  }

  leaveQueue(): void {
    this._activeTicket.set(null);
  }

  dismissError(): void {
    this._apiError.set(null);
  }
}
