import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { QueueStateService } from '../../core/services/queue.service';
import { ButtonComponent } from './button.component';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, ButtonComponent],
  template: `
    <header class="site-header">
      <div class="container nav-inner">
        <a routerLink="/" class="brand">
          QueueLess <span class="ai-pill">AI</span>
        </a>

        <nav class="nav-links" aria-label="Main Navigation">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Home</a>
          <a routerLink="/laboratories" routerLinkActive="active">Find laboratories</a>
          <a routerLink="/" fragment="how-it-works">How it works</a>
        </nav>

        <a appButton variant="navy" routerLink="/tracker">
          Track my queue
          @if (queueService.hasTicket()) {
            <span class="active-dot" title="Active ticket"></span>
          }
        </a>
      </div>

      <div class="status-strip">
        <div class="container strip-inner">
          @if (queueService.mlConnected()) {
            <span><strong>LIVE ML CONNECTED</strong> · ElasticNet waiting time model active on port 8000.</span>
          } @else {
            <span><strong>ML READY MODE</strong> · Connect FastAPI on port 8000 for real-time clinic queue predictions.</span>
          }
        </div>
      </div>
    </header>
  `,
  styles: `
    .site-header { background: #ffffff; border-bottom: 1px solid var(--border-light); }
    .nav-inner {
      height: 70px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .brand {
      font-size: 1.25rem;
      font-weight: 800;
      color: var(--navy);
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .ai-pill {
      font-size: 0.72rem;
      background: var(--mint-bg);
      color: var(--positive);
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      font-weight: 700;
    }
    .nav-links { display: flex; gap: 1.75rem; }
    .nav-links a {
      text-decoration: none;
      color: var(--text-muted);
      font-weight: 600;
      font-size: 0.92rem;
    }
    .nav-links a.active, .nav-links a:hover { color: var(--navy); }
    .active-dot { width: 8px; height: 8px; border-radius: 50%; background: #2dd4bf; }
    .status-strip {
      background: var(--mint-bg);
      border-top: 1px solid var(--mint-border);
      padding: 0.5rem 0;
      font-size: 0.8rem;
      color: var(--positive);
    }
    @media (max-width: 700px) { .nav-links { display: none; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent {
  readonly queueService = inject(QueueStateService);
}

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer class="site-footer">
      <div class="container footer-grid">
        <div>
          <div class="f-brand">QueueLess AI</div>
          <p>Your health deserves your time.<br />Join a virtual laboratory queue, not a waiting room.</p>
        </div>
        <div>
          <div class="f-title">Explore</div>
          <p>
            <a routerLink="/laboratories">Find laboratories</a> ·
            <a routerLink="/" fragment="how-it-works">How it works</a><br />
            4 laboratories · 4 independent queues
          </p>
        </div>
        <div>
          <div class="f-title">Every day, 8:30 AM–10:30 PM</div>
          <p>One employee per laboratory · First come, first served</p>
        </div>
      </div>
      <div class="container footer-bottom">
        <span>© 2026 QueueLess AI · Patient website concept</span>
        <span>Demonstration only. Not for medical emergencies.</span>
      </div>
    </footer>
  `,
  styles: `
    .site-footer {
      background: #ffffff;
      border-top: 1px solid var(--border-light);
      margin-top: 4rem;
      padding: 2.5rem 0 1.5rem;
      color: var(--text-muted);
      font-size: 0.85rem;
    }
    .footer-grid { display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 2rem; }
    .f-brand, .f-title { font-weight: 700; color: var(--text-main); margin-bottom: 0.4rem; }
    .site-footer a { color: var(--text-muted); text-decoration: none; }
    .footer-bottom {
      margin-top: 2rem;
      padding-top: 1.25rem;
      border-top: 1px solid #eef2f6;
      display: flex;
      justify-content: space-between;
      font-size: 0.78rem;
    }
    @media (max-width: 768px) {
      .footer-grid { grid-template-columns: 1fr; }
      .footer-bottom { flex-direction: column; gap: 0.5rem; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooterComponent {}
