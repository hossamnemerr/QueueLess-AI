import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { QueueStateService } from '../../core/services/queue.service';
import { ButtonComponent } from '../../shared/components/button.component';
import { QueueSlotHighlightDirective } from '../../shared/directives/queue-slot-highlight.directive';
import { WaitRangePipe } from '../../shared/pipes/wait-range.pipe';

@Component({
  selector: 'app-track-queue',
  standalone: true,
  imports: [RouterLink, DatePipe, ButtonComponent, WaitRangePipe, QueueSlotHighlightDirective],
  template: `
    <section class="container page">
      @if (queueService.activeTicket(); as ticket) {
        <div class="top-row">
          <div>
            <h1>Your queue, at a glance.</h1>
            <p class="sub">{{ ticket.laboratory.name }} · Joined {{ ticket.joinedAt | date:'mediumDate' }}, at {{ ticket.joinedAt | date:'shortTime' }}</p>
          </div>
          <span class="updated">Last Updated · {{ ticket.lastUpdated | date:'mediumTime' }}</span>
        </div>

        <!-- Dark Navy Hero Banner -->
        <div class="navy-banner">
          <div class="banner-head">
            <h2>{{ isYourTurn() ? "It's your turn — please head to the counter." : isNext() ? "You're next — please stay close to the counter." : 'Your turn is getting closer.' }}</h2>
            <span class="badge-open">{{ isYourTurn() ? 'Your turn' : isNext() ? "You're next" : 'Waiting · ' + ticket.patients_ahead + ' waiting ahead' }}</span>
          </div>

          <div class="four-cards">
            <div class="sub-box">
              <small>Your queue number</small>
              <strong>{{ ticket.ticketNumber }}</strong>
              <span>{{ isYourTurn() ? 'Now being served' : 'Position ' + (ticket.patients_ahead + 1) + ' in the waiting queue' }}</span>
            </div>
            <div class="sub-box">
              <small>Current waiting queue</small>
              <strong>{{ isYourTurn() ? 0 : ticket.patients_ahead + 1 }}</strong>
              <span>{{ isYourTurn() ? 'You are in service' : 'Includes you · excludes in service' }}</span>
            </div>
            <div class="sub-box">
              <small>AI estimated waiting time</small>
              <strong>{{ ticket.predicted_wait_minutes | waitRange }}</strong>
              <span>Expected turn: {{ isYourTurn() ? 'Now' : ticket.estimated_turn_time }}</span>
            </div>
            <div class="sub-box">
              <small>Currently being served</small>
              <strong>{{ servingNumber() }}</strong>
              <span>{{ ticket.laboratory.activeDoctors }} employee{{ ticket.laboratory.activeDoctors === 1 ? '' : 's' }} · 1 patient in service</span>
            </div>
          </div>
        </div>

        <!-- Progress Bar Card -->
        <div class="card">
          <div class="card-head">
            <h3>Your queue progress</h3>
            <span class="badge-open">{{ advancedPlaces() }} place(s) advanced since joining</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill" [style.width.%]="progressPercent()"></div>
          </div>

          <div class="four-steps">
            <div><strong>1. Joined</strong><span>{{ ticket.joinedAt | date:'shortTime' }} · {{ ticket.ticketNumber }} assigned</span></div>
            <div [class.active-step]="!isYourTurn()"><strong>2. Waiting</strong><span>{{ isYourTurn() ? 'Done waiting' : isNext() ? 'You are next · 0 waiting ahead' : 'You are here · ' + ticket.patients_ahead + ' waiting ahead' }}</span></div>
            <div [class.active-step]="isYourTurn()"><strong>3. Your turn</strong><span>{{ isYourTurn() ? 'You are here · show your number' : 'Show your number when called' }}</span></div>
            <div><strong>4. Completed</strong><span>After your laboratory visit</span></div>
          </div>
        </div>

        <!-- Visual Line Card -->
        <div class="card">
          <div class="card-head">
            <h3>The line at {{ ticket.laboratory.name }}</h3>
            <span class="fcfs">First come, first served →</span>
          </div>
          <div class="line-slots">
            <div class="slot" appSlotHighlight="serving">
              <strong>{{ servingNumber() }}</strong>
              <small>{{ isYourTurn() ? 'You · Being served' : 'Being served' }}</small>
            </div>
            @for (slot of queueSlots(); track $index) {
              <div class="slot" [appSlotHighlight]="slot.isYou ? 'you' : 'waiting'">
                <strong>{{ slot.label }}</strong>
                <small>{{ slot.isYou ? (isNext() ? 'You · Next' : 'You · Waiting') : 'Waiting ahead' }}</small>
              </div>
            }
          </div>
        </div>

        <!-- Bottom Explanation & Laboratory Card -->
        <div class="bottom-grid">
          <div class="card">
            <h3>A little preparation goes a long way.</h3>
            <p class="muted">Keep your queue number handy and allow time to travel to the laboratory.</p>
            <div class="ai-box" aria-live="polite">
              <strong>About the AI estimate</strong>
              <p>{{ ticket.explanation }}</p>
            </div>
          </div>

          <div class="card lab-side">
            <h3>Your laboratory</h3>
            <strong>{{ ticket.laboratory.name }}</strong>
            <p class="muted">{{ ticket.laboratory.address }} · {{ ticket.laboratory.area }}<br />Daily, {{ ticket.laboratory.hours }}</p>
            <a appButton variant="outline" [routerLink]="['/laboratories', ticket.laboratory.id]" class="full">View laboratory</a>
            <button appButton variant="outline" type="button" class="full danger" (click)="onLeave()">Leave queue</button>
          </div>
        </div>
      } @else {
        <div class="empty">
          <h2>You are not in any queue yet</h2>
          <p>Browse our four laboratories and join a virtual queue to track your live progress.</p>
          <a appButton variant="navy" routerLink="/laboratories">Find a Laboratory</a>
        </div>
      }
    </section>
  `,
  styles: `
    .page { padding-top: 2.25rem; }
    .top-row { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 1.5rem; }
    h1 { margin: 0 0 0.25rem; font-size: 2.1rem; }
    .sub { margin: 0; color: var(--text-muted); }
    .updated { font-size: 0.8rem; color: var(--text-muted); }

    .navy-banner {
      background: var(--navy);
      color: #ffffff;
      border-radius: 1rem;
      padding: 1.75rem;
      margin-bottom: 1.25rem;
    }
    .banner-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; }
    .banner-head h2 { margin: 0; font-size: 1.35rem; }
    .four-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; }
    .sub-box {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 0.75rem;
      padding: 1.1rem;
    }
    .sub-box small { display: block; opacity: 0.8; font-size: 0.78rem; }
    .sub-box strong { display: block; font-size: 1.75rem; margin: 0.35rem 0; }
    .sub-box span { font-size: 0.75rem; opacity: 0.8; }

    .card {
      background: #ffffff;
      border: 1px solid var(--border-light);
      border-radius: 0.9rem;
      padding: 1.5rem;
      margin-bottom: 1.25rem;
    }
    .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
    .card-head h3 { margin: 0; }
    .fcfs { font-size: 0.8rem; color: var(--text-muted); }

    .progress-track { height: 8px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-bottom: 1.25rem; }
    .progress-fill { height: 100%; background: var(--positive); transition: width 0.5s ease; }
    .four-steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; font-size: 0.82rem; color: var(--text-muted); }
    .four-steps strong { display: block; color: var(--text-main); margin-bottom: 0.2rem; }
    .active-step strong { color: var(--positive); }

    .line-slots { display: flex; gap: 0.75rem; flex-wrap: wrap; }
    .slot { padding: 0.8rem 1.1rem; border-radius: 0.65rem; min-width: 110px; }
    .slot strong { display: block; font-size: 1rem; }
    .slot small { font-size: 0.75rem; color: var(--text-muted); }

    .bottom-grid { display: grid; grid-template-columns: 1.35fr 0.85fr; gap: 1.25rem; }
    .muted { color: var(--text-muted); font-size: 0.88rem; line-height: 1.55; }
    .ai-box {
      background: var(--mint-bg);
      border: 1px solid var(--mint-border);
      padding: 1rem;
      border-radius: 0.65rem;
      color: var(--positive);
      font-size: 0.86rem;
    }
    .ai-box p { margin: 0.35rem 0 0; line-height: 1.5; }
    .lab-side { display: flex; flex-direction: column; gap: 0.65rem; }
    .full { width: 100%; }
    .danger { color: #b91c1c; }
    .empty { text-align: center; padding: 3rem; background: #ffffff; border-radius: 1rem; }
    @media (max-width: 850px) { .four-cards, .four-steps, .bottom-grid { grid-template-columns: 1fr; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackQueueComponent {
  readonly queueService = inject(QueueStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly isYourTurn = computed(() => {
    const t = this.queueService.activeTicket();
    return t ? this.queueService.isTicketYourTurn(t) : false;
  });

  readonly isNext = computed(() => {
    const t = this.queueService.activeTicket();
    return !!t && !this.isYourTurn() && t.patients_ahead <= 0;
  });

  readonly servingNumber = computed(() => {
    const t = this.queueService.activeTicket();
    return t ? this.queueService.servingNumber(t) : '';
  });

  readonly advancedPlaces = computed(() => {
    const t = this.queueService.activeTicket();
    if (!t) return 0;
    return Math.max(0, t.initialWaitingCount - t.patients_ahead);
  });

  readonly progressPercent = computed(() => {
    const t = this.queueService.activeTicket();
    if (!t) return 0;
    const total = Math.max(0, t.initialPredictedWaitMinutes ?? t.predicted_wait_minutes);
    if (total <= 0) return 100;
    const remaining = Math.max(0, t.predicted_wait_minutes);
    return Math.min(100, Math.max(0, Math.round(((total - remaining) / total) * 100)));
  });

  readonly queueSlots = computed(() => {
    const t = this.queueService.activeTicket();
    if (!t) return [];
    const numbers = this.queueService.queueNumbers(t);
    return numbers.map((label, index) => ({
      label,
      isYou: index === numbers.length - 1,
    }));
  });

  constructor() {
    this.queueService.refreshQueueProgress();
    const sub = interval(15000).subscribe(() => this.queueService.refreshQueueProgress());
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  onLeave(): void {
    this.queueService.leaveQueue();
    this.router.navigate(['/laboratories']);
  }
}
