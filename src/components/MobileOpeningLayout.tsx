import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Reserve the opening viewport for the canvas and its transport; Edit stays below. */
export default function MobileOpeningLayout({ children }: { children: ReactNode }) {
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
    // Each mode opens at its own top, rather than inheriting the previous
    // mode's scroll position or the browser's canvas scroll anchor.
    root.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    // This element can own scrolling on iOS even when window.scrollY is zero.
    // Observe the real dialog lifecycle, after React removes the closing portal.
    let editorWasOpen=Boolean(document.querySelector('[data-mobile-mode-editor="true"]'));
    let restoreFrame=0;
    const restoreTop=()=>{
      cancelAnimationFrame(restoreFrame);
      const until=performance.now()+350;
      const restore=()=>{
        if(document.querySelector('[data-mobile-mode-editor="true"]'))return;
        root.scrollTop=0;
        document.documentElement.scrollTop=0;
        document.body.scrollTop=0;
        root.scrollIntoView({block:'start',behavior:'instant'});
        window.scrollTo({top:0,left:0,behavior:'instant'});
        if(performance.now()<until)restoreFrame=requestAnimationFrame(restore);
      };
      restoreFrame=requestAnimationFrame(restore);
    };
    const dialogs=new MutationObserver(()=>{
      const open=Boolean(document.querySelector('[data-mobile-mode-editor="true"]'));
      if(editorWasOpen && !open)restoreTop();
      editorWasOpen=open;
    });
    dialogs.observe(document.body,{childList:true,subtree:true});
    const observer = new ResizeObserver(measure);
    observer.observe(playback);
    observer.observe(root);
    window.addEventListener('resize', measure);
    return () => { dialogs.disconnect();cancelAnimationFrame(restoreFrame);observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return <div ref={rootRef} data-mobile-opening className="min-h-[100svh] overflow-y-auto bg-[#111116] pt-2 pb-7 select-none">{children}</div>;
}
