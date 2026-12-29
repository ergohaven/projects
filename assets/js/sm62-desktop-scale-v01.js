/* One native CSS-pixel design domain; no iframe, zoom or transformed scroll. */
(() => {
  'use strict';
  const root=document.documentElement;
  const nativePhone=matchMedia('(max-width:980px) and (pointer:coarse)');
  let raf=0;
  const update=()=>{
    raf=0;
    if(nativePhone.matches){root.removeAttribute('data-sm62-desktop');return;}
    // Width owns the desktop composition. Fitting the entire design canvas
    // to browser height creates side gutters on ordinary short/wide windows.
    const scale=root.clientWidth/2545;
    root.dataset.sm62Desktop='true';
    root.style.setProperty('--sm-ds',String(scale));
    root.style.setProperty('--sm-desktop-u',`${16*scale}px`);
    root.style.setProperty('--sm-design-w',`${2545*scale}px`);
    root.style.setProperty('--sm-design-h',`${1440*scale}px`);
    window.sm62DesktopScale=scale;
  };
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(update)};
  update();addEventListener('DOMContentLoaded',update,{once:true});addEventListener('resize',schedule,{passive:true});nativePhone.addEventListener('change',schedule);
})();
