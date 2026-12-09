'use client';
import { useEffect, useState } from 'react';
import { COMPANY_FIELDS, SITE_PAGE_KEYS, SITE_PAGES, type SiteContent, type SiteContentEditorState, type SitePageKey } from '@marketplace/shared';

type Api = <T,>(path: string, token: string, options?: RequestInit) => Promise<T>;
const fieldClass = 'mt-1 block w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3 py-2.5 text-sm text-white';
const buttonClass = 'rounded-xl border border-[#394052] px-4 py-2 font-semibold disabled:opacity-50';
const siteFields = {
  brandName: 'Marka adı',
  brandDescription: 'Kısa açıklama',
  footerNote: 'Altbilgi metni',
  heroBadge: 'Ana sayfa üst etiketi',
  heroTitle: 'Ana sayfa ana başlığı',
  heroSubtitle: 'Ana sayfa açıklaması',
  heroSearchButton: 'Ana sayfa arama düğmesi',
} as const;

async function safeLogo(file: File) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5*1024*1024) {
    throw new Error('PNG, JPEG veya WebP seçin (en fazla 5 MB).');
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width > 6000 || bitmap.height > 6000) throw new Error('Logo ölçüsü çok büyük.');
    for (const max of [480,360,240,160,96]) {
      const factor = Math.min(1,max / Math.max(bitmap.width,bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * factor));
      canvas.height = Math.max(1, Math.round(bitmap.height * factor));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Logo işlenemedi.');
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const data = canvas.toDataURL('image/webp',.82);
      if (data.length <= 32760) return data;
    }
    throw new Error('Logo küçültülemedi; daha küçük bir dosya kullanın.');
  } finally { bitmap.close(); }
}

export function SiteContentEditor({ api, token }: { api: Api; token: string }) {
  const [state,setState] = useState<SiteContentEditorState | null>(null);
  const [selection,setSelection] = useState<'brand'|'company'|SitePageKey>('brand');
  const [busy,B] = useState(false);
  const [message,M] = useState('');
  const [error,E] = useState('');
  const [changed,C] = useState(false);
  const [preview,P] = useState(false);
  const fetchState = () => {
    E(''); B(true);
    return api<SiteContentEditorState>('/site-content/admin',token).then(data=>{setState(data);C(false);})
      .catch(err=>E(err instanceof Error ? err.message : 'İçerik alınamadı.')).finally(()=>B(false));
  };
  useEffect(() => { void fetchState(); }, [token]);
  function edit(change: (prev: SiteContent)=>SiteContent) {
    C(true); M('');
    setState(prev=>prev ? {...prev,content:change(prev.content)} : prev);
  }
  async function save(publish: boolean) {
    if (!state || busy) return;
    E('');M('');B(true);
    try {
      const result = await api<SiteContentEditorState>('/site-content/admin', token, {
        method:'PUT',body:JSON.stringify({revision:state.revision,content:state.content,publish}),
      });
      setState(result); C(false);
      M(publish ? 'İçerik yayımlandı. Ziyaretçiler yeni metinleri görebilir.' : 'Taslak kaydedildi. Canlı site değişmedi.');
    } catch (err) { E(err instanceof Error ? err.message : 'İçerik kaydedilemedi.'); }
    finally { B(false); }
  }
  const content = state?.content;
  const selected = selection === 'brand' || selection === 'company' ? null : content?.pages[selection];
  const missing = content ? [
    ...(['legalName','taxNumber','address','email','phone'] as const).filter(k=>!content.company[k]).map(k=>COMPANY_FIELDS[k]),
    ...SITE_PAGE_KEYS.filter(k=>!['yardim','iletisim'].includes(k) && !content.pages[k].body).map(k=>SITE_PAGES[k]),
    ...(!content.logoData ? ['Logo'] : []),
  ] : [];
  return <section className="rounded-2xl border border-[#262A33] bg-[#161920] p-4 md:p-6 space-y-5">
    <div><h2 className="text-xl font-bold">Site içeriği ve yasal metinler</h2>
      <p className="text-sm text-gray-300">Markayı, şirketi ve ziyaretçinin göreceği tüm belge metinlerini düzenleyin. Taslak ziyaretçiye görünmez.</p></div>
    {error && <p role="alert" className="rounded bg-red-950 p-3 text-red-200">{error}</p>}
    {message && <p role="status" className="rounded bg-emerald-950 p-3 text-emerald-200">{message}</p>}
    {!content && <button disabled={busy} onClick={()=>void fetchState()} className={buttonClass}>{busy ? 'Yükleniyor…' : 'Tekrar yükle'}</button>}
    {content && state && <>
      <div className="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="space-y-3">
          <label className="block text-sm">Düzenlenecek bölüm
            <select aria-label="Düzenlenecek bölüm" value={selection} disabled={busy} className={fieldClass} onChange={e=>{setSelection(e.target.value as typeof selection);P(false);}}>
              <option value="brand">Marka ve ana sayfa</option><option value="company">Firma ve iletişim</option>
              {SITE_PAGE_KEYS.map(key=><option value={key} key={key}>{SITE_PAGES[key]}</option>)}
            </select>
          </label>
          <p className="text-xs text-gray-400">{changed ? 'Kaydedilmemiş düzenlemeler' : state.published ? 'Son düzenleme yayında' : state.revision ? 'Yayımlanmamış taslak var' : 'Henüz içerik kaydedilmedi'}</p>
          {state.publishedAt && <p className="text-xs text-gray-400">Son yayın: {new Date(state.publishedAt).toLocaleString('tr-TR')}</p>}
        </div>
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          {selection === 'brand' && <>
            {Object.entries(siteFields).map(([k,label]) => { const key=k as keyof typeof siteFields;
              return <label key={key} className="block text-sm">{label}<input className={fieldClass} value={content[key]}
                maxLength={key === 'heroSubtitle' ? 420 : key === 'heroTitle' ? 130 : key === 'heroSearchButton' ? 50 : key === 'heroBadge' ? 110 : key === 'brandName' ? 80 : 240}
                onChange={e=>{const v=e.target.value;edit(prev=>({...prev,[key]:v}));}} /></label>;
            })}
            <label className="block text-sm">Logo dosyası
              <input aria-label="Logo dosyası" type="file" accept="image/png,image/jpeg,image/webp" className={fieldClass} onChange={async e=>{
                const file=e.target.files?.[0];if(!file)return;
                B(true);E('');
                try{const logoData=await safeLogo(file);edit(prev=>({...prev,logoData}));}
                catch(err){E(err instanceof Error ? err.message : 'Logo işlenemedi.');}
                finally{B(false);}
              }}/>
            </label>
            {content.logoData && <div className="flex items-center gap-3"><img className="max-h-20 max-w-40 object-contain" src={content.logoData} alt="Yüklenecek logo"/><button className={buttonClass} onClick={()=>edit(prev=>({...prev,logoData:''}))}>Logoyu kaldır</button></div>}
          </>}
          {selection === 'company' && <>
            <p className="text-sm text-yellow-200">Buradaki bilgiler yayımlandığında ziyaretçilere görünür. Kişisel kimlik numarası veya banka bilgisi girmeyin.</p>
            {Object.entries(COMPANY_FIELDS).map(([k,label])=>{ const key=k as keyof typeof COMPANY_FIELDS;
              return <label key={key} className="block text-sm">{label}
                {key === 'address' ? <textarea className={fieldClass} rows={3} maxLength={480} value={content.company[key]} onChange={e=>{const v=e.target.value;edit(prev=>({...prev,company:{...prev.company,[key]:v}}));}} />
                  : <input className={fieldClass} type={key === 'email' || key === 'kep' ? 'email' : key === 'phone' ? 'tel' : key === 'siteUrl' ? 'url' : 'text'}
                     inputMode={key === 'taxNumber' || key === 'mersisNumber' ? 'numeric' : undefined}
                     value={content.company[key]} maxLength={key === 'taxNumber' ? 10 : key === 'mersisNumber' ? 16 : 180}
                     onChange={e=>{const v=e.target.value;edit(prev=>({...prev,company:{...prev.company,[key]:v}}));}} />}
              </label>;
            })}
          </>}
          {selected && selection !== 'brand' && selection !== 'company' && <>
            {(['title','label'] as const).map(key=><label className="block text-sm" key={key}>{key==='title' ? 'Sayfa başlığı' : 'Üst etiket'}
              <input className={fieldClass} value={selected[key]} maxLength={key==='title' ? 140 : 80}
                onChange={e=>{const v=e.target.value;edit(prev=>({...prev,pages:{...prev.pages,[selection]:{...prev.pages[selection],[key]:v}}}));}}/>
            </label>)}
            <label className="block text-sm">Sayfanın tamamı
              <textarea className={fieldClass} rows={14} maxLength={20000} value={selected.body}
                onChange={e=>{const v=e.target.value;edit(prev=>({...prev,pages:{...prev.pages,[selection]:{...prev.pages[selection],body:v}}}));}}/>
            </label>
            <p className="text-xs text-gray-400">Satırları düzenleyebilir, ekleyebilir ya da silebilirsiniz. Alt başlık için satıra ##, madde için - ile başlayın. HTML gerekmez.</p>
            <button className={buttonClass} onClick={()=>P(!preview)}>{preview ? 'Önizlemeyi kapat' : 'Önizle'}</button>
            {preview && <article className="rounded-xl bg-white p-4 text-gray-900 break-words">
              <p className="text-xs">{selected.label}</p><h3 className="text-lg font-bold">{selected.title}</h3>
              {selected.body.split(/\r?\n/).map((line,i)=>line.startsWith('## ') ? <h4 className="font-bold" key={i}>{line.slice(3)}</h4> : <p key={i} className="my-2">{line.startsWith('- ') ? '• '+line.slice(2) : line}</p>)}
            </article>}
          </>}
        </fieldset>
      </div>
      <div className="rounded-xl border border-[#394052] p-3 text-sm">
        <strong>POS başvurusu: site bilgisi kontrolü</strong>
        {missing.length ? <p className="mt-1 text-yellow-200">Henüz doldurulmadı: {missing.join(', ')}.</p> :
          <p className="mt-1">Temel içerik alanları dolu. Bu ekran iyzico veya hukuki uygunluk onayı vermez.</p>}
      </div>
      <div className="flex gap-2 flex-wrap">
        <button disabled={busy} className={buttonClass} onClick={()=>void save(false)}>Taslağı kaydet</button>
        <button disabled={busy} className="rounded-xl bg-emerald-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-50"
          onClick={()=>{if(window.confirm('Bu düzenlemeleri ziyaretçilere yayımlamak istiyor musunuz?'))void save(true);}}>Yayımla</button>
        <button disabled={busy} className={buttonClass} onClick={()=>{if(!changed||window.confirm('Kaydedilmemiş değişiklikler silinsin mi?'))void fetchState();}}>Yenile</button>
      </div>
    </>}
  </section>;
}

