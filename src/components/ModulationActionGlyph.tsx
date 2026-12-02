/** Shared geometry for the three listening/tempo actions. */
export default function ModulationActionGlyph({ action, size = 20 }: { action: 'overlap' | 'imply' | 'adopt'; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    {action === 'overlap' ? <>
      <path d="M9 3 2 17h14Z" opacity=".65"/>
      <path d="m16 5 6 8-6 8-6-8Z"/>
    </> : action === 'imply' ? <>
      <path d="M12 2 2 21h20Z" opacity=".28"/>
      <path d="m12 8 5 6-5 6-5-6Z"/>
      <circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none"/>
    </> : <>
      <circle cx="12" cy="12" r="9" opacity=".5"/>
      <path d="M12 16V4m-4 4 4-4 4 4"/>
      <circle cx="12" cy="3" r="1.7" fill="currentColor" stroke="none"/>
    </>}
  </svg>;
}
