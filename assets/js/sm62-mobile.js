/* Native mobile enhancements only. Existing nodes and player owners survive zoom. */
(() => {
  'use strict';
  const mobile = matchMedia('(max-width:980px) and (pointer:coarse)');
  const story = document.querySelector('.sm62-story');
  if (!story) return;
  const ru = document.documentElement.lang.startsWith('ru');
  let initialized = false;
  const monitorContour=story.querySelector('.sm62-scenarios__chrome path'),desktopContour=monitorContour?.getAttribute('d');
  let photoDialog, screensDialog, layoutDialog;
  const headingCopies = [], bodyCopies = [], moved = [], softBreaks = [];
  const glue = new RegExp(`(^|[^\\p{L}\\p{N}_])(${ru ? 'в|во|с|со|к|ко|у|о|об|от|до|из|за|на|по|при|для|без|и|а|но|не|или' : 'a|an|the|in|on|at|to|of|for|by|with|and|or'})[ \\t]+(?=\\S)`, 'giu');
  function naturalCopy(text) {
    text = text.replaceAll('\u00a0', ' ');
    let previous;
    do { previous = text; text = text.replace(glue, '$1$2\u00a0'); } while (previous !== text);
    return text;
  }
  function mobileReadingCopy(text) {
    return naturalCopy(text.replace(/\s+/g,' ').trim())
      .replace(/Gateron\s+KS-33\s+3\.0|(?:линейные|тактильные)\s+(?:Red|Brown)/giu,label=>label.replace(/\s+/g,'\u00a0'));
  }
  function makeButton(text, attribute) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sm62-mobile-only sm62-mobile-open';
    button.textContent = text;
    if (attribute) button.setAttribute(attribute, '');
    return button;
  }
  function createViewer(owner) {
    const dialog = document.createElement('dialog');
    dialog.className = 'sm62-mobile-dialog';
    const titleId = owner.id === 'displays' ? 'sm62-mobile-screens-title' : 'sm62-mobile-zoom-title';
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.innerHTML = `<header class="sm62-mobile-dialog__header"><h2 id="${titleId}"></h2><button type="button" data-mobile-zoom-close>${ru ? 'Закрыть' : 'Close'} ×</button></header>
      <div class="sm62-mobile-dialog__controls"><button type="button" data-mobile-zoom-minus aria-label="${ru ? 'Уменьшить' : 'Zoom out'}">−</button><output aria-live="polite"></output><button type="button" data-mobile-zoom-plus aria-label="${ru ? 'Увеличить' : 'Zoom in'}">+</button><button type="button" data-mobile-zoom-fit>${ru ? 'Целиком' : 'Fit'}</button></div>
      <p class="sm62-mobile-dialog__hint">${ru ? 'Перемещайте изображение пальцем, чтобы рассмотреть детали.' : 'Pan the image to inspect the details.'}</p><div class="sm62-mobile-dialog__viewport" tabindex="0"><div class="sm62-mobile-dialog__content"></div></div>`;
    owner.append(dialog);
    const viewport = dialog.querySelector('.sm62-mobile-dialog__viewport');
    const content = dialog.querySelector('.sm62-mobile-dialog__content');
    let zoom = 1, opener, overflowBefore, restore, kindNow = 'photo';
    const sides = document.createElement('div');sides.className='sm62-mobile-dialog__sides';sides.hidden=true;
    sides.innerHTML=`<button type="button" data-view-left>${ru?'← Левая':'← Left'}</button><button type="button" data-view-right>${ru?'Правая →':'Right →'}</button>`;
    viewport.before(sides);
    sides.querySelector('[data-view-left]').addEventListener('click',()=>viewport.scrollTo({left:0,top:0,behavior:'instant'}));
    sides.querySelector('[data-view-right]').addEventListener('click',()=>viewport.scrollTo({left:viewport.scrollWidth,top:0,behavior:'instant'}));
    const render = () => {
      content.style.width = `${zoom * 100}%`;
      if(kindNow==='screens')content.querySelectorAll('img.plate,img.foreground').forEach(image=>{image.sizes=Math.ceil(content.getBoundingClientRect().width)+'px';});
      dialog.querySelector('output').textContent = `${Math.round(zoom * 100)}%`;
      dialog.querySelector('[data-mobile-zoom-minus]').disabled = zoom <= 1;
      dialog.querySelector('[data-mobile-zoom-plus]').disabled = zoom >= 4;
    };
    const center = () => requestAnimationFrame(() => {
      viewport.scrollTo({left:kindNow==='screens'?0:Math.max(0,(viewport.scrollWidth - viewport.clientWidth)/2),top:kindNow==='screens'?0:Math.max(0,(viewport.scrollHeight - viewport.clientHeight)/2),behavior:'instant'});
    });
    dialog.querySelector('[data-mobile-zoom-close]').addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-mobile-zoom-minus]').addEventListener('click', () => { zoom = Math.max(1,zoom-.5);render(); });
    dialog.querySelector('[data-mobile-zoom-plus]').addEventListener('click', () => { zoom = Math.min(4,zoom+.5);render(); });
    dialog.querySelector('[data-mobile-zoom-fit]').addEventListener('click', () => { zoom=1;render();center(); });
    dialog.addEventListener('close', () => {
      restore?.(); restore = null;
      content.replaceChildren();
      document.body.style.overflow = overflowBefore;
      opener?.focus({preventScroll:true});
    });
    return {
      dialog, content,
      open({button,title,kind,nodes,scale=1,onClose,layer}) {
        if (!mobile.matches) return;
        opener=button;restore=onClose;zoom=scale;
        dialog.querySelector('h2').textContent=title;
        kindNow=kind;content.dataset.kind=kind;sides.hidden=kind!=='screens';
        if (layer) content.dataset.sm62SourceLayer=layer;else delete content.dataset.sm62SourceLayer;
        content.replaceChildren(...nodes);
        overflowBefore=document.body.style.overflow;
        document.body.style.overflow='hidden';
        dialog.showModal();render();center();
      }
    };
  }
  function ensurePhotoViewer() {
    if (!photoDialog) photoDialog=createViewer(document.body);
    return photoDialog;
  }
  function cloneVector(original, prefix) {
    const node=original.cloneNode(true), ids=new Map();
    node.querySelectorAll('[id]').forEach(element=>{const before=element.id;const after=prefix+before;ids.set(before,after);element.id=after;});
    node.querySelectorAll('*').forEach(element=>{
      for (const attr of [...element.attributes]) {
        let value=attr.value;
        ids.forEach((after,before)=>{value=value.replaceAll(`url(#${before})`,`url(#${after})`);if(value===`#${before}`)value=`#${after}`;});
        if(value!==attr.value)element.setAttribute(attr.name,value);
      }
    });
    return node;
  }
  function createLayoutViewer(button) {
    const dialog=document.createElement('dialog');
    dialog.className='sm62-mobile-layout-dialog';
    dialog.setAttribute('aria-labelledby','sm62-mobile-layer-title');
    dialog.innerHTML=`<div class="sm62-mobile-layout-dialog__frame">
      <header><span>${ru?'SM62 / Раскладка':'SM62 / Layout'}</span><button type="button" autofocus>${ru?'Закрыть':'Close'} <b aria-hidden="true">×</b></button></header>
      <h2 id="sm62-mobile-layer-title"></h2>
      <div class="sm62-mobile-layout-dialog__boards"></div>
      <footer hidden><span>${ru?'Назначено на слое':'Assigned on this layer'}</span><span>${ru?'Как на основном слое':'Same as on the base layer'}</span></footer>
    </div>`;
    document.body.append(dialog);
    const boards=dialog.querySelector('.sm62-mobile-layout-dialog__boards');
    const footer=dialog.querySelector('footer');
    let overflowBefore;
    dialog.querySelector('button').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      boards.replaceChildren();
      document.body.style.overflow=overflowBefore;
      if(mobile.matches)button.focus({preventScroll:true});
    });
    layoutDialog=dialog;
    return panel=>{
      if(!mobile.matches||dialog.open)return;
      dialog.querySelector('h2').textContent=panel.querySelector('h3').textContent;
      boards.dataset.sm62SourceLayer=panel.dataset.sm62SourceLayer;
      footer.hidden=panel.dataset.sm62SourceLayer!=='NAV';
      boards.replaceChildren(...[...panel.querySelectorAll('.sm62-layout__half')].map(svg=>{
        const side=svg.dataset.half;
        const board=document.createElement('section');
        const heading=document.createElement('h3');
        heading.textContent=side==='left'?(ru?'Левая половина':'Left half'):(ru?'Правая половина':'Right half');
        board.append(heading,cloneVector(svg,`sm62-view-${side}-`));
        return board;
      }));
      overflowBefore=document.body.style.overflow;
      dialog.showModal();
      document.body.style.overflow='hidden';
      dialog.scrollTop=0;
    };
  }
  function initialize() {
    if (initialized) return;
    initialized=true;
    story.querySelectorAll('h2').forEach(heading=>{
      if (!heading.children.length || heading.id==='folding-title' || heading.hasAttribute('data-sm62-title-lines')) return;
      const label=heading.getAttribute('aria-label') || [...heading.childNodes].map(n=>n.nodeName==='BR'?' ':n.textContent).join(' ');
      headingCopies.push({heading,children:[...heading.childNodes],text:document.createTextNode(naturalCopy(label.replace(/\s+/g,' ').trim()))});
    });
    story.querySelectorAll('#games .sm62-scenarios__mobile-copy,#switches .sm62-switch-copy-paragraph').forEach(element=>{
      const lines=[...element.querySelectorAll('.sm62-scenarios__copy-line,.sm62-switch-copy-line')];
      const copy=lines.length?lines.map(line=>line.textContent).join(' '):element.textContent;
      bodyCopies.push({element,children:[...element.childNodes],text:document.createTextNode(mobileReadingCopy(copy))});
    });
    story.querySelectorAll('#software .sm62-lead br').forEach(br=>softBreaks.push({br,space:document.createTextNode(' ')}));
    const layout=document.querySelector('#layout');
    if(layout){
      const button=makeButton(ru?'Рассмотреть раскладку ↗':'Inspect the layout ↗','data-sm62-mobile-layout-open');
      layout.querySelector('.sm62-layout__stage').append(button);
      let openLayout;
      button.addEventListener('click',()=>{
        const panel=layout.querySelector('.sm62-layout__panel:not([hidden])');
        if(panel)(openLayout??=createLayoutViewer(button))(panel);
      });
    }

  }
  function arrangePhotoChapters() {
    if(mobile.matches){
      for(const feature of story.querySelectorAll('#overview .sm62-feature')){
        const index=feature.querySelector('.sm62-feature__index'),heading=feature.querySelector('.sm62-feature__copy h3');
        if(index&&heading&&index.parentNode!==heading){
          const marker=document.createComment('mobile-feature-number');
          index.before(marker);moved.push({node:index,marker,wrapper:null});heading.prepend(index);
        }
      }
      const portable=story.querySelector('#folding.sm62-portability');
      const portableCopy=portable?.querySelector('.sm62-portability__copy');
      const portableHeading=portableCopy?.querySelector('#folding-title');
      const portableMedia=portable?.querySelector('.sm62-portability__media');
      if(portableHeading&&portableMedia){
        for(const node of [portableHeading,portableMedia]){
          const marker=document.createComment('mobile-portability-order');
          node.before(marker);moved.push({node,marker,wrapper:null});
          portable.insertBefore(node,portableCopy);
        }
      }
      for(const id of ['switches']){
        const section=document.getElementById(id),copy=section?.querySelector('.sm62-photo__copy'),heading=copy?.querySelector('h2'),media=section?.querySelector('.sm62-photo__media');
        if(!heading||!media)continue;
        const wrapper=document.createElement('header');wrapper.className='sm62-mobile-chapter-heading';
        media.before(wrapper);
        const nodes=[heading];const hint=copy.querySelector('.sm62-switch-hint');if(hint)nodes.push(hint);
        for(const node of nodes){const marker=document.createComment('mobile-reading-order');node.before(marker);moved.push({node,marker,wrapper});wrapper.append(node);}
      }
      const readout=story.querySelector('[data-layer-readout]'),construction=story.querySelector('.sm62-exploded'),constructionCopy=construction?.querySelector('.sm62-exploded__copy');
      if(readout&&constructionCopy){const marker=document.createComment('mobile-construction-readout');readout.before(marker);constructionCopy.before(readout);moved.push({node:readout,marker,wrapper:null});}
      const plates=story.querySelector('.sm62-folding__edge-plates'),bag=story.querySelector('.sm62-folding__media');
      if(plates&&bag){const marker=document.createComment('mobile-bag-captions');plates.before(marker);bag.before(plates);moved.push({node:plates,marker,wrapper:null});}
      const copy=story.querySelector('#games .sm62-scenarios__mobile-copy'),slot=story.querySelector('#games .sm62-scenarios__scene-slot');
      if(copy&&slot){const marker=document.createComment('mobile-scenario-copy');copy.before(marker);slot.after(copy);moved.push({node:copy,marker,wrapper:null});}
    }else{
      for(const entry of moved)entry.marker.replaceWith(entry.node);
      for(const entry of moved)entry.wrapper?.remove();
      moved.length=0;
    }
  }
  function apply() {

    if(mobile.matches)initialize();
    story.querySelectorAll('.sm62-mobile-only').forEach(element=>{element.hidden=!mobile.matches;});
    if(!mobile.matches){photoDialog?.dialog.close();screensDialog?.dialog.close();layoutDialog?.close();}
    headingCopies.forEach(({heading,children,text})=>heading.replaceChildren(...(mobile.matches?[text]:children)));
    bodyCopies.forEach(({element,children,text})=>element.replaceChildren(...(mobile.matches?[text]:children)));
    softBreaks.forEach(({br,space})=>{if(mobile.matches&&br.parentNode)br.replaceWith(space);else if(!mobile.matches&&space.parentNode)space.replaceWith(br);});
    arrangePhotoChapters();
    requestAnimationFrame(()=>dispatchEvent(new Event('resize')));
  }
  mobile.addEventListener('change',apply);
  apply();
})();
