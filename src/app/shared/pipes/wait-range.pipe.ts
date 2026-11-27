import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'waitRange',
  standalone: true,
})
export class WaitRangePipe implements PipeTransform {
  transform(minutes: number, showExact: boolean = false): string {
    const rounded = Math.max(0, Math.round(minutes));
    const low = Math.max(0, rounded - 4);
    const high = rounded + 5;
    if (showExact) {
      return `${low}–${high} min (~${rounded}m ML)`;
    }
    return `${low}–${high} min`;
  }
}
