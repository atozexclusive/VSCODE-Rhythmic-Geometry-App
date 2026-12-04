import {
  getDisplayStepCount,
  getEffectiveResetBarCount,
  getReferenceStepsPerBar,
  getReferenceStepsPerBeat,
  getRiffPhrasePoints,
  getRiffStepIndexAtReferenceStep,
  getResetStepCount,
  type RiffCycleStudy,
} from './riffCycleStudy';

/** Scale dense riff markers by the space between steps, including their accent rings. */
export function getDenseRiffNodeScale(stepCount: number, radius: number, pointScale = 1): number {
  if (stepCount <= 60) return pointScale;
  const spacing = 2 * radius * Math.sin(Math.PI / stepCount);
  const target = Math.min(Math.sqrt(60 / stepCount), spacing / (20 * pointScale));
  const blend = Math.min(1, (stepCount - 60) / 30);
  return pointScale * (1 + (Math.max(0.2, target) - 1) * blend);
}

/** Keep the grouping gap inside its span, even when dense steps are very close. */
export function getRiffGroupingArc(startAngle: number, endAngle: number): [number, number] | null {
  const span = endAngle - startAngle;
  if (span <= 0.035) return null;
  const inset = Math.min(0.16, Math.max(0.075, span * 0.24), span * 0.4);
  return [startAngle + inset, endAngle - inset];
}

export function getDenseRiffLabelStride(stepCount: number, radius: number, labelScale = 1): number {
  if (stepCount <= 60 || 2 * Math.PI * radius / stepCount >= 14 * labelScale) return 1;
  return 2 * Math.PI * radius / stepCount >= 4 * labelScale ? 5 : 10;
}

export function getDenseRiffWindow(center: number, count: number): number[] {
  return Array.from({ length: Math.min(7, count) }, (_, offset) =>
    ((center - 3 + offset) % count + count) % count);
}

export interface RiffCyclePoint {
  x: number;
  y: number;
}

/** Decorative facets connect two actual hits without introducing extra rhythmic nodes. */
export function getTwoPointRiffShape(
  a: RiffCyclePoint, b: RiffCyclePoint, center: RiffCyclePoint, radius: number,
): [RiffCyclePoint, RiffCyclePoint, RiffCyclePoint, RiffCyclePoint] | null {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001 || radius <= 0) return null;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const depth = Math.min(length * 0.13, radius * 0.22);
  const nx = -dy / length, ny = dx / length;
  const projection = (mid.x - center.x) * nx + (mid.y - center.y) * ny;
  // Adjacent hits have less room outward; let the inward facet keep its depth.
  const leftDepth = Math.min(depth, Math.max(0, radius - projection) * 0.75);
  const rightDepth = Math.min(depth, Math.max(0, radius + projection) * 0.75);
  return [
    { ...a },
    { x: mid.x + nx * leftDepth, y: mid.y + ny * leftDepth },
    { ...b },
    { x: mid.x - nx * rightDepth, y: mid.y - ny * rightDepth },
  ];
}

export interface RiffCycleTimelineRect {
  x: number;
  y: number;
  width: number;
  height: number;
  topLaneY: number;
  bottomLaneY: number;
  laneHeight: number;
  stepWidth: number;
  visibleStartStep: number;
  visibleStepCount: number;
}

export interface RiffCycleCanvasMetrics {
  width: number;
  height: number;
  topPadding: number;
  bottomPadding: number;
  sidePadding: number;
  circleCenterX: number;
  circleCenterY: number;
  outerRadius: number;
  innerRadius: number;
  totalDisplaySteps: number;
  stepsPerBar: number;
  referenceVertices: RiffCyclePoint[];
  referencePerimeterPoints: RiffCyclePoint[];
  timelineRect: RiffCycleTimelineRect | null;
}

export interface RiffCycleHitResult {
  target: 'riff-step' | 'riff-ring';
  stepIndex: number | null;
  displayStep: number | null;
}

function lerpPoint(a: RiffCyclePoint, b: RiffCyclePoint, t: number): RiffCyclePoint {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

export function getReferencePolygonVertices(
  study: RiffCycleStudy,
  metrics: Pick<RiffCycleCanvasMetrics, 'circleCenterX' | 'circleCenterY' | 'outerRadius'>,
): RiffCyclePoint[] {
  const vertexCount = Math.max(2, study.reference.numerator);
  const startAngle = -Math.PI / 2;
  return Array.from({ length: vertexCount }, (_, index) => {
    const angle = startAngle + (index / vertexCount) * Math.PI * 2;
    return {
      x: metrics.circleCenterX + Math.cos(angle) * metrics.outerRadius,
      y: metrics.circleCenterY + Math.sin(angle) * metrics.outerRadius,
    };
  });
}

export function getReferenceStepPoint(
  study: RiffCycleStudy,
  metrics: Pick<RiffCycleCanvasMetrics, 'circleCenterX' | 'circleCenterY' | 'outerRadius'>,
  stepWithinBar: number,
): RiffCyclePoint {
  const vertices = getReferencePolygonVertices(study, metrics);
  const stepsPerBeat = getReferenceStepsPerBeat(study.reference);
  const normalizedStepWithinBar =
    ((stepWithinBar % getReferenceStepsPerBar(study.reference)) +
      getReferenceStepsPerBar(study.reference)) %
    getReferenceStepsPerBar(study.reference);
  const beatIndex = Math.floor(normalizedStepWithinBar / stepsPerBeat);
  const substepIndex = normalizedStepWithinBar % stepsPerBeat;
  const startVertex = vertices[beatIndex % vertices.length];
  const endVertex = vertices[(beatIndex + 1) % vertices.length];
  return lerpPoint(startVertex, endVertex, substepIndex / stepsPerBeat);
}

export function getReferencePerimeterPoints(
  study: RiffCycleStudy,
  metrics: Pick<RiffCycleCanvasMetrics, 'circleCenterX' | 'circleCenterY' | 'outerRadius'>,
): RiffCyclePoint[] {
  return Array.from({ length: getReferenceStepsPerBar(study.reference) }, (_, step) =>
    getReferenceStepPoint(study, metrics, step),
  );
}

export function getRiffCycleCanvasMetrics(
  study: RiffCycleStudy,
  width: number,
  height: number,
  isMobile: boolean,
  topInset = 0,
  bottomInset = 0,
  laneWindowStartStep?: number,
  laneWindowStepCount?: number,
  options: { sidePadding?: number; radiusScale?: number; exportLayout?: boolean } = {},
): RiffCycleCanvasMetrics {
  const showingTimeline = study.viewMode === 'unwrapped';
  const sidePadding = options.sidePadding ?? (isMobile ? (showingTimeline ? 18 : 12) : 44);
  const topPadding = (isMobile ? (showingTimeline ? 22 : 26) : 54) + topInset;
  const bottomPadding = (isMobile ? (showingTimeline ? 16 : 32) : 120) + bottomInset;
  const timelineHeight = showingTimeline ? (isMobile ? 126 : 138) : 0;
  const verticalGap = showingTimeline ? (isMobile ? 10 : 22) : 0;
  const safeWidth = Math.max(1, width - sidePadding * 2);
  const circleCenterX = width / 2;
  const laneHeight = isMobile ? 32 : 30;
  const totalDisplaySteps = getDisplayStepCount(study);
  const referenceSideCount = Math.max(2, study.reference.numerator);
  const dupleReferenceFrame = referenceSideCount === 2;
  const triangleReferenceFrame = referenceSideCount === 3;
  const liveThreeFour = triangleReferenceFrame && study.reference.denominator === 4 && !options.exportLayout;
  const visibleStepCount = showingTimeline
    ? Math.max(1, Math.min(totalDisplaySteps, Math.floor(laneWindowStepCount ?? totalDisplaySteps)))
    : totalDisplaySteps;
  const maxVisibleStart = Math.max(0, totalDisplaySteps - visibleStepCount);
  const resetBarCount = getEffectiveResetBarCount(study);
  const absoluteTimeline =
    showingTimeline &&
    (getResetStepCount(study) == null ||
      (resetBarCount != null && resetBarCount > study.reference.barCountForDisplay));
  const visibleStartStep = showingTimeline
    ? absoluteTimeline
      ? Math.max(0, Math.floor(laneWindowStartStep ?? 0))
      : Math.max(0, Math.min(maxVisibleStart, Math.floor(laneWindowStartStep ?? 0)))
    : 0;

  let circleCenterY: number;
  let outerRadius: number;
  let topLaneY = 0;
  let bottomLaneY = 0;
  let timelineRect: RiffCycleTimelineRect | null = null;

  if (showingTimeline) {
    const timelineY = height - bottomPadding - timelineHeight;
    const availableTopHeight = Math.max(1, timelineY - topPadding - verticalGap);

    outerRadius = Math.max(
      isMobile ? 96 : 84,
      Math.min(safeWidth / 2 - (isMobile ? 6 : 10), availableTopHeight / 2 - (isMobile ? 8 : 8)),
    );
    if (study.pulseLayerEnabled) {
      outerRadius = Math.max(isMobile ? 88 : 78, outerRadius - (isMobile ? 22 : 26));
    }
    if (triangleReferenceFrame) {
      outerRadius *= liveThreeFour ? 1.15 : isMobile ? 1.025 : 1.03;
    }
    circleCenterY = triangleReferenceFrame
      ? topPadding + Math.max(0, availableTopHeight - outerRadius * 1.5) / 2 + outerRadius
      : topPadding + availableTopHeight / 2;
    topLaneY = timelineY + (isMobile ? 10 : 16);
    bottomLaneY = topLaneY + laneHeight + (isMobile ? 14 : 20);

    timelineRect = {
      x: sidePadding,
      y: timelineY,
      width: safeWidth,
      height: timelineHeight,
      topLaneY,
      bottomLaneY,
      laneHeight,
      stepWidth: safeWidth / visibleStepCount,
      visibleStartStep,
      visibleStepCount,
    };
  } else {
    const safeHeight = Math.max(1, height - topPadding - bottomPadding);
    outerRadius = Math.max(
      isMobile ? 96 : 84,
      Math.min(safeWidth / 2 - (isMobile ? 6 : 10), safeHeight / 2 - (isMobile ? 4 : 8)),
    );
    if (study.pulseLayerEnabled) {
      outerRadius = Math.max(isMobile ? 88 : 78, outerRadius - (isMobile ? 22 : 26));
    }
    if (triangleReferenceFrame) {
      outerRadius *= liveThreeFour ? 1.15 : isMobile ? 1.025 : 1.03;
    }
    circleCenterY = triangleReferenceFrame
      ? topPadding + Math.max(0, safeHeight - outerRadius * 1.5) / 2 + outerRadius
      : topPadding + safeHeight / 2;
  }

  outerRadius *= options.radiusScale ?? 1;

  const innerFrameRadius = outerRadius;
  if (liveThreeFour) {
    // Keep the larger 3/4 frame together with its inner circle, slightly below center.
    circleCenterY -= outerRadius / 4;
    circleCenterY += isMobile ? 18 : 24;
    outerRadius *= 1.04;
  }

  const defaultInnerRadius = innerFrameRadius * (isMobile ? (showingTimeline ? 0.52 : 0.56) : 0.57);
  const referenceInradius = dupleReferenceFrame
    ? innerFrameRadius
    : innerFrameRadius * Math.cos(Math.PI / referenceSideCount);
  const containmentPadding = liveThreeFour ? (isMobile ? 14 : 18)
    : triangleReferenceFrame ? (isMobile ? 26 : 34) : isMobile ? 4 : 6;
  const innerRadius = Math.min(
    defaultInnerRadius,
    Math.max(32, referenceInradius - containmentPadding),
  ) * (liveThreeFour ? 0.94 : 1) * (triangleReferenceFrame ? 0.9 : 1)
    * (study.morph && !study.modulation ? 1.1 : 1);

  const baseMetrics = {
    circleCenterX,
    circleCenterY,
    outerRadius,
  };

  return {
    width,
    height,
    topPadding,
    bottomPadding,
    sidePadding,
    circleCenterX,
    circleCenterY,
    outerRadius,
    innerRadius,
    totalDisplaySteps,
    stepsPerBar: getReferenceStepsPerBar(study.reference),
    referenceVertices: getReferencePolygonVertices(study, baseMetrics),
    referencePerimeterPoints: getReferencePerimeterPoints(study, baseMetrics),
    timelineRect,
  };
}

export function getRiffLaneCellAt(
  study: RiffCycleStudy,
  metrics: RiffCycleCanvasMetrics,
  x: number,
  y: number,
): { displayStep: number; stepIndex: number } | null {
  const timeline = metrics.timelineRect;
  if (!timeline) {
    return null;
  }

  if (
    x < timeline.x ||
    x > timeline.x + timeline.width ||
    y < timeline.bottomLaneY ||
    y > timeline.bottomLaneY + timeline.laneHeight
  ) {
    return null;
  }

  const displayStep = Math.max(
    timeline.visibleStartStep,
    Math.min(
      timeline.visibleStartStep + timeline.visibleStepCount - 1,
      timeline.visibleStartStep + Math.floor((x - timeline.x) / timeline.stepWidth),
    ),
  );

  return {
    displayStep,
    stepIndex: getRiffStepIndexAtReferenceStep(study, displayStep),
  };
}

export function findRiffCycleHit(
  study: RiffCycleStudy,
  metrics: RiffCycleCanvasMetrics,
  x: number,
  y: number,
): RiffCycleHitResult | null {
  const laneHit = getRiffLaneCellAt(study, metrics, x, y);
  if (laneHit) {
    return {
      target: 'riff-step',
      stepIndex: laneHit.stepIndex,
      displayStep: laneHit.displayStep,
    };
  }

  const points = getRiffPhrasePoints(
    study,
    metrics.circleCenterX,
    metrics.circleCenterY,
    metrics.innerRadius,
  );

  for (const point of points) {
    const distance = Math.hypot(x - point.x, y - point.y);
    if (distance <= 20) {
      return {
        target: 'riff-step',
        stepIndex: point.index,
        displayStep: null,
      };
    }
  }

  const distanceToCenter = Math.hypot(x - metrics.circleCenterX, y - metrics.circleCenterY);
  if (Math.abs(distanceToCenter - metrics.innerRadius) <= 18) {
    return {
      target: 'riff-ring',
      stepIndex: null,
      displayStep: null,
    };
  }

  return null;
}
