// Use visual viewport bounds when a keyboard or pinch zoom reduces the visible area.
export function draggable(node, handle, key) {
    let start, point, suppress=false;
    try { point=JSON.parse(localStorage.getItem(key)); } catch {}
    function position(x,y) {
        const v=window.visualViewport;
        const l=v?.offsetLeft||0, t=v?.offsetTop||0;
        const dx=Math.max(0,(v?.width||innerWidth)-node.offsetWidth-12);
        const dy=Math.max(0,(v?.height||innerHeight)-node.offsetHeight-12);
        const clamp=(n,max)=>Math.max(0,Math.min(max,n));
        const a=clamp(x==null?point.x*dx:x-l-6,dx);
        const b=clamp(y==null?point.y*dy:y-t-6,dy);
        if(x!=null) point={x:dx?a/dx:0.5,y:dy?b/dy:0.5};
        Object.assign(node.style,{position:'fixed',inset:'auto',margin:'0',left:l+6+a+'px',top:t+6+b+'px'});
    }
    const restore=()=>{
        if(!start && node.getClientRects().length && Number.isFinite(point?.x) && Number.isFinite(point?.y)) position();
    };
    handle.style.touchAction='none';
    handle.style.userSelect='none';
    handle.style.cursor='grab';
    if(handle===node)handle.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
    handle.addEventListener('pointerdown',e=>{
        if(!e.isPrimary || e.button!==0 || (handle!==node && e.target.closest('button,input,select')))return;
        suppress=false;
        const box=node.getBoundingClientRect();
        start={id:e.pointerId,x:e.clientX,y:e.clientY,left:box.left,top:box.top};
        handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove',e=>{
        if(e.pointerId!==start?.id)return;
        const x=e.clientX-start.x,y=e.clientY-start.y;
        if(!suppress && Math.hypot(x,y)<6)return;
        suppress=true;
        position(start.left+x,start.top+y);
    });
    function finish(e) {
        if(e.pointerId!==start?.id)return;
        start=null;
        if(!suppress && e.type==='pointerup' && e.pointerType==='touch' && handle===node){
            suppress=true;
            node.click();
            return;
        }
        if(suppress)try { localStorage.setItem(key,JSON.stringify(point)); } catch {}
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,finish);
    handle.addEventListener('click',e=>{
        if(suppress && e.detail){ e.preventDefault(); e.stopImmediatePropagation(); suppress=false; }
    },true);
    window.addEventListener('resize',restore);
    window.visualViewport?.addEventListener('resize',restore);
    window.visualViewport?.addEventListener('scroll',restore);
    if(window.ResizeObserver)new ResizeObserver(restore).observe(node);
    restore();
    return restore;
}
