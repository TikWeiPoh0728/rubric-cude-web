import { Component, inject, isDevMode } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ScanDebugComponent } from './features/scan-debug/scan-debug.component';
import { FooterComponent } from './shared/footer/footer.component';
import { HeaderComponent } from './shared/header/header.component';

/** Pages that fill the viewport themselves and must not be followed by anything scrollable. */
const FULL_HEIGHT_ROUTES = ['/timer'];

const isFullHeight = (url: string): boolean => FULL_HEIGHT_ROUTES.includes(url.split('?')[0]);

/**
 * `/dev/scan` (development builds only) shows the scanner tuning page instead of the
 * editor. It is a @defer block, so the page, the scan worker and OpenCV load lazily
 * and add nothing to the main bundle (no router needed for one dev page).
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ScanDebugComponent, HeaderComponent, FooterComponent],
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);

  protected readonly scanDebug =
    isDevMode() && location.pathname.replace(/\/+$/, '').endsWith('/dev/scan');

  /**
   * The timer is exactly one viewport tall and owns every gesture on it (docs/timer.md §8).
   * A footer underneath would make the page scroll, so a swipe during a solve would carry
   * the digits off the screen. It is left out there, and only there.
   */
  protected readonly showFooter = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => !isFullHeight(event.urlAfterRedirects)),
    ),
    { initialValue: !isFullHeight(location.pathname) },
  );
}
