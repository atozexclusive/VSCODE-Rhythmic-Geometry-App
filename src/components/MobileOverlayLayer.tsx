import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Avoid iOS fixed-layer paint/hit-test drift after the document scrolls. */
export default function MobileOverlayLayer({enabled,children,layer=50}:{enabled:boolean;children:ReactNode;layer?:number}) {
  const root=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!enabled)return;
    const viewport=window.visualViewport;
    const place=()=>{
      if(!root.current)return;
      const top=viewport?.pageTop ?? window.scrollY;
      const left=viewport?.pageLeft ?? window.scrollX;
      Object.assign(root.current.style,{top:`${top}px`,left:`${left}px`,width:`${viewport?.width ?? window.innerWidth}px`,height:`${viewport?.height ?? window.innerHeight}px`});
    };
    place();
    window.addEventListener('scroll',place,{passive:true});
    window.addEventListener('resize',place);
    viewport?.addEventListener('scroll',place,{passive:true});
    viewport?.addEventListener('resize',place);
    return()=>{
      window.removeEventListener('scroll',place);window.removeEventListener('resize',place);
      viewport?.removeEventListener('scroll',place);viewport?.removeEventListener('resize',place);
    };
  },[enabled]);
  if(!enabled)return <>{children}</>;
  return createPortal(<div ref={root} data-mobile-overlay-layer style={{position:'absolute',zIndex:layer,pointerEvents:'none'}}>{children}</div>,document.body);
}
