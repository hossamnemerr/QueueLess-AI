import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HasUnsavedForm } from '../../core/guards/unsaved.guard';
import { Laboratory, PredictionResponse, VisitType } from '../../core/models/queue.model';
import { QueueStateService } from '../../core/services/queue.service';
import { ButtonComponent } from '../../shared/components/button.component';
import { WaitRangePipe } from '../../shared/pipes/wait-range.pipe';

function cleanNameValidator(control: AbstractControl): ValidationErrors | null {
  const val = (control.value || '').trim();
  return val.length < 3 ? { shortName: true } : null;
}

@Component({
  selector: 'app-lab-details',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule, ButtonComponent, WaitRangePipe],
  template: `
    @if (lab(); as currentLab) {
      <section class="container page">
        <nav class="breadcrumb">
          <a routerLink="/">Home</a> / <a routerLink="/laboratories">Find laboratories</a> / <span>{{ currentLab.name }}</span>
        </nav>

        <div class="lab-header">
          <div>
            <h1>{{ currentLab.name }}</h1>
            <p>{{ currentLab.area }} · {{ currentLab.address }}</p>
          </div>
          <span class="badge-open">Open now</span>
        </div>

        <div class="details-grid">
          <!-- Left Info Column -->
          <div class="left-col">
            <div class="panel">
              <h2>Care that fits around your day.</h2>
              <p class="muted">{{ currentLab.description }}</p>
              <div class="info-row">
                <div>
                  <small>Daily working hours</small>
                  <strong>{{ currentLab.hours }}</strong>
                </div>
                <div>
                  <small>Queue service</small>
                  <strong>{{ currentLab.activeDoctors }} employee · First come, first served</strong>
                </div>
              </div>
            </div>

            <div class="panel">
              <h3>Available services</h3>
              <div class="tags">
                @for (srv of currentLab.services; track srv) {
                  <span class="tag">{{ srv }}</span>
                }
              </div>
            </div>

            <div class="panel">
              <h3>Before you visit</h3>
              <ul class="checklist">
                <li><strong>01 Keep your queue number handy:</strong> Show your queue number when called.</li>
                <li><strong>02 Bring the right documents:</strong> Bring identification and any test referral.</li>
                <li><strong>03 Follow your queue, not the clock:</strong> Live ML estimates update as patients are served.</li>
              </ul>
            </div>
          </div>

          <!-- Right Queue Snapshot & Live ML Join Card -->
          <aside class="snapshot-card">
            <div class="snap-head">
              <h3>Queue snapshot</h3>
              <span class="badge-open">Live ML</span>
            </div>

            <div class="serving-row">
              <span>Now serving</span>
              <strong>{{ currentLab.nowServingNumber }}</strong>
            </div>

            <div class="waiting-hero">
              <span class="big-num">{{ currentLab.waitingCount }}</span>
              <div>
                <strong>patients waiting</strong>
                <small>Excludes {{ currentLab.nowServingNumber }}, who is in service</small>
              </div>
            </div>

            <div class="ml-estimate">
              <small>AI estimated wait if you join now</small>
              <div class="est-val">
                @if (liveEstimate(); as est) {
                  {{ est.predicted_wait_minutes | waitRange:true }}
                } @else {
                  {{ queueService.fallbackWait(currentLab) | waitRange }}
                }
              </div>
              @if (liveEstimate(); as est) {
                <p class="ml-why">{{ est.explanation }}</p>
              }
            </div>

            <div class="after-join-box">
              <strong>Your place after joining</strong>
              <div>Next queue number: <strong>{{ currentLab.nextTicketNumber }}</strong></div>
              <small>{{ currentLab.waitingCount + 1 }} waiting, including you ({{ currentLab.waitingCount }} ahead of you · the patient in service is not counted)</small>
            </div>

            @if (queueService.activeTicket(); as active) {
              <div class="active-note" role="status">
                You already hold ticket <strong>{{ active.ticketNumber }}</strong> at {{ active.laboratory.name }}.
                Leave that queue from <a routerLink="/tracker">Track my queue</a> before joining another.
              </div>
            }

            <!-- Reactive Form with Input Validation -->
            <form [formGroup]="joinForm" (ngSubmit)="onJoin(currentLab)" class="join-form">
              <label for="patientName">Your Full Name *</label>
              <input
                #nameField
                id="patientName"
                type="text"
                formControlName="patientName"
                placeholder="Enter your name to reserve spot"
              />
              @if (joinForm.controls.patientName.touched && joinForm.controls.patientName.invalid) {
                <small class="err-msg">Please enter at least 3 characters for your name.</small>
              }

              <label for="visitType">Visit type</label>
              <select id="visitType" formControlName="visitType">
                <option value="New Consultation">New Consultation (Standard)</option>
                <option value="Follow-up">Follow-up Visit</option>
                <option value="Urgent">Urgent</option>
              </select>
              <small class="field-hint">Saved on your ticket. Queue order is first-come, first-served.</small>

              <button
                appButton
                variant="navy"
                type="submit"
                class="submit-btn"
                [disabled]="joinForm.invalid || queueService.loading() || queueService.hasTicket()"
              >
                @if (queueService.loading()) {
                  Calculating ML Wait Time...
                } @else if (queueService.hasTicket()) {
                  Already in a queue
                } @else {
                  Join Queue
                }
              </button>
            </form>
          </aside>
        </div>
      </section>
    } @else {
      <section class="container page">
        <div class="not-found">
          <h2>Laboratory not found</h2>
          <p class="muted">This laboratory does not exist. Pick one from the list.</p>
          <a appButton variant="navy" routerLink="/laboratories">Find a laboratory</a>
        </div>
      </section>
    }
  `,
  styles: `
    .page { padding-top: 2rem; }
    .breadcrumb { font-size: 0.82rem; color: var(--text-muted); margin-bottom: 1rem; }
    .breadcrumb a { color: var(--text-muted); text-decoration: none; }
    .lab-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.75rem; }
    .lab-header h1 { margin: 0 0 0.25rem; font-size: 2rem; }
    .lab-header p { margin: 0; color: var(--text-muted); }

    .details-grid { display: grid; grid-template-columns: 1.35fr 0.85fr; gap: 1.5rem; align-items: start; }
    .left-col { display: flex; flex-direction: column; gap: 1.25rem; }
    .panel, .snapshot-card {
      background: #ffffff;
      border: 1px solid var(--border-light);
      border-radius: 0.9rem;
      padding: 1.5rem;
    }
    .panel h2, .panel h3 { margin: 0 0 0.6rem; }
    .muted { color: var(--text-muted); line-height: 1.6; margin: 0 0 1.25rem; }
    .info-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; border-top: 1px solid #eef2f6; padding-top: 1rem; }
    .info-row small { display: block; color: var(--text-muted); font-size: 0.78rem; }
    .tags { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .tag { background: #f1f5f9; padding: 0.35rem 0.75rem; border-radius: 999px; font-size: 0.82rem; font-weight: 500; }
    .checklist { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.75rem; font-size: 0.9rem; color: var(--text-muted); }
    .checklist strong { color: var(--text-main); }

    .snap-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
    .snap-head h3 { margin: 0; }
    .serving-row {
      background: #f5f8fa;
      padding: 0.65rem 0.9rem;
      border-radius: 0.55rem;
      display: flex;
      justify-content: space-between;
      font-size: 0.88rem;
      margin-bottom: 1rem;
    }
    .waiting-hero { display: flex; align-items: center; gap: 1rem; margin-bottom: 1.15rem; }
    .big-num { font-size: 2.5rem; font-weight: 800; color: var(--navy); line-height: 1; }
    .waiting-hero small { display: block; color: var(--text-muted); font-size: 0.78rem; }
    .ml-estimate { margin-bottom: 1.1rem; }
    .ml-estimate small { color: var(--text-muted); font-size: 0.8rem; }
    .est-val { font-size: 1.5rem; font-weight: 800; color: var(--text-main); margin: 0.2rem 0; }
    .ml-why { font-size: 0.8rem; color: var(--positive); margin: 0.25rem 0 0; line-height: 1.45; }

    .after-join-box {
      background: var(--mint-bg);
      border: 1px solid var(--mint-border);
      padding: 0.9rem;
      border-radius: 0.65rem;
      font-size: 0.84rem;
      color: var(--positive);
      margin-bottom: 1.25rem;
    }
    .after-join-box small { display: block; margin-top: 0.25rem; opacity: 0.9; }

    .join-form { display: flex; flex-direction: column; gap: 0.55rem; }
    .join-form label { font-size: 0.82rem; font-weight: 600; }
    .join-form input, .join-form select {
      padding: 0.65rem 0.85rem;
      border: 1.5px solid var(--border-light);
      border-radius: 0.5rem;
      font-size: 0.9rem;
      background: #ffffff;
      outline: none;
    }
    .join-form input:focus, .join-form select:focus { border-color: var(--positive); }
    .join-form input.ng-invalid.ng-touched { border-color: #dc2626; }
    .err-msg { color: #dc2626; font-size: 0.78rem; }
    .field-hint { color: var(--text-muted); font-size: 0.76rem; line-height: 1.4; }
    .submit-btn { width: 100%; margin-top: 0.5rem; }
    .active-note {
      background: #fffbeb;
      border: 1px solid #fde68a;
      color: #92400e;
      padding: 0.8rem 0.9rem;
      border-radius: 0.65rem;
      font-size: 0.82rem;
      line-height: 1.45;
      margin-bottom: 1rem;
    }
    .active-note a { color: inherit; font-weight: 600; }
    .not-found { text-align: center; padding: 3rem; background: #ffffff; border-radius: 1rem; }
    @media (max-width: 850px) { .details-grid { grid-template-columns: 1fr; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabDetailsComponent implements AfterViewInit, HasUnsavedForm {
  readonly queueService = inject(QueueStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');
  readonly labId = signal('');
  readonly lab = computed(() => this.queueService.getLabById(this.labId()));
  readonly liveEstimate = signal<PredictionResponse | null>(null);
  private submitted = false;

  readonly joinForm = new FormGroup({
    patientName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, cleanNameValidator],
    }),
    visitType: new FormControl<VisitType>('New Consultation', { nonNullable: true }),
  });

  constructor() {
    const sub = this.route.paramMap.subscribe((params) => {
      const id = params.get('id') ?? '';
      this.labId.set(id);
      const found = this.queueService.getLabById(id);
      this.liveEstimate.set(null);
      if (found) {
        this.refreshEstimate(found);
      }
    });
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  ngAfterViewInit(): void {
    this.nameField()?.nativeElement.focus();
  }

  refreshEstimate(currentLab: Laboratory): void {
    this.queueService.fetchLabEstimate(currentLab).subscribe({
      next: (res) => this.liveEstimate.set(res),
      error: () => this.liveEstimate.set(null),
    });
  }

  hasUnsavedChanges(): boolean {
    return this.joinForm.dirty && !this.submitted;
  }

  onJoin(currentLab: Laboratory): void {
    if (this.joinForm.invalid) {
      this.joinForm.markAllAsTouched();
      return;
    }
    const { patientName, visitType } = this.joinForm.getRawValue();
    this.queueService.joinLaboratoryQueue(currentLab, patientName.trim(), visitType).subscribe({
      next: () => {
        this.submitted = true;
        this.router.navigate(['/joined']);
      },
      error: () => {
        // The global error banner (apiError signal) already explains the failure.
      },
    });
  }
}
