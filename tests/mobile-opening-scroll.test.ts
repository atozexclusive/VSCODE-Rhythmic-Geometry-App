import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resetMobileOpeningScroll} from '../src/lib/mobileOpeningScroll.ts';
test('closing resets nested page owners after removal, without moving a new editor',()=>{
 const frames:Array<()=>void>=[];
 const outer={scrollTop:120,parentElement:null};
 const opening={scrollTop:300,parentElement:outer};
 let open=false,page=150;
 const old={window:globalThis.window,document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame};
 Object.assign(globalThis,{requestAnimationFrame:(fn:()=>void)=>frames.push(fn),window:{matchMedia:()=>({matches:true}),scrollTo:()=>{page=0;}},document:{querySelector:(selector:string)=>selector.includes('data-mobile-mode-editor')?open:opening,scrollingElement:{scrollTo:()=>{page=0;}}}});
 try {
  resetMobileOpeningScroll();
  assert.equal(opening.scrollTop,300);
  frames.shift()!();
  assert.equal(opening.scrollTop,0);assert.equal(outer.scrollTop,0);assert.equal(page,0);
  frames.shift()!();
  opening.scrollTop=100;open=true;
  resetMobileOpeningScroll();frames.shift()!();frames.shift()!();
  assert.equal(opening.scrollTop,100);
 } finally {Object.assign(globalThis,old);}
});
