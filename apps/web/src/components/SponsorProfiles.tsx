'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Placement = { username:string; displayName:string; headline:string|null; city:string|null; startsAt:string|null; endsAt:string|null };
type SponsorState = {
 enabled:boolean;
 priceKurus:number|null;
 durationDays:number|null;
 status:string;
 startsAt?:string|null;
 endsAt:string|null;
 requiresBuyer?:boolean;
};
const style='rounded-xl bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const money=(price:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(price/100);
const expiry=(v:string)=>new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeZone:'Europe/Istanbul'}).format(new Date(v));
function validDate(v:string|null):v is string {return typeof v==='string'&&Number.isFinite(Date.parse(v));}

export function SponsoredProfiles() {
 const [rows,set]=useState<Placement[]>([]);
 useEffect(()=>{
   const c=new AbortController();
   apiFetch<Placement[]>('/sponsorship/placements',{signal:c.signal}).then(v=>{if(!c.signal.aborted&&Array.isArray(v))set(v);}).catch(()=>{});
   return ()=>c.abort();
 },[]);
 const now=Date.now();
 const visible=rows.filter(p=>p.username&&p.displayName&&validDate(p.startsAt)&&validDate(p.endsAt)&&Date.parse(p.startsAt)<=now&&Date.parse(p.endsAt)>now);
 if(!visible.length)return null;
 return <section aria-labelledby="sponsor-title" className="w-full px-4 pb-12 sm:px-6 lg:px-10">
   <header className="mb-4"><h2 id="sponsor-title" className="text-2xl font-extrabold tracking-tight">Sponsorlu uzman profilleri</h2>
   <p className="mt-1 text-sm text-[#475569]">Bu profiller, ana sayfada görünmek için reklam satın aldı.</p></header>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
   {visible.map(p=><article key={p.username} className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-5">
    <p className="text-xs font-bold tracking-wide text-[#4F46E5]">SPONSORLU</p>
    <h3 className="mt-2 break-words text-lg font-bold">{p.displayName}</h3>
    {p.headline&&<p className="mt-1 break-words text-sm text-[#475569]">{p.headline}</p>}
    {p.city&&<p className="mt-1 break-words text-sm text-[#475569]">{p.city}</p>}
    <Link href={'/uzmanlar/'+encodeURIComponent(p.username)} rel="sponsored" className="mt-4 inline-block text-sm font-semibold text-[#059669] underline underline-offset-4">Uzman profilini aç</Link>
   </article>)}
   </div>
 </section>;
}
export function SponsorControls(){
 const [state,S]=useState<SponsorState|null>(null),[loading,L]=useState(true),[working,W]=useState(false),[message,M]=useState('');
 const key=useRef<string|null>(null);
 const running=useRef(false);
 async function reload(signal?:AbortSignal){
   try{const data=await apiFetch<SponsorState>('/sponsorship/me',{signal});if(!signal?.aborted){S(data);M('');}}
   catch{if(!signal?.aborted){S(null);M('Sponsorlu profil durumu alınamadı. Yeniden deneyin.');}}
   finally{if(!signal?.aborted)L(false);}
 }
 useEffect(()=>{const c=new AbortController();void reload(c.signal);return ()=>c.abort();},[]);
 async function start() {
   if(running.current||!state?.enabled||state.requiresBuyer||!state.durationDays||!state.priceKurus)return;
   running.current=true;W(true);M('');
   try{
     if(!key.current)key.current=crypto.randomUUID();
     const data=await apiFetch<{checkoutUrl:string}>('/sponsorship/checkout',{method:'POST',body:JSON.stringify({requestId:key.current})});
     const url=new URL(data.checkoutUrl);
     if(url.protocol!=='https:'||url.username||url.password||url.port||
       !['iyzipay.com','iyzico.com'].some(d=>url.hostname===d||url.hostname.endsWith('.'+d))) throw Error('Ödeme sağlayıcısı adresi doğrulanamadı.');
     window.location.assign(url.href);
   }catch(e){key.current=null;M(e instanceof Error?e.message:'Ödeme sayfası açılamadı.');}
   finally{running.current=false;W(false);}
 }
 const active=state?.status==='ACTIVE'&&validDate(state.endsAt)&&Date.parse(state.endsAt)>Date.now();
 const pending=state?.status==='PENDING';
 const canPay=state?.enabled&&!state.requiresBuyer&&state.priceKurus!==null&&Number.isSafeInteger(state.priceKurus)&&state.priceKurus>0&&Boolean(state.durationDays)&&!active;
 return <section aria-labelledby="sponsor-panel-title" className="my-5 rounded-2xl border border-[#E2E8F0] bg-white p-5">
   <div className="flex flex-wrap items-start justify-between gap-3"><div>
     <h2 id="sponsor-panel-title" className="text-lg font-bold">Profilini ana vitrinde öne çıkar</h2>
     <p className="mt-1 text-sm text-[#475569]">Ödeme doğrulanınca profilin süreli olarak Sponsorlu etiketiyle görünür.</p>
   </div><button type="button" onClick={()=>{L(true); void reload();}} disabled={loading||working} className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm font-semibold">Durumu yenile</button></div>
   {loading&&<p className="mt-3 text-sm" role="status">Durum yükleniyor…</p>}
   {!loading&&state?.enabled===false&&!active&&<p className="mt-3 text-sm font-medium">Sponsorlu profil satın alma henüz açık değil.</p>}
   {!loading&&state?.enabled&&state.requiresBuyer&&!active&&<p className="mt-3 text-sm">Canlı reklam ödemesi için alıcı bilgilendirmesi ve ödeme formu henüz tamamlanmadı.</p>}
   {active&&state&&validDate(state.endsAt)&&<p className="mt-3 text-sm font-medium" role="status">Profilin vitrinde. Bitiş: {expiry(state.endsAt)}.</p>}
   {pending&&<p className="mt-3 text-sm" role="status">Ödeme doğrulaması bekleniyor; profil henüz vitrinde değil.</p>}
   {canPay&&<div className="mt-4 flex flex-wrap items-center gap-3"><strong>{state.durationDays} gün · {money(state.priceKurus!)}</strong><button type="button" onClick={()=>void start()} disabled={working||loading} className={style}>{pending?'Ödeme sayfasına dön':'iyzico ile ödemeye geç'}</button></div>}
   {message&&<p role="alert" className="mt-3 text-sm text-red-800">{message}</p>}
 </section>;
}
