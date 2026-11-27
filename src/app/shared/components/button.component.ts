import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';

@Component({
  selector: 'button[appButton], a[appButton]',
  standalone: true,
  template: `<ng-content />`,
  host: {
    '[class.variant-navy]': "variant() === 'navy'",
    '[class.variant-positive]': "variant() === 'positive'",
    '[class.variant-outline]': "variant() === 'outline'",
    '[class.variant-white]': "variant() === 'white'",
  },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.7rem 1.35rem;
      border-radius: 0.55rem;
      font-weight: 600;
      font-size: 0.9rem;
      text-decoration: none;
      cursor: pointer;
      border: 1.5px solid transparent;
      transition: all 0.2s ease;
    }
    :host(.variant-navy) { background: var(--navy); color: #ffffff; }
    :host(.variant-navy:hover:not(:disabled)) { background: var(--navy-hover); }
    :host(.variant-positive) { background: var(--positive); color: #ffffff; }
    :host(.variant-positive:hover:not(:disabled)) { background: var(--positive-hover); }
    :host(.variant-outline) { background: #ffffff; color: var(--text-main); border-color: var(--border-light); }
    :host(.variant-outline:hover:not(:disabled)) { background: #f8fafc; border-color: #b8c7d9; }
    :host(.variant-white) { background: #ffffff; color: var(--navy); }
    :host(:disabled) { opacity: 0.55; cursor: not-allowed; }
  `,
  encapsulation: ViewEncapsulation.Emulated,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonComponent {
  readonly variant = input<'navy' | 'positive' | 'outline' | 'white'>('navy');
}
