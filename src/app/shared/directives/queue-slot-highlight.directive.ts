import { Directive, ElementRef, effect, inject, input } from '@angular/core';

@Directive({
  selector: '[appSlotHighlight]',
  standalone: true,
})
export class QueueSlotHighlightDirective {
  private readonly el = inject(ElementRef<HTMLElement>);
  readonly state = input<'serving' | 'you' | 'waiting'>('waiting', { alias: 'appSlotHighlight' });

  constructor() {
    effect(() => {
      const node = this.el.nativeElement;
      const current = this.state();
      if (current === 'you') {
        node.style.border = '2px solid #0f7d6c';
        node.style.backgroundColor = '#e6f4f1';
      } else if (current === 'serving') {
        node.style.border = '1.5px solid #173857';
        node.style.backgroundColor = '#f0f4f8';
      } else {
        node.style.border = '1px solid #dce4ec';
        node.style.backgroundColor = '#ffffff';
      }
    });
  }
}
