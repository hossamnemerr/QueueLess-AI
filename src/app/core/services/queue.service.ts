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
const FALLBACK_BASE_MIN = 2.5;
const PEAK_HOURS = new Set([11, 12, 13, 14, 17, 18, 19, 20]);

function shiftTicketNumber(ticket: string, delta: number): string {
  const match = /^(.*?)(\d+)$/.exec(ticket);
  if (!match) return ticket;
  const [, prefix, digits] = match;
  const next = Math.max(0, Number(digits) + delta);
  return `${prefix}${String(next).padStart(digits.length, '0')}`;
}

@Injectable({ providedIn: 'root' })
export class QueueStateService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_BASE_URL);

  private readonly _labs = signal<Laboratory[]>([]);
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
    this.loadLabs();
    this.refreshQueueProgress();
  }

  getLabById(id: string): Laboratory | undefined {
    return this._labs().find((l) => l.id === id);
  }

  fallbackWait(lab: Laboratory): number {
    return (lab.waitingCount * lab.avgServiceTimeMin) / lab.activeDoctors + FALLBACK_BASE_MIN;
  }

  estimatedWait(lab: Laboratory): number {
    return this._estimates()[lab.id] ?? this.fallbackWait(lab);
  }

  // جلب قائمة المعامل من قاعدة بيانات SQLite عبر سيرفر C#
  loadLabs(): void {
    this.http.get<Laboratory[]>(`${this.apiUrl}/labs`).subscribe({
      next: (labs) => {
        this._labs.set(labs);
        this.loadLabEstimates();
      },
      error: (err: Error) => this._apiError.set(err.message),
    });
  }

  // جلب تفاصيل معمل محدد وتوقع الانتظار اللحظي من C# + Python AI
  fetchLabEstimate(lab: Laboratory) {
    return this.http
      .get<{ laboratory: Laboratory; prediction: PredictionResponse }>(`${this.apiUrl}/labs/${lab.id}`)
      .pipe(
        tap(({ laboratory, prediction }) => {
          this._labs.update((list) =>
            list.map((item) => (item.id === laboratory.id ? laboratory : item))
          );
          this._estimates.update((m) => ({
            ...m,
            [laboratory.id]: prediction.predicted_wait_minutes,
          }));
          this._apiError.set(null);
        }),
        map(({ prediction }) => prediction),
        catchError((err: Error) => {
          this._apiError.set(err.message);
          return throwError(() => err);
        })
      );
  }

  // فحص حالة اتصال C# Backend و Python ML معاً
  checkMlStatus(): void {
    this.http
      .get<{ apiOnline: boolean; mlConnected: boolean }>(`${this.apiUrl}/health`)
      .subscribe({
        next: (res) => this._mlConnected.set(res.mlConnected),
        error: () => this._mlConnected.set(false),
      });
  }

  loadLabEstimates(): void {
    for (const lab of this._labs()) {
      if (this._estimates()[lab.id] !== undefined) continue;
      this.fetchLabEstimate(lab).subscribe({
        error: () => {
          // الاحتفاظ بالتقدير المحلي على البطاقة في حال انقطاع الاتصال
        },
      });
    }
  }

  // حجز تذكرة جديدة وحفظها في SQLite عبر C#
  joinLaboratoryQueue(lab: Laboratory, patientName: string, visitType: VisitType) {
    if (this._activeTicket()) {
      return throwError(
        () => new Error('You already have an active queue ticket. Leave it before joining another.')
      );
    }

    this._loading.set(true);
    this._apiError.set(null);

    return this.http
      .post<ActiveQueueTicket>(`${this.apiUrl}/tickets/join`, {
        labId: lab.id,
        patientName,
        visitType,
      })
      .pipe(
        tap((res) => {
          const ticket: ActiveQueueTicket = {
            ...res,
            joinedAt: new Date(res.joinedAt),
            lastUpdated: new Date(res.lastUpdated),
          };
          this._activeTicket.set(ticket);
          this._loading.set(false);
          this.persistTicket();
          this.loadLabs();
        }),
        catchError((err: Error) => {
          this._loading.set(false);
          this._apiError.set(err.message);
          return throwError(() => err);
        })
      );
  }

  isTicketYourTurn(ticket: ActiveQueueTicket): boolean {
    return ticket.patients_ahead <= 0 && ticket.predicted_wait_minutes <= 0.1;
  }

  servingNumber(ticket: ActiveQueueTicket): string {
    if (this.isTicketYourTurn(ticket)) return ticket.ticketNumber;
    return shiftTicketNumber(ticket.ticketNumber, -(ticket.patients_ahead + 1));
  }

  queueNumbers(ticket: ActiveQueueTicket): string[] {
    if (this.isTicketYourTurn(ticket)) return [];
    const total = Math.max(1, ticket.patients_ahead + 1);
    return Array.from({ length: total }, (_, index) =>
      shiftTicketNumber(ticket.ticketNumber, index - (total - 1))
    );
  }

  // تحديث حالة التذكرة من قاعدة بيانات SQLite لحظياً
  refreshQueueProgress(): void {
    const current = this._activeTicket();
    if (!current) return;

    this.http
      .get<ActiveQueueTicket>(`${this.apiUrl}/tickets/${encodeURIComponent(current.ticketNumber)}`)
      .subscribe({
        next: (res) => {
          const updated: ActiveQueueTicket = {
            ...res,
            joinedAt: new Date(res.joinedAt),
            lastUpdated: new Date(res.lastUpdated),
          };
          this._activeTicket.set(updated);
          this._labs.update((list) =>
            list.map((lab) => (lab.id === updated.laboratory.id ? updated.laboratory : lab))
          );
          this.persistTicket();
        },
        error: () => {
          // إذا أُلغيت التذكرة أو اكتملت في قاعدة البيانات، امسحها من الواجهة
          this._activeTicket.set(null);
          this.persistTicket();
          this.loadLabs();
        },
      });
  }

  // مغادرة الطابور وإلغاء التذكرة في SQLite
  leaveQueue(): void {
    const ticket = this._activeTicket();
    if (!ticket) return;

    this.http
      .delete(`${this.apiUrl}/tickets/${encodeURIComponent(ticket.ticketNumber)}`)
      .subscribe({
        next: () => {
          this._activeTicket.set(null);
          this.persistTicket();
          this.loadLabs();
        },
        error: () => {
          this._activeTicket.set(null);
          this.persistTicket();
          this.loadLabs();
        },
      });
  }

  dismissError(): void {
    this._apiError.set(null);
  }

  private persistTicket(): void {
    try {
      const ticket = this._activeTicket();
      if (ticket) {
        localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(ticket));
      } else {
        localStorage.removeItem(TICKET_STORAGE_KEY);
      }
    } catch {
      // تجاهل أخطاء التخزين في وضع التصفح الخفي
    }
  }

  private restoreFromStorage(): void {
    try {
      const saved = localStorage.getItem(TICKET_STORAGE_KEY);
      if (!saved) return;
      const ticket = JSON.parse(saved) as ActiveQueueTicket;
      this._activeTicket.set({
        ...ticket,
        joinedAt: new Date(ticket.joinedAt),
        lastUpdated: new Date(ticket.lastUpdated),
        initialPredictedWaitMinutes: Number.isFinite(ticket.initialPredictedWaitMinutes)
          ? ticket.initialPredictedWaitMinutes
          : ticket.predicted_wait_minutes,
      });
    } catch {
      localStorage.removeItem(TICKET_STORAGE_KEY);
    }
  }
}