/**
 * The color palette for buttons and labels, drawn from the theme tokens (docs/themes.md §2).
 * Each color has the same six parts, so any control can be a solid, soft or outlined element:
 *  - main:     the strong fill
 *  - onMain:   the text on the strong fill
 *  - dark:     the fill when hovered
 *  - soft:     the pale fill
 *  - softText: the text on the pale fill, and on an outlined control
 *  - border:   the outline
 *
 * Only three colors exist. The sticker hues are never used for controls (§5).
 *  - accent:  the primary action, and the thing you are on (pink)
 *  - plum:    a chosen option (main-4 fill)
 *  - neutral: everything else, drawn in ink and hairlines
 */
export type UiColor = 'accent' | 'plum' | 'neutral';

export interface UiPalette {
  main: string;
  onMain: string;
  dark: string;
  soft: string;
  softText: string;
  border: string;
}

export const UI_COLORS: Readonly<Record<UiColor, UiPalette>> = {
  accent: {
    main: 'var(--c-accent)',
    onMain: 'var(--c-main-1)',
    dark: 'color-mix(in srgb, var(--c-accent) 80%, var(--c-ink))',
    soft: 'color-mix(in srgb, var(--c-accent) 22%, transparent)',
    softText: 'var(--c-ink)',
    border: 'var(--c-accent)',
  },
  plum: {
    main: 'var(--c-main-4)',
    onMain: 'var(--c-ink)',
    dark: 'color-mix(in srgb, var(--c-main-4) 80%, var(--c-ink))',
    soft: 'color-mix(in srgb, var(--c-main-4) 40%, transparent)',
    softText: 'var(--c-ink)',
    border: 'var(--c-main-4)',
  },
  neutral: {
    main: 'var(--c-ink)',
    onMain: 'var(--c-main-1)',
    dark: 'color-mix(in srgb, var(--c-ink) 85%, var(--c-main-1))',
    soft: 'color-mix(in srgb, var(--c-ink) 8%, transparent)',
    softText: 'var(--c-muted)',
    border: 'var(--c-line-strong)',
  },
};

/** The CSS custom properties that make an element draw itself in `color`. */
export function colorVars(color: UiColor): Record<string, string> {
  const p = UI_COLORS[color];
  return {
    '--ui-main': p.main,
    '--ui-on-main': p.onMain,
    '--ui-dark': p.dark,
    '--ui-soft': p.soft,
    '--ui-soft-text': p.softText,
    '--ui-border': p.border,
  };
}
