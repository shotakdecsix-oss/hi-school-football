import {useState} from './vendor/preact-htm.js';

export function usePreference(key,initial) {
  const storageKey='hsf:ui:'+key;
  const [value,setValue]=useState(()=>{
    try { return JSON.parse(localStorage.getItem(storageKey))??initial; }
    catch { return initial; }
  });
  return [value,next=>{
    setValue(next);
    try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch {}
  }];
}
