/** Draw Modulate in readable logical units, independently of live editor padding. */
export function modulationExportLayout(width: number, height: number, showCaptions: boolean) {
  const scale = Math.min(width, height) / 400;
  const logicalWidth = width / scale, logicalHeight = height / scale;
  const outerRadius = Math.min(
    (logicalWidth / 2 - 24) / .94,
    showCaptions ? (logicalHeight - 88) / 1.94 : (logicalHeight / 2 - 24) / .94,
  );
  const contentHeight = outerRadius * 1.94 + 88;
  return {
    scale,
    labelScale: 1.2,
    metrics: {
      circleCenterX: logicalWidth / 2,
      circleCenterY: showCaptions ? (logicalHeight - contentHeight) / 2 + 24 + outerRadius * .94 : logicalHeight / 2,
      outerRadius,
      innerRadius: outerRadius * .57,
    },
  };
}
