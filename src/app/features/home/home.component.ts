import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QueueStateService } from '../../core/services/queue.service';
import { ButtonComponent } from '../../shared/components/button.component';
import { LabCardComponent } from '../../shared/components/lab-card.component';
import { WaitRangePipe } from '../../shared/pipes/wait-range.pipe';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, ButtonComponent, LabCardComponent, WaitRangePipe],
  template: `
    <!-- Hero Section -->
    <section class="hero">
      <div class="container hero-grid">
        <div>
          <span class="eyebrow">VIRTUAL LABORATORY QUEUE</span>
          <h1>Less time waiting.<br />More time for you.</h1>
          <p class="hero-desc">
            Discover a laboratory and join its virtual queue. Follow your place and AI estimated wait—this is virtual queue booking, not appointment scheduling.
          </p>
          <div class="hero-btns">
            <a appButton variant="navy" routerLink="/laboratories">Find a Laboratory</a>
            <a appButton variant="outline" routerLink="/tracker">Track My Queue</a>
          </div>
          <p class="hero-note">
            Always free. You join only when you click Join Queue. Already joined? Use Track My Queue to follow your place.
          </p>
        </div>

        <!-- Sample Queue Preview Card -->
        @if (preview(); as p) {
        <div class="preview-frame">
          <div class="preview-top">
            <span>Sample Queue Preview</span>
            <span class="badge-open">Live Preview</span>
          </div>
          <div class="preview-inner">
            <div class="p-header">
              <strong>{{ p.lab.name }}</strong>
              <span class="badge-open">Waiting</span>
            </div>
            <div class="p-stats">
              <div>
                <small>Your queue number</small>
                <div class="ticket-num">{{ p.lab.nextTicketNumber }}</div>
              </div>
              <div>
                <small>AI estimated wait</small>
                <div class="wait-num">{{ p.wait | waitRange }}</div>
              </div>
            </div>
            <div class="p-bar">
              <strong>{{ p.lab.waitingCount + 1 }} patients waiting</strong>
              <span>Includes you · excludes in service</span>
            </div>
          </div>
          <p class="preview-caption">A place in line, not an appointment time.</p>
        </div>
        }
      </div>
    </section>

    <!-- 3 Key Pillars Strip -->
    <section class="pillars">
      <div class="container pillars-grid">
        <div>
          <strong>4 laboratories</strong>
          <span>Each with its own independent queue</span>
        </div>
        <div>
          <strong>First come, first served (FCFS)</strong>
          <span>One service employee per laboratory</span>
        </div>
        <div>
          <strong>8:30 AM–10:30 PM</strong>
          <span>Daily working hours for all laboratories</span>
        </div>
      </div>
    </section>

    <!-- How It Works -->
    <section id="how-it-works" class="section container">
      <h2>A simpler way to wait.</h2>
      <p class="sec-sub">Three small steps. More control over your day.</p>
      <div class="steps-grid">
        <div class="step-card">
          <span class="step-num">01</span>
          <h3>Find your laboratory</h3>
          <p>Compare four laboratories, their waiting counts, and AI estimated waits. Browsing never adds you to a queue.</p>
        </div>
        <div class="step-card">
          <span class="step-num">02</span>
          <h3>Choose to join</h3>
          <p>Click Join Queue on your chosen laboratory. Your queue number is assigned only after this action.</p>
        </div>
        <div class="step-card">
          <span class="step-num">03</span>
          <h3>Follow your progress</h3>
          <p>Track your place and ML-estimated wait, then head to the laboratory when your turn is coming close.</p>
        </div>
      </div>
    </section>

    <!-- Four Local Laboratories -->
    <section class="section container">
      <div class="sec-header">
        <div>
          <h2>One platform. Four local laboratories.</h2>
          <p class="sec-sub">A separate queue at every location. Choose what works for you.</p>
        </div>
        <a appButton variant="outline" routerLink="/laboratories">Explore laboratories</a>
      </div>

      <div class="labs-grid">
        @for (lab of queueService.labs(); track lab.id) {
          <app-lab-card [lab]="lab" />
        }
      </div>
    </section>

    <!-- Bottom Navy Banner -->
    <section class="container">
      <div class="cta-banner">
        <div>
          <h2>Take the queue with you.</h2>
          <p>Find a laboratory and make your next visit a little easier.</p>
        </div>
        <a appButton variant="white" routerLink="/laboratories">Find a Laboratory</a>
      </div>
    </section>
  `,
  styles: `
    .hero { background: #ffffff; padding: 3.5rem 0; border-bottom: 1px solid var(--border-light); }
    .hero-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 3rem; align-items: center; }
    h1 { font-size: 2.75rem; line-height: 1.15; margin: 0 0 1rem; color: var(--text-main); }
    .hero-desc { font-size: 1.05rem; color: var(--text-muted); line-height: 1.6; margin-bottom: 1.75rem; }
    .hero-btns { display: flex; gap: 0.85rem; flex-wrap: wrap; margin-bottom: 1rem; }
    .hero-note { font-size: 0.82rem; color: var(--text-muted); }

    .preview-frame {
      background: var(--mint-bg);
      border: 1px solid var(--mint-border);
      border-radius: 1.1rem;
      padding: 1.25rem;
    }
    .preview-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--positive);
      margin-bottom: 0.85rem;
    }
    .preview-inner { background: #ffffff; border-radius: 0.85rem; padding: 1.25rem; }
    .p-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
    .p-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem; }
    .p-stats small { color: var(--text-muted); font-size: 0.78rem; }
    .ticket-num { font-size: 2rem; font-weight: 800; color: var(--navy); }
    .wait-num { font-size: 1.35rem; font-weight: 700; color: var(--text-main); margin-top: 0.35rem; }
    .p-bar {
      background: #f5f8fa;
      padding: 0.75rem 1rem;
      border-radius: 0.6rem;
      display: flex;
      justify-content: space-between;
      font-size: 0.82rem;
    }
    .p-bar span { color: var(--text-muted); }
    .preview-caption { margin: 0.75rem 0 0; font-size: 0.78rem; color: var(--positive); }

    .pillars { background: #ffffff; border-bottom: 1px solid var(--border-light); padding: 1.5rem 0; }
    .pillars-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; }
    .pillars-grid strong { display: block; color: var(--text-main); margin-bottom: 0.2rem; }
    .pillars-grid span { font-size: 0.84rem; color: var(--text-muted); }

    .section { padding-top: 3.5rem; }
    .sec-header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 1.5rem; }
    h2 { margin: 0 0 0.35rem; font-size: 1.7rem; }
    .sec-sub { margin: 0 0 1.5rem; color: var(--text-muted); }
    .steps-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.25rem; }
    .step-card {
      background: #ffffff;
      border: 1px solid var(--border-light);
      border-radius: 0.9rem;
      padding: 1.5rem;
    }
    .step-num { font-size: 1.25rem; font-weight: 800; color: var(--positive); display: block; margin-bottom: 0.6rem; }
    .step-card h3 { margin: 0 0 0.5rem; font-size: 1.05rem; }
    .step-card p { margin: 0; font-size: 0.88rem; color: var(--text-muted); line-height: 1.55; }

    .labs-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.25rem; }
    .cta-banner {
      margin-top: 3.5rem;
      background: var(--navy);
      color: #ffffff;
      border-radius: 1rem;
      padding: 2.25rem 2.5rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1.5rem;
    }
    .cta-banner h2 { color: #ffffff; margin: 0 0 0.35rem; }
    .cta-banner p { margin: 0; color: #cbd5e1; }
    @media (max-width: 850px) {
      .hero-grid, .pillars-grid, .steps-grid, .labs-grid { grid-template-columns: 1fr; }
      .cta-banner { flex-direction: column; align-items: flex-start; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  readonly queueService = inject(QueueStateService);

  // Sample card on the hero: Northstar with the same estimate the lab cards show.
  readonly preview = computed(() => {
    const lab = this.queueService.getLabById('northstar');
    return lab ? { lab, wait: this.queueService.estimatedWait(lab) } : null;
  });

  constructor() {
    this.queueService.loadLabEstimates();
  }
}
