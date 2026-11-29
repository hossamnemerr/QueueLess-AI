import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'waitRange',
  standalone: true,
})
export class WaitRangePipe implements PipeTransform {
  /**
   * Shows the model's actual prediction (rounded to the nearest minute) instead of an
   * artificial ± range. The optional flag just marks the value as an ML estimate.
   */
  transform(minutes: number, showModelLabel: boolean = false): string {
    const rounded = Math.max(0, Math.round(minutes));
    return showModelLabel ? `${rounded} min (ML)` : `${rounded} min`;
  }
}
