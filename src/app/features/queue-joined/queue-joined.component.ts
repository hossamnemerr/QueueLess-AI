import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QueueStateService } from '../../core/services/queue.service';
import { ButtonComponent } from '../../shared/components/button.component';
import { WaitRangePipe } from '../../shared/pipes/wait-range.pipe';

@Component({
  selector: 'app-queue-joined',
  standalone: true,
  imports: [RouterLink, DatePipe, ButtonComponent, WaitRangePipe],
  template: `
    <section class="container page">
      @if (queueService.activeTicket(); as ticket) {
        <span class="badge-open">✓ QUEUE JOINED</span>
        <h1>You're in the queue.</h1>
        <p class="sub">
          You joined {{ ticket.laboratory.name }} at {{ ticket.joinedAt | date:'shortTime' }}. Your queue number is <strong>{{ ticket.ticketNumber }}</strong>.
        </p>

        <div class="top-metrics">
          <div class="m-card">
            <small>Current waiting queue</small>
            <strong>{{ ticket.patients_ahead + 1 }}</strong>
            <span>Includes you · excludes patient in service</span>
          </div>
          <div class="m-card">
            <small>Patients waiting ahead of you</small>
            <strong>{{ ticket.patients_ahead }}</strong>
            <span>Plus 1 patient currently being served</span>
          </div>
          <div class="m-card">
            <small>AI estimated waiting time</small>
            <strong>{{ ticket.predicted_wait_minutes | waitRange:true }}</strong>
            <span>Expected turn around {{ ticket.estimated_turn_time }}</span>
          </div>
        </div>

        <div class="main-grid">
          <div class="ticket-box">
            <div class="navy-top">
              <div>
                <small>YOUR QUEUE NUMBER</small>
                <div class="big-code">{{ ticket.ticketNumber }}</div>
                <div>{{ ticket.laboratory.name }}</div>
              </div>
              <span class="badge-open">In queue</span>
            </div>

            <div class="ticket-body">
              <div class="row"><span>Patient</span><strong>{{ ticket.patientName }} ({{ ticket.visitType }})</strong></div>
              <div class="row"><span>Joined</span><strong>{{ ticket.joinedAt | date:'mediumDate' }} · {{ ticket.joinedAt | date:'shortTime' }}</strong></div>
              <div class="row"><span>Laboratory</span><strong>{{ ticket.laboratory.area }} · {{ ticket.laboratory.address }}</strong></div>
              <div class="row"><span>Now serving</span><strong>{{ queueService.servingNumber(ticket) }} · Not included in waiting count</strong></div>

              <div class="explain-note">
                <strong>AI Estimate Explanation:</strong>
                <p>{{ ticket.explanation }}</p>
              </div>
            </div>
          </div>

          <div class="next-box">
            <h3>What happens next?</h3>
            <ol class="steps">
              <li><strong>01 Follow your progress:</strong> Open queue tracking to see your live place and updated wait.</li>
              <li><strong>02 Plan your journey:</strong> Allow travel time to reach {{ ticket.laboratory.name }}.</li>
              <li><strong>03 Show your number:</strong> Have <strong>{{ ticket.ticketNumber }}</strong> ready when called.</li>
            </ol>
            <a appButton variant="navy" routerLink="/tracker" class="full">Track my queue</a>
            <button appButton variant="outline" type="button" class="full" (click)="copyTicket(ticket.ticketNumber)">
              {{ copied() ? '✓ Queue number copied!' : 'Save queue number' }}
            </button>
          </div>
        </div>
      } @else {
        <div class="empty">
          <h2>No active queue ticket found</h2>
          <a appButton variant="navy" routerLink="/laboratories">Find a Laboratory</a>
        </div>
      }
    </section>
  `,
  styles: `
    .page { padding-top: 2.25rem; }
    h1 { margin: 0.6rem 0 0.35rem; font-size: 2.2rem; }
    .sub { color: var(--text-muted); margin: 0 0 1.75rem; }
    .top-metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1.5rem; }
    .m-card {
      background: #ffffff;
      border: 1px solid var(--border-light);
      border-radius: 0.85rem;
      padding: 1.25rem;
    }
    .m-card small { display: block; color: var(--text-muted); font-size: 0.8rem; }
    .m-card strong { display: block; font-size: 1.85rem; margin: 0.3rem 0; color: var(--text-main); }
    .m-card span { font-size: 0.78rem; color: var(--text-muted); }

    .main-grid { display: grid; grid-template-columns: 1.35fr 0.85fr; gap: 1.5rem; }
    .ticket-box, .next-box {
      background: #ffffff;
      border: 1px solid var(--border-light);
      border-radius: 0.95rem;
      overflow: hidden;
    }
    .navy-top {
      background: var(--navy);
      color: #ffffff;
      padding: 1.75rem;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .navy-top small { opacity: 0.75; font-size: 0.75rem; letter-spacing: 0.06em; }
    .big-code { font-size: 2.75rem; font-weight: 800; margin: 0.25rem 0; }
    .ticket-body { padding: 1.5rem; display: flex; flex-direction: column; gap: 0.85rem; }
    .row { display: flex; justify-content: space-between; font-size: 0.9rem; border-bottom: 1px solid #f1f5f9; padding-bottom: 0.6rem; }
    .row span { color: var(--text-muted); }
    .explain-note {
      background: var(--mint-bg);
      border: 1px solid var(--mint-border);
      padding: 0.95rem;
      border-radius: 0.65rem;
      color: var(--positive);
      font-size: 0.86rem;
    }
    .explain-note p { margin: 0.35rem 0 0; line-height: 1.5; }

    .next-box { padding: 1.5rem; display: flex; flex-direction: column; gap: 0.85rem; }
    .next-box h3 { margin: 0; }
    .steps { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.85rem; font-size: 0.88rem; color: var(--text-muted); }
    .steps strong { color: var(--text-main); }
    .full { width: 100%; }
    .empty { text-align: center; padding: 3rem; background: #ffffff; border-radius: 1rem; }
    @media (max-width: 850px) { .top-metrics, .main-grid { grid-template-columns: 1fr; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QueueJoinedComponent {
  readonly queueService = inject(QueueStateService);
  readonly copied = signal(false);

  copyTicket(code: string): void {
    navigator.clipboard?.writeText(code);
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }
}
