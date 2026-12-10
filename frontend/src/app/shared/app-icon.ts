import { Component, input } from '@angular/core';

/** Brand-colored tile with the app's initial. No third-party logos are bundled. */
@Component({
  selector: 'app-icon',
  template: `<span class="icon" [style.background]="color()" [style.width.px]="size()" [style.height.px]="size()">{{
    name().charAt(0)
  }}</span>`,
  styles: `
    .icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      border-radius: 6px;
      color: #fff;
      font-weight: 700;
      font-size: 14px;
    }
  `,
})
export class AppIcon {
  readonly name = input.required<string>();
  readonly color = input.required<string>();
  readonly size = input(28);
}
