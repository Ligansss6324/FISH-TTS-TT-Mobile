import { DEFAULTS } from './core.mjs';

export function serviceRoot(value) {
    const base=new URL((value || DEFAULTS.baseUrl).trim());
    if(!['http:','https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash)
        throw Error('Base URL 必须为不含账号、查询参数的 HTTP/HTTPS 地址');
    base.pathname=base.pathname.replace(/\/+$/,'').replace(/\/v1$/,'')+'/';
    return base.href;
}

// Never include message identity, paragraph position, images or surrounding prose.
export function speechKey(item) {
    return JSON.stringify([serviceRoot(item.baseUrl),item.model?.trim() || DEFAULTS.model,
        item.voice?.trim(),item.language,item.speaker,item.text,null]);
}
export async function fingerprint(key) {
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}

// Keep the current page responsive while IndexedDB and older entries are checked.
export class SpeechCache {
    constructor(store, refresh, onError) {
        this.store=store;
        this.refresh=refresh;
        this.onError=onError;
        this.results=new Map();
        this.ids=new Set();
        this.legacy=new Map();
        this.loaded=store.list().then(({entries})=>this.index(entries)).catch(error=>onError(error));
        store.onIndex=entries=>this.index(entries);
    }
    index(entries) {
        this.ids=new Set(entries.map(row=>row.id));
        this.legacy.clear();
        for(const row of entries) {
            if(row.version===2 || !row.link?.revision)continue;
            const group=JSON.stringify([row.speaker,row.language]);
            if(!this.legacy.has(group))this.legacy.set(group,[]);
            this.legacy.get(group).push(row);
        }
        for(const [key,result] of this.results) {
            if(result.id && !this.ids.has(result.id))this.results.delete(key);
        }
        this.refresh();
    }
    forget(id) {
        this.ids.delete(id);
        for(const [key,result] of this.results)if(result.id===id)this.results.delete(key);
        this.refresh();
    }
    remember(item,id) {
        const key=speechKey(item);
        this.results.set(key,{id,promise:Promise.resolve(id)});
        this.refresh();
    }
    probe(item) {
        const key=speechKey(item);
        let result=this.results.get(key);
        if(result)return result;
        result={pending:true};
        this.results.set(key,result);
        result.promise=this.find(key,item).then(id=>{
            if(id && this.ids.has(id))result.id=id;
            return result.id;
        }).catch(e=>{this.onError(e);}).finally(()=>{
            result.pending=false;
            if(this.results.get(key)===result)this.refresh();
        });
        return result;
    }
    async find(key,item) {
        await this.loaded;
        const id=await fingerprint(key);
        if(this.ids.has(id))return id;
        // 1.8.1 stored the original link alongside its audio. Verify the entire
        // old key with that link before reusing a file, never just the ordinal.
        const rows=this.legacy.get(JSON.stringify([item.speaker,item.language])) || [];
        const fields=JSON.parse(key);
        for(let i=0;i<rows.length;i+=16) {
            const batch=rows.slice(i,i+16);
            const hashes=await Promise.all(batch.map(row=>fingerprint(JSON.stringify([...fields.slice(0,6),row.link]))));
            const match=batch.find((row,j)=>row.id===hashes[j] && this.ids.has(row.id));
            if(match)return match.id;
        }
    }
}
