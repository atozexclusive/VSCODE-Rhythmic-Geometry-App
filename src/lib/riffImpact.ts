const TAU = Math.PI * 2;

export const REFERENCE_BEAT_FLASH_DURATION = 280;
export const RIFF_HIT_DURATION = 220;
export const RIFF_ACCENT_DURATION = 320;
export const riffAttackDuration = (accented: boolean) => accented ? RIFF_ACCENT_DURATION : RIFF_HIT_DURATION;
export const impactRemaining = (ageMs: number, durationMs: number) => ageMs >= 0 ? Math.max(0, Math.min(1, 1 - ageMs / durationMs)) : 0;

export function getVoiceImpactIntensity(remaining: number): number {
  const clampedRemaining = Math.max(0, Math.min(1, remaining));
  const progress = 1 - clampedRemaining;
  const attackProgress = Math.min(1, progress / 0.16);
  const easedAttack = attackProgress * attackProgress * (3 - 2 * attackProgress);
  const easedRelease = clampedRemaining * clampedRemaining * (3 - 2 * clampedRemaining);
  return easedAttack * easedRelease;
}

export function drawVoiceImpactBloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  remaining: number,
  scale: number,
  color: string,
  intensityOverride?: number,
): void {
  if (remaining <= 0) return;
  const intensity = intensityOverride ?? getVoiceImpactIntensity(remaining);
  if (intensity <= 0) return;
  const expansion = 1 - remaining;
  ctx.save();
  ctx.globalAlpha = Math.min(0.58, intensity * 0.62);
  ctx.strokeStyle = color;
  ctx.lineWidth = (1 + intensity * 1.05) * scale;
  ctx.shadowBlur = (8 + intensity * 13) * scale;
  ctx.shadowColor = color;
  ctx.beginPath();
  ctx.arc(x, y, (8 + expansion * 14) * scale, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = intensity * 0.1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, (7 + expansion * 9) * scale, 0, TAU);
  ctx.fill();
  ctx.restore();
}

