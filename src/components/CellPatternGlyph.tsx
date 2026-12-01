/** A miniature of the cell's actual hit geometry, including rests and accents. */
export default function CellPatternGlyph({ steps, accents }: { steps: readonly boolean[]; accents: readonly boolean[] }) {
  const points = steps.map((active,index) => {
    const angle = index / steps.length * Math.PI * 2 - Math.PI / 2;
    return { x: 20 + Math.cos(angle)*14, y: 20 + Math.sin(angle)*14, active, accented: accents[index] };
  });
  const hits = points.filter(p => p.active);
  return <svg viewBox="0 0 40 40" width="38" height="38" fill="none" aria-hidden="true" className="cell-pattern-glyph">
    <circle cx="20" cy="20" r="14" stroke="currentColor" opacity=".18" />
    {hits.length > 1 ? <polygon points={hits.map(p => `${p.x},${p.y}`).join(' ')} stroke="currentColor" strokeWidth="1.2" fill="currentColor" fillOpacity=".06" /> : null}
    {points.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r={p.active ? p.accented ? 2.3 : 1.7 : 1} fill="currentColor" opacity={p.active ? 1 : .22} />)}
  </svg>;
}
