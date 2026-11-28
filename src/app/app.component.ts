import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';import { RouterOutlet } from '@angular/router';
import { QueueStateService } from './core/services/queue.service';
import { FooterComponent, NavbarComponent } from './shared/components/navbar-footer.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, FooterComponent],
  template: `
    <app-navbar />

    @if (queueService.apiError(); as error) {
      <div class="container">
        <div class="error-banner" role="alert">
          <span>{{ error }}</span>
          <button type="button" (click)="queueService.dismissError()">✕</button>
        </div>
      </div>
    }

    <main>
      <router-outlet />
    </main>

    <app-footer />
  `,
  styles: `
    .error-banner {
      margin-top: 1rem;
      padding: 0.85rem 1.2rem;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      border-radius: 0.65rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.88rem;
    }
    .error-banner button { background: none; border: none; color: #b91c1c; font-weight: 700; cursor: pointer; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  readonly queueService = inject(QueueStateService);

  constructor() {
    this.queueService.checkMlStatus();

    afterNextRender(() => {
      try {
        const saved = localStorage.getItem('queueless_active_ticket');
        if (saved) {
          this.queueService.restoreFromStorage(JSON.parse(saved));
        }
      } catch {
        localStorage.removeItem('queueless_active_ticket');
      }
    });
  }
}
