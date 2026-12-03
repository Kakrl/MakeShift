export type Box = { left: number; top: number; width: number; height: number };
type Size = { width: number; height: number };

const GAP = 18;
const MARGIN = 12;

const clamp = (value: number, max: number) => Math.max(MARGIN, Math.min(value, max));

/** Whether a card this tall fits above or below the target. */
export function fitsBeside(target: { top: number; bottom: number }, cardHeight: number, viewHeight: number): boolean {
  return Math.max(target.top, viewHeight - target.bottom) >= cardHeight + GAP + MARGIN;
}

// Falls back to covering the target's lower edge.
export function placeCard(target: Box | null, card: Size, view: Size): { left: number; top: number } {
  const maxLeft = view.width - card.width - MARGIN;
  const maxTop = view.height - card.height - MARGIN;
  if (!target) {
    return {
      left: clamp((view.width - card.width) / 2, maxLeft),
      top: clamp((view.height - card.height) / 2, maxTop),
    };
  }
  const left = clamp(target.left + (target.width - card.width) / 2, maxLeft);
  const top = clamp(target.top + (target.height - card.height) / 2, maxTop);
  const right = target.left + target.width;
  const bottom = target.top + target.height;

  if (bottom + GAP <= maxTop) return { left, top: bottom + GAP };
  if (target.top - GAP - card.height >= MARGIN) return { left, top: target.top - GAP - card.height };
  if (target.left - GAP - card.width >= MARGIN) return { left: target.left - GAP - card.width, top };
  if (right + GAP <= maxLeft) return { left: right + GAP, top };
  return { left, top: clamp(bottom - GAP - card.height, maxTop) };
}
