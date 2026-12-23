import { StageId } from '../core/solver/solution';
import { UI_COLORS, UiColor } from './ui/ui-colors';

/**
 * Which palette color each CFOP stage is drawn in. All four use the accent: the stages are told
 * apart by their name and by their place in the list, and the sticker hues are kept for the cube
 * (docs/themes.md §5).
 */
export const STAGE_COLOR: Readonly<Record<StageId, UiColor>> = {
  cross: 'accent',
  f2l: 'accent',
  oll: 'accent',
  pll: 'accent',
};

/**
 * CSS custom properties for a stage, to bind with [style]: strong (current), soft (done) and
 * the text on soft. An unknown id (the single list of a method without stages) gets none, so
 * the stylesheet's defaults apply.
 */
export function stageVars(id: string): Record<string, string> {
  const color = STAGE_COLOR[id as StageId];
  if (!color) return {};
  const p = UI_COLORS[color];
  return { '--stage': p.main, '--stage-on': p.onMain, '--stage-soft': p.soft, '--stage-soft-text': p.softText };
}
