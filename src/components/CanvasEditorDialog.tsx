import MobileOverlayLayer from './MobileOverlayLayer';
import { useIsMobile } from '../hooks/use-mobile';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import './CanvasEditorDialog.css';

const CloseCanvasEditorContext = createContext<(() => void) | null>(null);
export const useCanvasEditorClose = () => useContext(CloseCanvasEditorContext);

/** The shared opening, placement and focus behavior for canvas editors. */
export default function CanvasEditorDialog({ title, color, colorControl, headerActions, onClose, children, embedded = false, guideMode = false, mobileCompact = false }: {
  mobileCompact?: boolean;
  guideMode?: boolean; embedded?: boolean;
  title: string; color: string; colorControl?: ReactNode; headerActions?: ReactNode;
  onClose: () => void; children: ReactNode;
}) {
  const isMobile = useIsMobile();
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (embedded || !mobileCompact || guideMode || !isMobile || title !== 'Modulate') return;
    const dialog = dialogRef.current;
    const mainEditor = dialog?.querySelector<HTMLElement>('[aria-label="Modulate editor"] > fieldset:first-child');
    if (!dialog || !mainEditor) return;
    // Fit the initial sheet to the main editor; the remaining sections scroll below it.
    const fitMainEditor = () => {
      const padding = parseFloat(getComputedStyle(dialog).paddingBottom) || 0;
      const height = mainEditor.getBoundingClientRect().bottom - dialog.getBoundingClientRect().top + dialog.scrollTop + padding;
      dialog.style.maxHeight = `${Math.min(height, (window.visualViewport?.height ?? window.innerHeight) - 24)}px`;
    };
    fitMainEditor();
    const observer = new ResizeObserver(fitMainEditor);
    observer.observe(mainEditor);
    window.addEventListener('resize', fitMainEditor);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fitMainEditor);
      dialog.style.removeProperty('max-height');
    };
  }, [embedded, mobileCompact, guideMode, isMobile, title]);
  useEffect(() => {
    if (embedded) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });
    return () => { if (previous?.isConnected && !window.matchMedia('(max-width: 767px)').matches) previous.focus({ preventScroll: true }); };
  }, [embedded]);
  useEffect(() => {
    if (embedded || !mobileCompact || guideMode || !window.matchMedia('(max-width: 767px)').matches) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [embedded, mobileCompact, guideMode]);
  return <MobileOverlayLayer enabled={!embedded && mobileCompact && isMobile} layer={150}><CloseCanvasEditorContext.Provider value={onClose}>
    <div data-canvas-editor-backdrop={embedded ? undefined : true} data-mobile-mode-editor={!embedded && mobileCompact ? true : undefined} className={embedded ? undefined : "fixed inset-0 z-[150] flex items-end justify-end bg-black/10 p-3 pb-24 sm:p-6"} onPointerDown={event => { if (!embedded && event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} data-canvas-editor-dialog={embedded ? undefined : true} data-canvas-editor-inline={embedded ? true : undefined} data-guide={embedded ? undefined : "canvas-editor-dialog"} tabIndex={embedded ? undefined : -1} role={embedded ? "region" : "dialog"} aria-modal={embedded ? undefined : !guideMode} aria-label={title}
        style={embedded ? undefined : { borderColor: `${color}30`, boxShadow: `0 0 0 1px ${color}0b inset, 0 20px 60px #0007` }}
        className={embedded ? "w-full outline-none" : "w-full max-w-[420px] max-h-[70dvh] overflow-y-auto rounded-[24px] border bg-[#111116]/95 p-4 shadow-2xl outline-none backdrop-blur-xl"}
        onKeyDown={event => {
          if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
          if (event.key === 'Tab' && !guideMode && !embedded) {
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')).filter(node => !node.closest('[inert]') && node.getClientRects().length);
            const first = controls[0], last = controls[controls.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
          }
        }}>
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <span className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[.18em] text-white/65"><span className="h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}66` }} />{title}</span>
          <div className="flex items-center gap-2">{headerActions}<span data-guide={colorControl ? "canvas-editor-color" : undefined}>{colorControl}</span><button type="button" aria-label={`Close ${title.toLowerCase()}`} className="rounded-lg p-2 text-white/50 hover:bg-white/5" onClick={onClose}><X size={16} /></button></div>
        </div>
        {children}
      </div>
    </div>
  </CloseCanvasEditorContext.Provider></MobileOverlayLayer>;
}
