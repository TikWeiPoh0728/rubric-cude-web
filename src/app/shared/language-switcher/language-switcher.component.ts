import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { UiElementComponent } from '../ui/ui-element.component';
import languages from './languages.json';

export interface Language {
  /** BCP 47 tag, so each name is drawn in its own language's glyphs. */
  code: string;
  /** The name of the language, written in that language. */
  name: string;
  /** Picture of the flag, served from public/. */
  flag: string;
}

/**
 * The language button in the header (docs/themes.md §12).
 * For now it is only the look: picking a language changes what the button shows, but no text
 * on the page is translated and the choice is not remembered.
 */
@Component({
  selector: 'app-language-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiElementComponent],
  templateUrl: './language-switcher.component.html',
  styleUrl: './language-switcher.component.scss',
  host: {
    '(document:pointerdown)': 'closeIfOutside($event.target)',
    '(focusout)': 'closeIfOutside($event.relatedTarget)',
    '(keydown.escape)': 'closeAndFocusTrigger()',
  },
})
export class LanguageSwitcherComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required('trigger', { read: ElementRef<HTMLElement> });

  protected readonly languages: readonly Language[] = languages;
  protected readonly current = signal<Language>(this.languages[0]);
  protected readonly open = signal(false);

  protected toggle(): void {
    this.open.update(open => !open);
  }

  protected pick(language: Language): void {
    this.current.set(language);
    this.closeAndFocusTrigger();
  }

  protected closeAndFocusTrigger(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.querySelector('button')?.focus();
  }

  /** `target` is null when focus goes nowhere (some browsers, on a click): leave the list alone. */
  protected closeIfOutside(target: EventTarget | null): void {
    if (target instanceof Node && !this.host.nativeElement.contains(target)) this.open.set(false);
  }
}
