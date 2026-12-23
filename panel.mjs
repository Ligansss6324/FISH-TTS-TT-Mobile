import { draggable } from './drag.mjs';
import { ENGINES } from './core.mjs';

export function installPanel({root,settings,$,stopAll,attachVoicePicker}) {
    const launcher=document.createElement('button');
    launcher.id='fish-launch'; launcher.type='button';
    launcher.textContent='♫ Fish'; launcher.title='轻点打开 Fish，拖动可移位';
    const panel=document.createElement('dialog');
    panel.id='fish-sheet';
    panel.setAttribute('aria-label','Fish 对话音声');
    panel.innerHTML=`
    <header><strong>⠿　Fish 对话音声 1.8.1</strong><button type="button" aria-label="关闭">✕</button></header>
    <main>
      <section><small>语音引擎</small><select data-engine aria-label="语音引擎"></select>
        <label>默认音色<input data-voice placeholder="音色 ID 或从音色库选择"></label>
        <div class="fish-pair"><button data-action="preview-default">试听音色</button><button data-stop>停止全部</button></div>
      </section>
      <section>
        <label><input type="checkbox" data-sync="fallback"> 美化正文无标记时读取引号对白</label>
        <label><input type="checkbox" data-sync="auto"> 新回复自动生成</label>
        <label><input type="checkbox" data-sync="direct-fetch"> 前端直连（关闭用酒馆代理）</label>
        <button data-action="latest">生成最新回复</button>
        <output></output>
      </section>
      <details data-config><summary>连接与密钥</summary>
        <label>服务地址<input data-sync="base"></label>
        <label>API Key<input data-sync="key" type="password" autocomplete="off"></label>
        <button data-action="key-save">保存密钥到账户</button>
        <small>留空保存可清除，账户备份可能包含密钥。</small>
      </details>
      <details data-more><summary>全部设置 · 角色、语言与音色库</summary></details>
    </main>`;
    document.body.append(launcher,panel);
    const q=sel=>panel.querySelector(sel);
    const model=q('[data-engine]'), voice=q('[data-voice]');
    const sync=(id,value,check=false)=>{
        $(id)[check?'checked':'value']=value;
        $(id).dispatchEvent(new Event(check?'change':'input',{bubbles:true}));
    };
    attachVoicePicker(voice);
    voice.oninput=()=>sync('default',voice.value);
    model.onchange=()=>sync('model',model.value);
    for(const el of panel.querySelectorAll('[data-sync]')){
        const check=el.type==='checkbox';
        el[check?'onchange':'oninput']=()=>sync(el.dataset.sync,check?el.checked:el.value,check);
    }
    function refresh(){
        model.replaceChildren(...[...new Set([...ENGINES,settings.model])].map(m=>new Option(m,m)));
        model.value=settings.model;
        voice.value=$('default').value;
        for(const el of panel.querySelectorAll('[data-sync]')){
            const prop=el.type==='checkbox'?'checked':'value';
            el[prop]=$(el.dataset.sync)[prop];
        }
    }
    for(const btn of panel.querySelectorAll('[data-action]')) btn.onclick=()=>{
        if(btn.dataset.action==='latest') $('message').value='';
        $(btn.dataset.action).click();
        if(btn.dataset.action==='key-save') q('[data-config]').open=false;
    };
    q('[data-stop]').onclick=stopAll;
    const status=()=>{
        q('output').textContent=$('status').textContent+' · '+$('progress-summary').textContent;
        q('[data-action="preview-default"]').textContent=$('preview-default').textContent;
    };
    const watcher=new MutationObserver(status);
    root.addEventListener('input',()=>{if(panel.open)refresh();});
    root.addEventListener('change',()=>{if(panel.open)refresh();});
    const marker=document.createComment('Fish settings');
    const more=q('[data-more]');
    more.ontoggle=()=>{if(panel.open)refresh();};
    draggable(launcher,launcher,'fish-launch-position');
    const restorePanel=draggable(panel,q('header'),'fish-panel-position');
    launcher.onclick=()=>{
        root.before(marker);more.append(root);
        refresh();status();
        for(const id of ['status','progress-summary','preview-default'])watcher.observe($(id),{childList:true});
        q('[data-config]').open=!$('key').value;
        panel.showModal(); restorePanel();
    };
    const close=q('header button');
    close.onclick=()=>panel.close();
    close.addEventListener('touchend',e=>{
        if(e.cancelable)e.preventDefault();
        const p=e.changedTouches[0];
        if(p && close.contains(document.elementFromPoint(p.clientX,p.clientY)))panel.close();
    },{passive:false});
    panel.onclose=()=>{
        watcher.disconnect();marker.replaceWith(root);
        more.open=false;q('[data-sync="key"]').value='';
    };
}
