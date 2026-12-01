type Point = { x: number; y: number };

/** Hit the drawn shape, with a small allowance for fingers on its strokes. */
export function hitsRiffShape(points: readonly Point[], x: number, y: number, includeInterior = true, tolerance = 10): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j], b = points[i];
    const dx = b.x-a.x, dy = b.y-a.y;
    const lengthSquared = dx*dx+dy*dy;
    const t = lengthSquared ? Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/lengthSquared)) : 0;
    if (Math.hypot(x-(a.x+t*dx),y-(a.y+t*dy)) <= tolerance) return true;
    if ((a.y>y)!==(b.y>y) && x < (b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return includeInterior && points.length > 2 && inside;
}
