/**
 * The icons for buttons, drawn inline as SVG (24 x 24 grid) so there is no icon library to
 * load and they take the color of the text around them.
 */
export type UiIconName = 'play' | 'stop' | 'back' | 'next' | 'check' | 'edit' | 'save' | 'reset' | 'close' | 'chevron' | 'camera' | 'upload';

export interface UiIcon {
  /** SVG path data, one entry per path. */
  paths: readonly string[];
  /** `fill` icons are solid shapes; `stroke` icons are drawn with a line. */
  style: 'fill' | 'stroke';
}

export const UI_ICONS: Readonly<Record<UiIconName, UiIcon>> = {
  upload: { style: 'stroke', paths: ['M12 15V4', 'M7 9l5-5 5 5', 'M5 20h14'] },
  play: { style: 'fill', paths: ['M8 5v14l11-7z'] },
  stop: { style: 'fill', paths: ['M7 7h10v10H7z'] },
  back: { style: 'stroke', paths: ['M15 5l-7 7 7 7'] },
  next: { style: 'stroke', paths: ['M9 5l7 7-7 7'] },
  check: { style: 'stroke', paths: ['M5 12.5l4.5 4.5L19 7.5'] },
  edit: { style: 'stroke', paths: ['M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z', 'M14 7l3 3'] },
  save: { style: 'stroke', paths: ['M5 4h11l3 3v13H5z', 'M8 4v5h7V4', 'M8 20v-6h8v6'] },
  reset: { style: 'stroke', paths: ['M5 12a7 7 0 1 0 2.2-5.1', 'M5 4v4h4'] },
  close: { style: 'stroke', paths: ['M6 6l12 12', 'M18 6L6 18'] },
  chevron: { style: 'stroke', paths: ['M6 9l6 6 6-6'] },
  camera: { style: 'stroke', paths: ['M4 8h3l2-3h6l2 3h3v11H4z', 'M15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z'] },
};

export const UI_ICON_NAMES = Object.keys(UI_ICONS) as UiIconName[];
