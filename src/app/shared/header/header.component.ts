import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LanguageSwitcherComponent } from '../language-switcher/language-switcher.component';

@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, LanguageSwitcherComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  /** Numbered like a schedule (docs/themes.md §10.1). */
  protected readonly links = [
    { path: '/', label: 'Home' },
    { path: '/timer', label: 'Timer' },
    { path: '/solution', label: 'Solution' },
    { path: '/tutorial', label: 'Tutorial' },
  ];
}
