import { draggable } from './drag.mjs';
import { ENGINES } from './core.mjs';
import { icon,moon,eye,edgeEyes,themes } from './art.mjs';

const tabs=[
    ['plug','连接','连接设置'],['person','角色库','角色库'],['book','世界书','语言与世界书'],
    ['time','进度','合成进度与日志'],['sliders','其他','其他杂项']
];

export function installPanel({root,settings,$,stopAll,attachVoicePicker,bindRole,chatSpeakers,log,save}){
    const launcher=document.createElement('button');
    launcher.id='fish-launch';launcher.type='button';
    launcher.title='打开 Fish 对话音声 · 按住拖动';
    launcher.setAttribute('aria-label','打开 Fish 对话音声');
    launcher.innerHTML=moon+eye;
    const panel=document.createElement('dialog');
    panel.id='fish-sheet';panel.setAttribute('aria-label','Fish 对话音声');
    panel.innerHTML=`
        <header><strong>Fish 对话音声</strong>
            <button type="button" data-theme-toggle aria-label="选择主题" aria-expanded="false">${icon('stars')}</button>
            <button type="button" data-close aria-label="关闭">${icon('close')}</button>
        </header>
        <div class="nc-title"><b></b><span>v2.0.1</span></div>
        <div class="nc-chooser" hidden></div>
        <div class="nc-main"></div>
        <nav aria-label="功能导航">${tabs.map(([glyph,label,title])=>'<button type="button" aria-label="'+title+'">'+icon(glyph)+'<span>'+label+'</span></button>').join('')}</nav>`;
    const edges=edgeEyes();
    panel.append(edgeEyes());
    document.body.append(launcher,panel,edges);
    const q=sel=>panel.querySelector(sel);
    const entry=document.createElement('button');
    entry.type='button';entry.className='menu_button';entry.textContent='打开 Fish 对话音声';
    root.before(entry);
    const drawer=root.querySelector('.inline-drawer-content');
    const [connect,book,roles,library,presets,progress,logs]=drawer.querySelectorAll(':scope > details');
    const pages=tabs.map((_,i)=>{
        const page=document.createElement('div');page.className='nc-page';page.dataset.page=i;return page;
    });
    const group=(title,open=false)=>{
        const box=document.createElement('details');box.open=open;
        const summary=document.createElement('summary');summary.textContent=title;box.append(summary);return box;
    };
    const engine=group('语音引擎',true), route=group('网络方式');
    const model=$('model'),direct=$('direct-fetch').parentElement;
    route.append(direct,direct.nextElementSibling);
    const choose=document.createElement('select');
    choose.setAttribute('aria-label','选择模型');
    for(const key of ENGINES)choose.add(new Option(key,key));
    choose.add(new Option('自定义模型',''));
    choose.value=ENGINES.includes(settings.model)?settings.model:'';
    const custom=model.parentElement;custom.firstChild.textContent='模型名称';custom.hidden=!!choose.value;
    choose.onchange=()=>{
        custom.hidden=!!choose.value;
        if(choose.value){model.value=choose.value;model.dispatchEvent(new Event('input',{bubbles:true}));}
        else model.focus();
    };
    engine.append(choose,custom);
    connect.querySelector('summary').textContent='连接与密钥';
    $('key-save').textContent='保存密钥';
    connect.open=!$('key').value;
    const indicator=document.createElement('div');
    indicator.className='nc-band';
    const status=$('status');
    indicator.innerHTML='<b>Fish Audio</b><span></span>';
    const keyStatus=()=>{indicator.lastChild.textContent=$('key').value.trim()?'已填入密钥':'待配置密钥';};
    $('key').addEventListener('input',keyStatus);keyStatus();
    pages[0].append(indicator,connect,engine,route);

    const quick=group('添加或更新角色',!Object.keys(settings.voices).length);
    quick.insertAdjacentHTML('beforeend','<label>角色名<input data-role list="fish-speakers" placeholder="输入名字或从当前聊天选择"></label><datalist id="fish-speakers"></datalist><label>角色音色<input data-voice placeholder="填写 ID 或从音色库选择"></label><button data-bind>保存角色</button><small>仅已绑定音色的角色可手动生成。保存后点角色头像即可更换。</small>');
    const role=quick.querySelector('[data-role]'),voice=quick.querySelector('[data-voice]');
    attachVoicePicker(voice);
    const listNames=()=>{
        const names=new Set([...chatSpeakers(),...Object.keys(settings.voices)]);
        quick.querySelector('datalist').replaceChildren(...[...names].map(name=>new Option(name,name)));
    };
    role.oninput=()=>{
        const v=Object.hasOwn(settings.voices,role.value.trim())?settings.voices[role.value.trim()]:null;
        voice.value=typeof v==='string'?v:v?.default||'';
    };
    quick.querySelector('[data-bind]').onclick=()=>{
        try{
            bindRole(role.value.trim(),voice.value.trim());listNames();
            role.value=voice.value='';quick.open=false;roles.open=true;
        }catch(e){log('ERROR',e.message);}
    };
    const block=group('屏蔽角色');
    const toggle=$('block-enabled').parentElement, names=$('block-names').parentElement;
    block.append(toggle,names,names.nextElementSibling);
    const count=()=>{roles.querySelector('summary').textContent='我的角色 · '+$('voices').children.length;};
    new MutationObserver(count).observe($('voices'),{childList:true});count();
    $('add').textContent='＋ 新角色';
    presets.open=library.open=false;
    pages[1].append(quick,roles,library,presets);
    const lang=group('配音模式',true);
    $('language').parentElement.firstChild.textContent='输出语言';
    const actions=$('apply-language').parentElement, note=actions.nextElementSibling;
    lang.append($('language').parentElement,$('apply-language'),note);
    book.querySelector('summary').textContent='世界书与正则';
    const compatibility=group('对白识别');
    compatibility.append($('fallback').parentElement);
    pages[2].append(lang,book,compatibility);
    const manual=group('手动生成',true);
    const button=$('latest');button.textContent='生成指定回复';
    const latest=document.createElement('button');latest.textContent='生成最新回复';
    latest.dataset.action='latest';latest.onclick=()=>{$('message').value='';button.click();};
    const stop=document.createElement('button');stop.textContent='停止全部';stop.onclick=stopAll;
    manual.append(latest,stop,$('message').parentElement,button.parentElement);
    progress.querySelector('summary').textContent='合成进度与音频库';progress.open=true;
    pages[3].append(manual,progress,logs);

    const audition=group('音色 ID 试听',true);
    audition.insertAdjacentHTML('beforeend', `
        <label>音色 ID<input id="fa-audition-id" type="text" placeholder="输入或粘贴音色 ID" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
        <button type="button" id="fa-audition">试听</button>
        <small>使用当前语言和试听文字，无需绑定角色。</small>`);
    const appearance=group('外观主题',true);
    const motion=document.createElement('label');motion.className='checkbox_label';
    motion.innerHTML='眼球动效<input type="checkbox" aria-label="眼球动效">';
    const animate=motion.querySelector('input');
    animate.checked=settings.eyeMotion ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const palette=q('.nc-chooser'),themeButton=q('[data-theme-toggle]');
    function togglePalette(open){
        palette.hidden=!open;
        themeButton.setAttribute('aria-expanded',String(open));
    }
    const swatches=()=>{
        const box=document.createElement('div');box.className='nc-swatches';
        for(const [id,label,color] of themes){
            const chip=document.createElement('button');chip.type='button';chip.dataset.choice=id;
            chip.innerHTML='<i style="background:'+color+'"></i>'+label+icon('tick');
            chip.onclick=()=>{settings.theme=id;applyTheme();save();togglePalette(false);};
            box.append(chip);
        }
        return box;
    };
    palette.append(swatches());
    appearance.append(swatches(),motion);
    pages[4].append(audition,appearance,block);
    const about=group('使用说明');
    about.insertAdjacentHTML('beforeend','<p>拖动月亮或标题栏可移动位置。点击右上角星光图标可随时切换主题。</p><p>角色绑定后，第一次点生成，第二次点播放。插图和旁白变动不影响已保存的台词。</p><p>头像保存在账户设置，也会包含在导出的角色预设中。</p>');
    pages[4].append(about);

    // Keep one set of bound controls and one source of configuration.
    root.replaceChildren(...pages,status);q('.nc-main').append(root);
    function applyTheme(){
        const id=themes.some(t=>t[0]===settings.theme)?settings.theme:'mizuki';
        for(const el of [panel,launcher,edges]){
            el.dataset.skin=id;el.dataset.motion=animate.checked?'on':'off';
        }
        for(const chip of panel.querySelectorAll('[data-choice]'))
            chip.setAttribute('aria-pressed',String(chip.dataset.choice===id));
        motion.hidden=id!=='bake';
    }
    animate.onchange=()=>{settings.eyeMotion=animate.checked;applyTheme();save();};
    themeButton.onclick=()=>togglePalette(palette.hidden);
    panel.addEventListener('click',e=>{
        if(!palette.hidden && !palette.contains(e.target) && !themeButton.contains(e.target))togglePalette(false);
    });
    panel.addEventListener('cancel',e=>{if(!palette.hidden){e.preventDefault();togglePalette(false);}});
    const buttons=[...panel.querySelectorAll('nav button')];
    let current=0;
    function select(i){
        current=i;
        q('.nc-title b').textContent=tabs[i][2];
        pages.forEach((p,j)=>{p.hidden=i!==j;buttons[j].setAttribute('aria-current',i===j?'page':'false');});
        if(i===1)listNames();
        q('.nc-main').scrollTop=0;
        togglePalette(false);
    }
    buttons.forEach((btn,i)=>btn.onclick=()=>select(i));
    draggable(launcher,launcher,'fish-launch-position');
    const restore=draggable(panel,q('header'),'fish-panel-position');
    launcher.onclick=entry.onclick=()=>{if(panel.open)return;select(current);panel.showModal();panel.focus({preventScroll:true});restore();};
    const close=q('[data-close]');
    close.onclick=()=>panel.close();
    close.addEventListener('touchend',e=>{
        if(e.cancelable)e.preventDefault();
        const p=e.changedTouches[0];
        if(p && close.contains(document.elementFromPoint(p.clientX,p.clientY)))panel.close();
    },{passive:false});
    panel.onclose=()=>togglePalette(false);
    applyTheme();select(0);
}
