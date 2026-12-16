import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const CanvasEditors = createContext<React.Dispatch<React.SetStateAction<number>> | null>(null);

export function useCanvasEditorScroll(active: boolean) {
  const setCount = useContext(CanvasEditors);
  useLayoutEffect(() => {
    if (!active || !setCount) return;
    setCount(count => count + 1);
    return () => setCount(count => count - 1);
  }, [active, setCount]);
}

/** Reserve the opening viewport for the canvas and its transport; Edit stays below. */
export default function MobileOpeningLayout({ children, editOpen, guided }: { children: ReactNode; editOpen: boolean; guided: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const stage = root?.querySelector<HTMLElement>('[data-opening-stage]');
    const playback = root?.querySelector<HTMLElement>('[data-opening-playback]');
    if (!root || !stage || !playback) return;
    const measure = () => {
      const stageRect = stage.getBoundingClientRect();
      const playbackRect = playback.getBoundingClientRect();
      const topInset = stageRect.top - root.getBoundingClientRect().top;
      const reserved = Math.ceil(topInset + playbackRect.bottom - stageRect.bottom + 16);
      const value = `${reserved}px`;
      if (root.style.getPropertyValue('--opening-controls-height') !== value) {
        root.style.setProperty('--opening-controls-height', value);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(playback);
    observer.observe(root);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const [canvasEditors, setCanvasEditors] = useState(0);
  const editor = canvasEditors > 0 ? 'canvas' : editOpen ? 'inline' : null;
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || guided) return;
    const position = () => {
      let top = editor ? root.scrollHeight - root.clientHeight : 0;
      if (editor === 'inline') {
        // Keep the collapse control reachable even when the editor exceeds a screen.
        const panel = root.querySelector<HTMLElement>('[data-opening-edit]');
        if (panel) top = Math.min(top, panel.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 8);
      }
      root.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    };
    position();
    // Recheck after the stage measurement and any open/close focus changes.
    const frame = requestAnimationFrame(position);
    return () => cancelAnimationFrame(frame);
  }, [editor, guided]);

  return <CanvasEditors.Provider value={setCanvasEditors}><div ref={rootRef} data-mobile-opening className={`${guided ? 'min-h-[100svh]' : 'h-[100dvh] overscroll-y-contain'} overflow-y-auto bg-[#111116] pt-2 pb-7 select-none`}>{children}</div></CanvasEditors.Provider>;
}
