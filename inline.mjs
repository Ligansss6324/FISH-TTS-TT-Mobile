import { blocks, dialogueRecords, segmentFromBlock, isBlocked, stripExcluded } from './core.mjs';

function replacement(b, language, ordinal = b.block) {
    let value = '';
    if (segmentFromBlock(b,language) && ordinal >= 0) value += ` ⟦FAP${ordinal}⟧`;
    else if (!b.valid) value += ' ⟦FAPBAD⟧';
    return value;
}
function same(a,b) { return a.speaker === b.speaker && a.tag === b.tag && a.text === b.text && a.valid === b.valid; }
export function displayText(text, language, original = text) {
    const records = blocks(text), originalRecords = blocks(original), masked = stripExcluded(text);
    let output = String(text ?? ''), cursor = 0;
    const mapped = records.map(b => {
        const index = originalRecords.findIndex((a,i) => i >= cursor && same(a,b));
        if (index >= 0) cursor = index + 1;
        return index;
    });
    const lastEnd = records.at(-1)?.end || 0;
    const partial = masked.slice(lastEnd).search(/<talk-emo(?:\s*>|$)|<t(?:a(?:l(?:k(?:-(?:e(?:m(?:o)?)?)?)?)?)?)?$/i);
    if (partial >= 0) output = output.slice(0,lastEnd + partial) + '⟦FAPWAIT⟧';
    for (let i = records.length - 1; i >= 0; i--) {
        const b = records[i]; output = output.slice(0,b.start) + replacement(b,language,mapped[i]) + output.slice(b.end);
    }
    return output;
}
export function tokenHTML(html) {
    return html.replace(/⟦FAP(\d+|WAIT|BAD)⟧/g,(_,id) => {
        if (id === 'WAIT' || id === 'BAD') return `<span class="fa-inline-note">${id === 'WAIT' ? '语音准备中…' : '语音格式错误'}</span>`;
        return `<span class="fa-inline" data-fa-block="${id}"><button type="button" class="fa-line-play" aria-label="生成这一句">＋ 生成</button><button type="button" class="fa-line-replay" hidden aria-label="重播这一句">↺</button><span class="fa-line-state">第 ${Number(id) + 1} 段</span></span>`;
    });
}
function fragment(text, doc) {
    const out = doc.createDocumentFragment(); let cursor = 0;
    for (const m of text.matchAll(/⟦FAP(\d+|WAIT|BAD)⟧/g)) {
        out.append(doc.createTextNode(text.slice(cursor,m.index))); cursor = m.index + m[0].length;
        const span = doc.createElement('span');
        if (m[1] === 'WAIT' || m[1] === 'BAD') {
            span.className = 'fa-inline-note'; span.textContent = m[1] === 'WAIT' ? '语音准备中…' : '语音格式错误';
        } else {
            span.className = 'fa-inline'; span.dataset.faBlock = m[1];
            for (const [name,label,aria] of [['play','＋ 生成','生成这一句'],['replay','↺','重播这一句']]) {
                const button = doc.createElement('button'); button.type='button'; button.className='fa-line-'+name; button.textContent=label; button.setAttribute('aria-label',aria); span.append(button);
            }
            const state = doc.createElement('span'); state.className='fa-line-state'; span.append(state);
        }
        out.append(span);
    }
    out.append(doc.createTextNode(text.slice(cursor))); return out;
}
const protectedSelector = 'pre,code,iframe,script,style,textarea,button,input,select,svg,canvas,.fa-inline,.fa-inline-note,.fa-line-dock,[contenteditable="true"]';
const safeTags = new Set(['P','SPAN','EM','STRONG','B','I','BR','Q','S','DEL','TALK-EMO']);

// Surgery on only the matched payload. Never call messageFormatting again, never
// assign a message container's innerHTML, and never remove/reinsert helper iframes.
export function patchTalkDom(target, records, language) {
    const doc = target.ownerDocument;
    let cursor = 0;
    for (const element of [...target.querySelectorAll('talk-emo')]) {
        if (element.parentElement?.closest(protectedSelector) || element.querySelector(protectedSelector)) continue;
        const b = blocks('<talk-emo>'+element.textContent+'</talk-emo>')[0];
        if (!b) continue;
        const index = records.findIndex((a,i) => i >= cursor && same(a,b));
        if (index < 0) continue;
        cursor = index + 1;
        // A talk-emo tag containing another app's DOM is malformed; don't destroy it.
        if ([...element.querySelectorAll('*')].some(node => !safeTags.has(node.tagName))) continue;
        element.replaceWith(fragment(replacement(records[index],language,index),doc));
    }
    const pieces = []; let text = '';
    function walk(node) {
        if (node.nodeType === 3) { pieces.push({node,start:text.length,end:text.length+node.data.length}); text += node.data; return; }
        if (node.nodeType !== 1 && node !== target) return;
        if (node !== target && (node.matches(protectedSelector) || (!safeTags.has(node.tagName) && node.tagName!=='DIV'))) { text += '\0'; return; }
        for (const child of node.childNodes) walk(child);
    }
    walk(target);
    const matches = blocks(text).filter(b => !b.raw.includes('\0'));
    let rawCursor = 0;
    const edits = matches.map(b => {
        const i = records.findIndex((a,n) => n >= rawCursor && same(a,b));
        if (i >= 0) rawCursor = i + 1;
        return {b,index:i};
    }).filter(x => x.index >= 0);
    // Older hosts remove unknown <talk-emo> tags but retain their text content.
    // Match the exact role/language/payload, never an unlabelled quote.
    const occupied = new Set([...target.querySelectorAll('.fa-inline[data-fa-block]')].map(n => Number(n.dataset.faBlock)));
    for (const edit of edits) occupied.add(edit.index);
    let payloadCursor = 0;
    for (const [index, record] of records.entries()) {
        if (occupied.has(index) || record.protocol !== 'talk-emo' || !record.valid) continue;
        const body = record.raw.replace(/^<talk-emo\s*>/i,'').replace(/<\/talk-emo\s*>$/i,'').trim();
        const start = text.indexOf(body,payloadCursor), end = start + body.length;
        if (start < 0 || edits.some(e => start < e.b.end && end > e.b.start)) continue;
        edits.push({b:{start,end},index}); payloadCursor = end;
    }
    for (const {b,index} of edits.sort((a,b) => b.b.start-a.b.start)) {
        const start = pieces.find(p => p.start <= b.start && p.end > b.start);
        const end = pieces.find(p => p.start < b.end && p.end >= b.end);
        if (!start || !end) continue;
        const range = doc.createRange(); range.setStart(start.node,b.start-start.start); range.setEnd(end.node,b.end-end.start);
        const copied = range.cloneContents();
        if (copied.querySelector(protectedSelector) || [...copied.querySelectorAll('*')].some(n => !safeTags.has(n.tagName))) continue;
        range.deleteContents(); range.insertNode(fragment(replacement(records[index],language,index),doc));
    }
    // Host may have stripped generated button tags, leaving our plain placeholders.
    const walker = doc.createTreeWalker(target,4); const tokenNodes = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement?.closest(protectedSelector) && /⟦FAP(?:\d+|WAIT|BAD)⟧/.test(decodeSlots(walker.currentNode.data))) tokenNodes.push(walker.currentNode);
    for (const node of tokenNodes) node.replaceWith(fragment(decodeSlots(node.data),doc));
}

// If a regex or a helper owns all of the visible content, keep controls outside
// .mes_text. Never restore removed speech text or tear down the helper's DOM.
export function reconcileControls(element, target, records, language, embedded) {
    let dock = [...element.children].find(n => n.classList.contains('fa-line-dock'));
    const wanted = records.filter(b => segmentFromBlock(b,language));
    const present = new Set(embedded);
    for (const control of target.querySelectorAll('.fa-inline[data-fa-block]')) {
        const index = Number(control.dataset.faBlock);
        if (control.closest("#readingContent")) continue;
        if (!wanted.some(b => b.block === index) || present.has(index)) { control.remove(); continue; }
        // A host sanitizer may leave the wrapper but strip its buttons.
        if (!control.querySelector('.fa-line-play') || !control.querySelector('.fa-line-replay') || !control.querySelector('.fa-line-state')) {
            control.replaceWith(fragment(`⟦FAP${index}⟧`,target.ownerDocument));
        }
        present.add(index);
    }
    const missing = wanted.filter(b => !present.has(b.block));
    if (!missing.length) { dock?.remove(); return; }
    if (!dock) {
        dock = target.ownerDocument.createElement('div'); dock.className='fa-line-dock';
        dock.setAttribute('aria-label','本条消息逐句语音'); target.after(dock);
    }
    const signature = missing.map(b => b.block).join(',');
    if (dock.dataset.signature !== signature) {
        dock.replaceChildren(fragment(missing.map(b => `⟦FAP${b.block}⟧`).join(' '),target.ownerDocument));
        dock.dataset.signature = signature;
    }
}

function updateControlsState(element, records, settings, current, progress, scope=element) {
    const id = Number(element.getAttribute("mesid"));
    for (const control of scope.querySelectorAll(".fa-inline[data-fa-block]")) {
        const b = records[Number(control.dataset.faBlock)]; if (!b) continue;
        const button = control.querySelector(".fa-line-play"), replay = control.querySelector(".fa-line-replay"), detail = control.querySelector(".fa-line-state");
        if (!button || !replay || !detail) continue;
        const muted = isBlocked(b.speaker, settings), state = current(), active = state.uiKey === (id + ":" + b.block);
        const p = muted ? null : progress(id + ":" + b.block,b);
        const unbound=p?.status==='unbound';
        const busy=['checking','queued','requesting','receiving','saving'].includes(p?.status);
        button.disabled = muted || unbound || busy;
        replay.disabled = muted || p?.status!=='ready';
        replay.hidden = p?.status!=='ready';
        const idle=p?.status==='failed'?'↻ 重试':p?.status!=='ready'?'＋ 生成' : "▶ 播放"; // ready
        const label=muted?'已屏蔽':unbound?'未绑定':p?.status==='checking'?'读取中…':busy?'生成中…':active && state.running ?
            (state.phase==='generating'?'读取中…':state.paused?'▶ 继续':'❚❚ 暂停'):idle;

        button.setAttribute('aria-label',label);
        if (button.textContent !== label) button.textContent = label;
        const suffix = p ? ({ queued: "待合成", requesting: "请求中", receiving: "接收中", saving: "保存中", ready: "已就绪", failed: "失败", canceled: "已取消" }[p.status] || "") : "";
        const value = b.speaker + " · " + (b.block + 1) + (suffix ? " · " + suffix : "");
        if (detail.textContent !== value) detail.textContent = value;
        control.classList.toggle("fa-line-active", Boolean(active && state.running));
    }
}

export function installInline({ context, settings, play, pause, resume, current, log, progress = () => null }) {
    let pending = false, disconnected = false;
    const languageFor = message => message?.extra?.fish_dialogue?.language || settings.language;
    const recordsFor = message => dialogueRecords(message?.mes,{...settings,language:languageFor(message),speaker:message?.name || context().name2});
    // TT runs BEFORE_REGEX on the original message. AFTER_REGEX may already
    // contain an entire fenced HTML document that must not be parsed as speech.
    const formatter = context().messageFormatter;
    const channels=new WeakMap();
    const eligible=c=>!c.isUser && !c.isSystem && !c.isReasoning && Number(c.messageId)>=0;
    if (formatter?.addHook && formatter.stage) {
        const stage=formatter.stage;
        const prepare=(text,c)=>{
            if(!eligible(c))return text;
            const message=context().chat[c.messageId];
            if(!message || !/⟦FAP|<t/i.test(text))return text;
            const formatted=displayText(text,languageFor(message),message.mes);
            return formatted.replace(/⟦FAP(\d+|WAIT|BAD)⟧/g,(_,id)=>encodeSlot(id));
        };
        if(stage.BEFORE_REGEX)formatter.addHook(prepare,{stage:stage.BEFORE_REGEX,order:0});
        if(stage.AFTER_REGEX)formatter.addHook((text,c)=>{
            if(!eligible(c))return text;
            const message=context().chat[c.messageId];
            if(!message)return text;
            if(!text.includes('id="readingContent"') || !text.includes('function processTextContent('))
                return stage.BEFORE_REGEX ? text : prepare(text,c);
            const open='<div class="reading-opening-mark bird-opening-ornament" aria-hidden="true"></div>';
            const a=text.indexOf(open), b=text.indexOf('<div class="reading-end-mark"',a);
            if(a<0 || b<0)return text;
            const body=prepare(text.slice(a+open.length,b),c);
            text=text.slice(0,a+open.length)+body+text.slice(b);
            if(!body.includes('\u2063') || !text.includes('</body>'))return text;
            let channel=channels.get(message);
            if(!channel) {
                channel=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
                channels.set(message,channel);
            }
            const end=text.lastIndexOf('</body>');
            const bridge='<script>('+isolatedReader.toString()+')("'+channel+'",'+JSON.stringify(readingStyle)+');</script>';
            const result=text.slice(0,end)+bridge+text.slice(end);
            return result.replace('<script>',()=>'<script>('+readerStorage.toString()+')();</script><script>');
        },{stage:stage.AFTER_REGEX});
        if(stage.AFTER_MARKDOWN)formatter.addHook((html,c)=>{
            if(!eligible(c) || !html.includes('\u2063') || html.includes('readingContent'))return html;
            return html.replace(/<(pre|code|style|script|textarea)\b[^>]*>[\s\S]*?<\/\1>|<[^>]*>|[^<]+/gi,
                part=>part.startsWith('<')?part:tokenHTML(decodeSlots(part)));
        },{stage:stage.AFTER_MARKDOWN});
    }
    const remote=new WeakMap();
    function readerEvent(event){
        const data=event.data;
        if(!data || typeof data.fishReader!=='string' || event.origin!=='null')return;
        const frame=[...document.querySelectorAll('#chat .mes[mesid] iframe')].find(f=>f.contentWindow===event.source);
        if(!frame || frame.contentDocument)return;
        const element=frame.closest('.mes[mesid]');
        const id=Number(element.getAttribute('mesid')), message=context().chat[id];
        if(!message || message.is_user || message.is_system || channels.get(message)!==data.fishReader)return;
        if(data.action==='ready' && typeof data.block==='string' && /^[0-9,]{1,600}$/.test(data.block)){
            remote.set(frame,{message,blocks:new Set(data.block.split(',').map(Number))});
            schedule();
            return;
        }
        const entry=remote.get(frame);
        if(entry?.message!==message || !entry.blocks.has(data.block) || !['play','replay'].includes(data.action))return;
        if(!navigator.userActivation?.isActive || performance.now()-entry.clicked<80)return;
        entry.clicked=performance.now();
        void activate(id,data.block,data.action==='replay');
    }
    function refreshRemote(frame,element,records,present){
        const entry=remote.get(frame);
        if(frame.contentDocument){remote.delete(frame);return;}
        const id=Number(element.getAttribute('mesid'));
        if(!entry || entry.message!==context().chat[id])return;
        const scope=document.createElement('div');
        for(const index of entry.blocks){
            if(!records[index]?.valid)continue;
            present.add(index);
            scope.append(fragment('⟦FAP'+index+'⟧',document));
        }
        updateControlsState(element,records,settings,current,progress,scope);
        const rows=[...scope.children].map(control=>{
            const [play,replay,detail]=control.children;
            return {index:control.dataset.faBlock,label:play.textContent,disabled:play.disabled,
                hidden:replay.hidden,locked:replay.disabled,detail:detail.textContent,active:control.classList.contains('fa-line-active')};
        });
        const signature=JSON.stringify(rows);
        if(signature!==entry.signature){
            frame.contentWindow.postMessage({fishState:channels.get(entry.message),rows},'*');
            entry.signature=signature;
        }
    }
    window.addEventListener('message',readerEvent);

    const watched = new Map();
    function renderReading(element,target,records,language) {
        const present=new Set();
        const roots = [...target.querySelectorAll('#readingContent')];
        for(const frame of element.querySelectorAll('iframe')) {
            refreshRemote(frame,element,records,present);
            if(!watched.has(frame)){
                frame.addEventListener('load',schedule);
                watched.set(frame,{});
            }
            const doc=frame.contentDocument;
            if(!doc || (!doc.getElementById('readingContent') && doc.readyState==='complete')) continue;
            const entry=watched.get(frame);
            if(entry.doc!==doc){
                entry.observer?.disconnect();
                entry.doc=doc;
                entry.observer=new MutationObserver(changes=>{
                    if(changes.some(m=>!m.target.closest?.('.fa-inline'))) schedule();
                });
                entry.observer.observe(doc,{childList:true,subtree:true});
                entry.body=null;
            }
            const reading=doc.getElementById('readingContent');
            if(reading && doc.body && !entry.body){
                entry.body=doc.body;
                entry.observer.observe(doc.body,{attributes:true,attributeFilter:['class']});
            }
            if(reading && !doc.body.classList.contains('render-pending')) roots.push(reading);
        }
        for(const reading of roots){
            const doc=reading.ownerDocument;
            if(!doc.getElementById('fish-reading-css')){
                const style=doc.createElement('style');
                style.id='fish-reading-css';
                style.textContent=readingStyle;
                doc.head.append(style);
            }
            for (const old of reading.querySelectorAll('.fa-inline[data-fa-block]')) {
                if (!segmentFromBlock(records[Number(old.dataset.faBlock)],language)) old.remove();
            }
            patchTalkDom(reading,records,language);
            const anchors=[...reading.querySelectorAll('.bubble-text,.inline-dialogue-quote')]
                .filter(n=>!n.closest('.fa-inline') && !n.querySelector('.fa-inline'));
            for(const b of records){
                if(!segmentFromBlock(b,language) || present.has(b.block))continue;
                let control=reading.querySelector('.fa-inline[data-fa-block="'+b.block+'"]');
                if(!control) {
                    const clean=s=>s.replace(/\[[^\]]*\]|[\s「」『』"“”*]/g,'');
                    const text=clean(b.text);
                    const anchor=anchors.find(n=>!n.nextElementSibling?.matches('.fa-inline') && text && clean(n.textContent)===text);
                    const node=fragment('⟦FAP'+b.block+'⟧',doc);
                    control=node.querySelector('.fa-inline');
                    if(anchor) anchor.after(node);
                    else if(reading.querySelector('.reading-end-mark')) reading.querySelector('.reading-end-mark').before(node);
                    else reading.append(node);
                }
                // The translation belongs inside the preceding Chinese speaker card.
                const row=control.parentElement;
                const side=row?.previousElementSibling?.querySelector('.dialogue-bubble .content-side');
                if(side && row.tagName==='P' && row.textContent.trim()===control.textContent.trim() && row.children.length===1) {
                    side.append(control); row.remove();
                }
                present.add(b.block);
                if(doc!==document) control.onclick=event=>onClick(event,element);
            }
            updateControlsState(element,records,settings,current,progress,reading);
        }
        return present;
    }
    function cleanup(all=false){
        for(const [frame,entry] of watched) if(all || !frame.isConnected){
            entry.observer?.disconnect();
            frame.removeEventListener('load',schedule);
            watched.delete(frame);
        }
    }

    function render() {
        cleanup();
        if (disconnected) return;
        for (const element of document.querySelectorAll("#chat .mes[mesid]")) {
            safeRender(element, Number(element.getAttribute("mesid")));
        }
    }
    const reported=new WeakSet();
    function safeRender(element,id){
        try { renderMessageElement(element,id); }
        catch(error) {
            if(element && !reported.has(element)){
                reported.add(element);
                log?.('WARN','第 '+id+' 楼语音控件加载失败：'+error.message);
            }
        }
    }
    function renderMessageElement(element, id) {
        if (!element) return;
        const message = context().chat[id], target = element.querySelector(".mes_text");
        if (!target || !message || message.is_user || message.is_system || target.querySelector('textarea.edit_textarea,textarea.mes_edit_textarea')) return;
        let records;
        try { records = recordsFor(message); } catch { records=[]; }
        if (!records.length && !target.querySelector('iframe,#readingContent') && !element.querySelector('.fa-inline') && !/talk-emo/i.test(message.mes)) return;
        patchTalkDom(target, records, languageFor(message));
        const embedded=renderReading(element,target,records,languageFor(message));
        reconcileControls(target.parentElement, target, records, languageFor(message),embedded);
        updateControlsState(element, records, settings, current, progress);
    }
    function schedule() { if(pending || disconnected)return; pending=true; requestAnimationFrame(()=>{pending=false;render();}); }
    const chatSurfaceApi = window.__TAURITAVERN__?.api?.chatSurface;
    const isManaged = Boolean(chatSurfaceApi?.isManagedOwnershipRequired?.());
    if (isManaged) {
        try {
            chatSurfaceApi.registerParticipant({
                id: "fish-dialogue/inline-renderer",
                protocolVersion: chatSurfaceApi.protocolVersion || 1,
                didMount() { schedule(); },
                didCommitContent() {
                    schedule();
                },
            });
        } catch (e) {
            log?.("WARN", "ChatSurface participant 注册失败: " + e.message);
        }
    }
    const observer = new MutationObserver(mutations => {
        if(!mutations.some(m=>m.target.parentElement?.closest('#chat') || m.target.id==='chat' ||
            [...m.addedNodes].some(n=>n.nodeType===1 && (n.id==='chat' || n.querySelector('#chat')))))return;
        if(mutations.every(m => (m.target.nodeType===3 ? m.target.parentElement : m.target)?.closest?.('.fa-inline,.fa-inline-note')))return;
        schedule();
    });
    observer.observe(document.body,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['mesid']});
    const onClick=async (event,owner)=>{
        const button=event.target.closest?.('.fa-line-play,.fa-line-replay'); if(!button)return;
        const element=owner || button.closest('.mes[mesid]'),control=button.closest('.fa-inline'); if(!element || !control)return;
        event.preventDefault();event.stopPropagation();
        await activate(Number(element.getAttribute('mesid')),Number(control.dataset.faBlock),button.classList.contains('fa-line-replay'));
    };
    async function activate(id,ordinal,replay){
        const message=context().chat[id];
        if(!message || message.is_user || message.is_system)return;
        const b=recordsFor(message)[ordinal];
        if(!b?.valid || isBlocked(b.speaker,settings))return;
        const state=current();
        try {
            if(!replay && state.uiKey===`${id}:${ordinal}` && state.running){
                if(state.phase==='generating')return;
                if(state.paused)await resume();else pause();
            }else await play(id,ordinal,b);
        }catch(e){log('ERROR',e.message);}schedule();
    };
    document.addEventListener('click',onClick,true);render();
    return {refresh:schedule,schedule,disconnect(){disconnected=true;cleanup(true);observer?.disconnect();document.removeEventListener('click',onClick,true);window.removeEventListener('message',readerEvent);}};
}

const readingStyle="#readingContent .fa-inline{display:flex;align-items:center;width:fit-content;max-width:100%;box-sizing:border-box;gap:3px;padding:0 10px 0 5px;margin:6px 0 10px;border:1px solid #57bcac80;border-radius:24px;background:#41bda41a;color:inherit;font:13px/1.4 system-ui;text-indent:0;letter-spacing:normal;user-select:none}\n#readingContent .fa-inline button{appearance:none;touch-action:manipulation;background:transparent;border:0;color:inherit;font:600 14px system-ui;white-space:nowrap;min-height:40px;min-width:40px;padding:0 6px;cursor:pointer}\n#readingContent .fa-inline button[hidden]{display:none!important}\n#readingContent .fa-line-state{font:12px/1.35 system-ui;overflow-wrap:anywhere;opacity:.78}\n#readingContent .fa-line-active{background:#41bda432;border-color:#42c5ae}\n#readingContent .fa-inline button:active{color:#25b398}\n";



// Non-printing anchors survive Markdown and the reader's HTML stripping.
function encodeSlot(id) {
    const n=id==='WAIT'?0:id==='BAD'?1:Number(id)+2;
    return '\u2063'+n.toString(2).replace(/0/g,'\u200b').replace(/1/g,'\u200c')+'\u2063';
}
function decodeSlots(text) {
    return text.replace(/\u2063([\u200b\u200c]{1,16})\u2063/g,(_,bits)=>{
        const n=parseInt(bits.replace(/\u200b/g,'0').replace(/\u200c/g,'1'),2);
        return '⟦FAP'+(n===0?'WAIT':n===1?'BAD':n-2)+'⟧';
    });
}

// Only runs in an isolated reader. No chat text, audio or credentials cross
// this bridge. The host resolves the speaker and text from its own records.
function isolatedReader(channel,css) {
    if(window===parent)return;
    try { if(parent.document)return; } catch {}
    const root=document.getElementById('readingContent');
    if(!root)return;
    const style=document.createElement('style');
    style.textContent=css;
    document.head.append(style);
    let last='';
    const send=(action,block)=>parent.postMessage({fishReader:channel,action,block},'*');
    function mount(){
        if(document.body.classList.contains('render-pending'))return;
        const walker=document.createTreeWalker(root,4);
        const nodes=[];
        while(walker.nextNode())if(walker.currentNode.data.includes('\u2063') && !walker.currentNode.parentElement.closest('script,style,pre,code,textarea,.fa-inline'))nodes.push(walker.currentNode);
        for(const node of nodes){
            const parts=node.data.split(/\u2063([\u200b\u200c]{1,16})\u2063/g);
            if(parts.length===1)continue;
            const out=document.createDocumentFragment();
            parts.forEach((part,i)=>{
                if(i%2===0){out.append(part);return;}
                const index=parseInt(part.replace(/\u200b/g,'0').replace(/\u200c/g,'1'),2)-2;
                if(index<0)return;
                const control=document.createElement('span');
                control.className='fa-inline';
                control.dataset.faBlock=index;
                control.innerHTML='<button type="button" class="fa-line-play" disabled>连接中</button><button type="button" class="fa-line-replay" hidden>↺</button><span class="fa-line-state"></span>';
                out.append(control);
            });
            node.replaceWith(out);
            last='';
        }
        const controls=[...root.querySelectorAll('.fa-inline[data-fa-block]')];
        for(const control of controls){
            const row=control.parentElement;
            if(row.tagName!=='P' || row.textContent.trim()!==control.textContent.trim())continue;
            const bubble=row.previousElementSibling?.querySelector('.dialogue-bubble .content-side');
            if(bubble){bubble.append(control);row.remove();}
        }
        const sig=controls.map(n=>n.dataset.faBlock).join(',');
        if(sig && sig!==last){last=sig;send('ready',sig);}
    }
    root.addEventListener('click',e=>{
        const button=e.target.closest('.fa-line-play,.fa-line-replay');
        if(!button || !e.isTrusted || button.disabled)return;
        e.preventDefault();e.stopPropagation();
        send(button.matches('.fa-line-play')?'play':'replay',Number(button.closest('.fa-inline').dataset.faBlock));
    },true);
    addEventListener('message',e=>{
        if(e.source!==parent || e.data?.fishState!==channel || !Array.isArray(e.data.rows))return;
        for(const row of e.data.rows){
            const control=root.querySelector('.fa-inline[data-fa-block="'+Number(row.index)+'"]');
            if(!control)continue;
            const play=control.querySelector('.fa-line-play'),replay=control.querySelector('.fa-line-replay');
            play.textContent=row.label;play.disabled=row.disabled;
            replay.hidden=row.hidden;replay.disabled=row.locked;
            control.querySelector('.fa-line-state').textContent=row.detail;
            control.classList.toggle('fa-line-active',row.active);
        }
    });
    const observer=new MutationObserver(mount);
    observer.observe(document.body,{attributes:true,attributeFilter:['class']});
    observer.observe(root,{childList:true,subtree:true});
    mount();
    addEventListener('load',()=>{last='';mount();});
}
// Standalone, transient theme storage for readers with sandboxed origins.
function readerStorage(){
    try { if(window.localStorage)return; } catch {}
    const data=new Map();
    Object.defineProperty(window,'localStorage',{configurable:true,value:{
        get length(){return data.size;},
        key:i=>Array.from(data.keys())[i]??null,
        getItem:k=>data.get(String(k))??null,
        setItem:(k,v)=>data.set(String(k),String(v)),
        removeItem:k=>data.delete(String(k)),
        clear:()=>data.clear()
    }});
}
