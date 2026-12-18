import {useEffect,useState} from './vendor/preact-htm.js';

export function readPreference(key,initial,{legacy,parse=x=>x,valid=()=>true,persist=true}={},storage) {
  try {
    const target=storage??globalThis.localStorage,raw=target.getItem('hsf:ui:'+key);
    if(raw!==null){try{const value=JSON.parse(raw);if(value!==null&&valid(value))return value;}catch{}}
    if(legacy){const old=target.getItem(legacy);if(old!==null){const value=parse(old);if(valid(value)){if(persist)try{target.setItem('hsf:ui:'+key,JSON.stringify(value));}catch{}return value;}}}
  }catch{}
  return initial;
}
export function usePreference(key,initial,options={}) {
  const storageKey='hsf:ui:'+key;
  const [value,setValue]=useState(()=>readPreference(key,initial,options));
  useEffect(()=>{
    if(options.persist===false)return;
    const sync=event=>{
      if(event.type==='storage'?(event.key!==storageKey&&event.key!==null):event.detail!==key)return;
      const saved=readPreference(key,initial,options);
      setValue(previous=>Object.is(previous,saved)?previous:saved);
    };
    globalThis.addEventListener('storage',sync);
    globalThis.addEventListener('hsf:preference',sync);
    return()=>{globalThis.removeEventListener('storage',sync);globalThis.removeEventListener('hsf:preference',sync);};
  },[key]);
  return [value,next=>{
    setValue(previous=>{const resolved=typeof next==='function'?next(previous):next;
      if(options.valid&&!options.valid(resolved))return previous;
      if(options.persist!==false)try {
        localStorage.setItem(storageKey,JSON.stringify(resolved));
        queueMicrotask(()=>globalThis.dispatchEvent(new CustomEvent('hsf:preference',{detail:key})));
      } catch {}
      return resolved;
    });
  }];
}
