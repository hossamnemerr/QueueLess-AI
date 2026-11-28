import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Laboratory } from '../../core/models/queue.model';
import { QueueStateService } from '../../core/services/queue.service';
import { WaitRangePipe } from '../pipes/wait-range.pipe';
import { ButtonComponent } from './button.component';

@Component({
  selector: 'app-lab-card',
  standalone: true,
  imports: [RouterLink, WaitRangePipe, ButtonComponent],
  template: `
    <article class="lab-card">
      <div class="card-top">
        <div class="lab-identity">
          <div class="lab-icon" aria-hidden="true">🧪</div>
          <div>
            <h3>{{ lab().name }}</h3>
            <p class="location">{{ lab().area }} · {{ lab().address }}</p>
          </div>
        </div>
        <span class="badge-open">Open now</span>
      </div>

      <div class="card-metrics">
        <div>
          <strong class="big-stat">{{ lab().waitingCount }} waiting</strong>
          <span class="sub-stat">Excludes patient being served</span>
        </div>
        <div>
          <strong class="big-stat">{{ estimate() | waitRange }}</strong>
          <span class="sub-stat">AI estimated waiting time</span>
        </div>
      </div>

      <div class="card-meta">
        <span>{{ lab().hours }}</span>
        <span>{{ lab().activeDoctors }} employee · FCFS</span>
      </div>

      <a appButton variant="outline" [routerLink]="['/laboratories', lab().id]" class="full-btn">
        View laboratory
      </a>
    </article>
  `,
  styles: `
    .lab-card {
      background: var(--card-bg);
      border: 1px solid var(--border-light);
      border-radius: 0.9rem;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
      box-shadow: 0 2px 8px rgba(23, 56, 87, 0.04);
    }
    .card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
    .lab-identity { display: flex; gap: 0.85rem; align-items: center; }
    .lab-icon {
      width: 42px;
      height: 42px;
      border-radius: 0.65rem;
      background: var(--mint-bg);
      display: grid;
      place-items: center;
      font-size: 1.15rem;
    }
    h3 { margin: 0; font-size: 1.08rem; color: var(--text-main); }
    .location { margin: 0.2rem 0 0; font-size: 0.83rem; color: var(--text-muted); }
    .card-metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding-top: 0.25rem; }
    .big-stat { display: block; font-size: 1.25rem; color: var(--text-main); }
    .sub-stat { font-size: 0.78rem; color: var(--text-muted); }
    .card-meta {
      display: flex;
      justify-content: space-between;
      font-size: 0.8rem;
      color: var(--text-muted);
      border-top: 1px solid #eef2f6;
      padding-top: 0.85rem;
    }
    .full-btn { width: 100%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabCardComponent {
  private readonly queueService = inject(QueueStateService);

  readonly lab = input.required<Laboratory>();

  // Use the trained model's estimate when it is available, otherwise a local fallback.
  readonly estimate = computed(
    () => this.queueService.estimates()[this.lab().id] ?? this.estimatedMinutes()
  );

  estimatedMinutes(): number {
    return (this.lab().waitingCount * this.lab().avgServiceTimeMin) / this.lab().activeDoctors + 2.5;
  }
}
