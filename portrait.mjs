// Only persist a small re-encoded raster thumbnail, never the original file.
async function thumbnail(file) {
    if(!/^image\/(png|jpeg|webp|gif)$/i.test(file.type) || file.size>12*1024*1024)
        throw Error('请选择不超过 12 MB 的 PNG、JPG、WebP 或 GIF 头像。');
    const url=URL.createObjectURL(file);
    try {
        const image=new Image();
        image.src=url;
        await image.decode();
        const {naturalWidth:w,naturalHeight:h}=image;
        const side=Math.min(w,h);
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=160;
        const g=canvas.getContext('2d');
        g.imageSmoothingQuality='high';
        g.fillStyle='#fff';g.fillRect(0,0,160,160);
        g.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,160,160);
        return canvas.toDataURL('image/jpeg',.83);
    } finally { URL.revokeObjectURL(url); }
}

export function setupPortrait(card,name,source,save,log){
    const box=document.createElement('div');
    box.className='nc-portrait';
    box.innerHTML='<button type="button" aria-label="选择头像"><span></span><i>＋</i></button><input hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif"><button type="button">移除头像</button>';
    const [choose,clear]=box.querySelectorAll('button'),file=box.querySelector('input'),face=box.querySelector('span');
    const initials=()=>{if(!card.dataset.portrait)face.textContent=Array.from(name.value.trim())[0] || '♪';};
    function render(data){
        const valid=typeof data==='string' && data.length<100000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(data);
        card.dataset.portrait=valid?data:'';
        clear.hidden=!valid;
        if(valid){
            const img=new Image();img.alt='角色头像';img.src=data;face.replaceChildren(img);
        }else initials();
    }
    name.addEventListener('input',initials);
    choose.onclick=()=>file.click();
    clear.onclick=()=>{render('');save();};
    file.onchange=async()=>{
        const picked=file.files?.[0];file.value='';
        if(!picked)return;
        choose.disabled=clear.disabled=true;
        try{
            const data=await thumbnail(picked);
            if(card.isConnected){render(data);save();}
        }catch(e){log('ERROR',e.message || '读取头像失败');}
        finally{choose.disabled=clear.disabled=false;}
    };
    render(source);card.append(box);
}
