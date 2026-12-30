export const SNIPPET_FIT_MAX = 3;
export const SNIPPET_FIT_RATIO = 0.75;

export const snippetFitScale = (
  boxWidth,
  boxHeight,
  contentWidth,
  contentHeight,
  maxScale = SNIPPET_FIT_MAX,
  ratio = SNIPPET_FIT_RATIO
) => {
  const sizes = [boxWidth, boxHeight, contentWidth, contentHeight, maxScale, ratio];
  if (!sizes.every((value) => Number.isFinite(value) && value > 0)) return 1;
  const fitted = Math.min(boxWidth / contentWidth, boxHeight / contentHeight, maxScale);
  if (fitted <= 1) return 1;
  const scaled = fitted * ratio;
  if (scaled <= 1) return 1;
  return Math.round(scaled * 1000) / 1000;
};
