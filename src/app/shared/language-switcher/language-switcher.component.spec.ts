import { describe, it, expect, beforeEach } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LanguageSwitcherComponent } from './language-switcher.component';
import languages from './languages.json';

describe('LanguageSwitcherComponent', () => {
  let fixture: ComponentFixture<LanguageSwitcherComponent>;
  let host: HTMLElement;

  const trigger = () => host.querySelector<HTMLButtonElement>('.trigger button')!;
  const options = () => [...host.querySelectorAll<HTMLButtonElement>('.list button')];
  const click = async (element: HTMLElement) => {
    element.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(LanguageSwitcherComponent);
    host = fixture.nativeElement;
    document.body.appendChild(host);
    await fixture.whenStable();
  });

  it('shows the current language and keeps the list closed', () => {
    expect(trigger().textContent!.trim()).toBe('English');
    expect(trigger().querySelector('img')!.getAttribute('src')).toBe('flags/gb.svg');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(options()).toHaveLength(0);
  });

  it('lists every language from the JSON file with its name and flag', async () => {
    await click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(options().map(o => o.textContent!.trim())).toEqual(languages.map(l => l.name));
    expect(options().map(o => o.querySelector('img')!.getAttribute('src'))).toEqual(languages.map(l => l.flag));
    expect(options().map(o => o.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
  });

  it('shows the picked language on the button and closes', async () => {
    await click(trigger());
    await click(options()[1]);
    expect(trigger().textContent!.trim()).toBe(languages[1].name);
    expect(options()).toHaveLength(0);
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on Escape and on a press outside', async () => {
    await click(trigger());
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(options()).toHaveLength(0);

    await click(trigger());
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await fixture.whenStable();
    expect(options()).toHaveLength(0);
  });
});
