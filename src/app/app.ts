import { Component, isDevMode } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ScanDebugComponent } from './features/scan-debug/scan-debug.component';
import { FooterComponent } from './shared/footer/footer.component';
import { HeaderComponent } from './shared/header/header.component';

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
  protected readonly scanDebug =
    isDevMode() && location.pathname.replace(/\/+$/, '').endsWith('/dev/scan');
}
