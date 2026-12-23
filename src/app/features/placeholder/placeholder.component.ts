import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Stand-in for pages that are not built yet (Timer, Tutorial), so the header links lead somewhere. */
@Component({
  selector: 'app-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <p class="eyebrow">Coming next</p>
      <h1>{{ title }}</h1>
    </main>
  `,
  styles: `
    :host {
      display: block;
      min-height: calc(100dvh - var(--header-h));
      background: var(--c-main-1);
      color: var(--c-ink);
      font-family: var(--font-body);
    }
    main { padding: clamp(2rem, 8vw, 6rem) clamp(1.5rem, 5vw, 5rem); }
    .eyebrow { margin: 0 0 1.2rem; font-size: 0.9rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--c-muted); }
    h1 { margin: 0; font-weight: 400; font-size: clamp(2.4rem, 5vw, 4.5rem); letter-spacing: -0.02em; }
  `,
})
export class PlaceholderComponent {
  protected readonly title = inject(ActivatedRoute).snapshot.data['title'] as string;
}
