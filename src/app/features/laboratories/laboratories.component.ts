import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QueueStateService } from '../../core/services/queue.service';
import { ButtonComponent } from '../../shared/components/button.component';
import { LabCardComponent } from '../../shared/components/lab-card.component';

@Component({
  selector: 'app-laboratories',
  standalone: true,
  imports: [FormsModule, LabCardComponent, ButtonComponent],
  template: `
    <section class="container page">
      <span class="eyebrow">FIND YOUR PLACE IN LINE</span>
      <h1>Find your laboratory</h1>
      <p class="subtitle">Four laboratories. Four independent queues. Compare AI estimated waits before you join.</p>

      <div class="info-pill">
        <span class="badge-open">Good to know</span>
        <span>Browsing never adds you to a queue. Choose a laboratory, then click Join Queue when you're ready.</span>
      </div>

      <!-- Search & Filter Bar using Template-Driven [(ngModel)] -->
      <div class="search-bar">
        <input
          type="text"
          [(ngModel)]="searchTerm"
          (ngModelChange)="searchQuery.set($event)"
          placeholder="Search by lab name or area"
          aria-label="Search by lab name or area"
        />
        <select [(ngModel)]="areaValue" (ngModelChange)="selectedArea.set($event)" aria-label="Filter by area">
          <option value="ALL">All areas</option>
          <option value="Eastside">Eastside</option>
          <option value="Riverside">Riverside</option>
          <option value="Central District">Central District</option>
          <option value="West End">West End</option>
        </select>
        <button appButton variant="navy" type="button" (click)="resetFilters()">Reset</button>
      </div>

      <div class="list-header">
        <h2>All laboratories ({{ filteredLabs().length }})</h2>
        <select [(ngModel)]="sortValue" (ngModelChange)="sortBy.set($event)" aria-label="Sort laboratories">
          <option value="wait">Shortest wait</option>
          <option value="queue">Fewest waiting</option>
          <option value="name">Name (A–Z)</option>
        </select>
      </div>

      @if (filteredLabs().length > 0) {
        <div class="labs-grid">
          @for (lab of filteredLabs(); track lab.id) {
            <app-lab-card [lab]="lab" />
          }
        </div>
      } @else {
        <div class="empty-box">
          <p>No laboratories matched your search criteria.</p>
          <button appButton variant="outline" type="button" (click)="resetFilters()">Show all 4 laboratories</button>
        </div>
      }
    </section>
  `,
  styles: `
    .page { padding-top: 2.5rem; }
    h1 { margin: 0 0 0.4rem; font-size: 2.2rem; }
    .subtitle { margin: 0 0 1.25rem; color: var(--text-muted); }
    .info-pill {
      background: var(--mint-bg);
      border: 1px solid var(--mint-border);
      padding: 0.85rem 1.1rem;
      border-radius: 0.75rem;
      display: flex;
      align-items: center;
      gap: 0.85rem;
      font-size: 0.88rem;
      color: var(--positive);
      margin-bottom: 1.5rem;
    }
    .search-bar {
      display: grid;
      grid-template-columns: 1fr 220px auto;
      gap: 0.75rem;
      margin-bottom: 2rem;
    }
    input, select {
      padding: 0.7rem 0.95rem;
      border: 1.5px solid var(--border-light);
      border-radius: 0.55rem;
      background: #ffffff;
      font-size: 0.92rem;
      outline: none;
    }
    input:focus, select:focus { border-color: var(--positive); }
    .list-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; }
    .list-header h2 { margin: 0; font-size: 1.3rem; }
    .labs-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.25rem; }
    .empty-box {
      background: #ffffff;
      padding: 2.5rem;
      border-radius: 0.9rem;
      text-align: center;
      border: 1px solid var(--border-light);
    }
    @media (max-width: 768px) {
      .search-bar, .labs-grid { grid-template-columns: 1fr; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaboratoriesComponent {
  private readonly queueService = inject(QueueStateService);

  searchTerm = '';
  areaValue = 'ALL';
  sortValue = 'wait';

  readonly searchQuery = signal('');
  readonly selectedArea = signal('ALL');
  readonly sortBy = signal('wait');

  constructor() {
    this.queueService.loadLabEstimates();
  }

  readonly filteredLabs = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const area = this.selectedArea();
    const sort = this.sortBy();
    const estimates = this.queueService.estimates();

    return this.queueService
      .labs()
      .filter((lab) => {
        const matchesQuery =
          !q || lab.name.toLowerCase().includes(q) || lab.area.toLowerCase().includes(q);
        const matchesArea = area === 'ALL' || lab.area === area;
        return matchesQuery && matchesArea;
      })
      .sort((a, b) => {
        if (sort === 'name') return a.name.localeCompare(b.name);
        if (sort === 'queue') return a.waitingCount - b.waitingCount;
        const waitA =
          estimates[a.id] ?? (a.waitingCount * a.avgServiceTimeMin) / a.activeDoctors;
        const waitB =
          estimates[b.id] ?? (b.waitingCount * b.avgServiceTimeMin) / b.activeDoctors;
        return waitA - waitB;
      });
  });

  resetFilters(): void {
    this.searchTerm = '';
    this.areaValue = 'ALL';
    this.searchQuery.set('');
    this.selectedArea.set('ALL');
    this.sortValue = 'wait';
    this.sortBy.set('wait');
  }
}
