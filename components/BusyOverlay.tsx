"use client";
import {useEffect,useState} from "react";
import {motion,useReducedMotion} from "motion/react";
export function BusyOverlay({label,slowLabel,cancelLabel,onCancel}:{label:string;slowLabel:string;cancelLabel:string;onCancel:()=>void}){
 const [slow,setSlow]=useState(false);const reduced=useReducedMotion();
 useEffect(()=>{const t=setTimeout(()=>setSlow(true),6000);const end=setTimeout(onCancel,20000);return()=>{clearTimeout(t);clearTimeout(end);};},[onCancel]);
 return <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4"><div className="grid w-full max-w-xs gap-4 rounded-3xl bg-white p-5 text-center shadow-xl"><div role="status" className="flex h-12 items-center justify-center gap-3">{["#F27D26","#2457C5","#1E8E4E"].map((c,i)=><motion.span key={c} className="h-5 w-5 rounded-full" style={{background:c}} animate={reduced?{}:{y:[0,-12,0]}} transition={{repeat:Infinity,duration:.9,delay:i*.12}}/>)}</div><p aria-live="polite" className="font-display text-lg font-extrabold">{slow?slowLabel:label}</p>{slow&&<button className="text-sm font-semibold text-ink-2" onClick={onCancel}>{cancelLabel}</button>}</div></div>;
}
