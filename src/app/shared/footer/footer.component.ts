import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostBinding, afterNextRender, inject, signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

const REPO_URL = 'https://github.com/TikWeiPoh0728/rubric-cude-web';

/** LinkedIn profile of the creator. The icon is hidden if this is empty. */
const LINKEDIN_URL = 'https://www.linkedin.com/in/tikweipoh0728';

/**
 * Site footer (docs/themes.md §16). Rendered once by `App`, under every page.
 * Motion: one soft fade-in when it first scrolls into view, and none with reduced motion.
 */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
})
export class FooterComponent {
  protected readonly githubUrl = 'https://github.com/TikWeiPoh0728';
  protected readonly linkedinUrl = LINKEDIN_URL;
  protected readonly issuesUrl = `${REPO_URL}/issues`;
  protected readonly year = 2026;
  protected readonly stack = ['Angular', 'Three.js', 'GSAP'];

  /** The fade-in is armed only once the browser has rendered, so the server-side page is never hidden. */
  private readonly armed = signal(false);
  private readonly shown = signal(false);

  @HostBinding('class.is-armed') protected get isArmed(): boolean { return this.armed(); }
  @HostBinding('class.is-shown') protected get isShown(): boolean { return this.shown(); }

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.armed.set(true);
      const io = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        this.shown.set(true);
        io.disconnect();
      }, { threshold: 0.15 });
      io.observe(host.nativeElement);
      destroyRef.onDestroy(() => io.disconnect());
    });
  }
}
