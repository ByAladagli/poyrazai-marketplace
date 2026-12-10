"""Run against a seeded development API and web server on loopback ONLY."""
import json, os, re
from urllib.request import Request,urlopen
from playwright.sync_api import sync_playwright,expect
WEB='http://localhost:3000'
API='http://localhost:4000/api/v1'
CUSTOMER=os.environ["TEST_CUSTOMER"]
PASSWORD=os.environ["TEST_CUSTOMER_PASSWORD"]
PROVIDER=os.environ["TEST_PROVIDER"]
PROVIDER_PASSWORD=os.environ["TEST_PROVIDER_PASSWORD"]
SECOND=os.environ["TEST_SECOND_PROVIDER"]
SECOND_PASSWORD=os.environ["TEST_SECOND_PROVIDER_PASSWORD"]
TITLE='İstanbul klima montajı'
def api(path, data=None, token=None, method=None):
    headers={"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    req=Request(API+path, data=None if data is None else json.dumps(data).encode(), headers=headers, method=method)
    with urlopen(req,timeout=10) as r: return json.load(r)["data"]
def login_api(u,p): return api("/auth/login",{"identifier":u,"password":p})["accessToken"]
def login(page,user,password):
    btn=page.get_by_role('button',name='Giriş Yap',exact=True)
    expect(btn).to_be_enabled()
    page.locator('main form input[type=text]').fill(user)
    page.locator('main form input[type=password]').fill(password)
    btn.click()
with sync_playwright() as p:
    opts={"executable_path":os.environ["CHROME_BIN"]} if "CHROME_BIN" in os.environ else {}
    b=p.chromium.launch(**opts)
    buyer=b.new_context(viewport={"width":390,"height":844})
    buyer.route("**/*",lambda r:r.continue_() if r.request.url.startswith((WEB+"/",API+"/")) else r.abort())
    page=buyer.new_page()
    page.goto(WEB)
    page.get_by_role('button',name='Yerel Usta Çağır',exact=True).click()
    page.get_by_placeholder(re.compile('Örn:')).first.fill(TITLE)
    page.get_by_role('button',name='AI ile Çözümle').click()
    expect(page.get_by_text(re.compile('AI Önerisi: Klima'))).to_be_visible(timeout=12000)
    expect(page.get_by_label('Şehir')).to_have_value('İstanbul')
    page.get_by_label('İlçe',exact=True).fill('Kadıköy')
    page.get_by_role('button',name='Panelde Yayınla').click()
    expect(page).to_have_url(re.compile('/giris\\?next='),timeout=20000)
    login(page,CUSTOMER,PASSWORD)
    expect(page.get_by_placeholder('İhtiyaç Başlığı')).to_have_value(TITLE,timeout=20000)
    expect(page.get_by_label('İlçe',exact=True)).to_have_value('Kadıköy')
    expect(page.get_by_label('Hizmet kategorisi').locator('option:checked')).to_contain_text('Klima Montajı')
    with page.expect_request(lambda request: request.method=='POST' and request.url==API+'/requests') as published:
        page.get_by_role('button',name='Uzmanlarla Eşleştir',exact=True).click()
    expect(page.get_by_text(TITLE,exact=True)).to_be_visible(timeout=20000)
    customer=login_api(CUSTOMER,PASSWORD)
    payload=published.value.post_data_json
    replay=api('/requests',payload,customer)
    records=[r for r in api('/requests/me',token=customer) if r["title"]==TITLE]
    assert len(records)==1 and replay["request"]["id"]==records[0]["id"] and records[0]["district"]=='Kadıköy'
    pro=b.new_context(viewport={"width":1440,"height":900})
    provider=pro.new_page()
    provider.goto(WEB+'/giris')
    login(provider,PROVIDER,PROVIDER_PASSWORD)
    expect(provider).to_have_url(re.compile('/musteri$'),timeout=15000)
    provider.goto(WEB+'/freelancer')
    row=provider.get_by_text(TITLE,exact=True).locator('xpath=../../..')
    row.get_by_role('button',name='Fiyat Teklifi Ver').click()
    provider.get_by_placeholder('Fiyat (TL)').fill('1450')
    provider.get_by_placeholder('Gün',exact=True).fill('2')
    provider.get_by_placeholder('Kısa mesaj...').fill('Mobil test teklifi')
    provider.get_by_role('button',name='Teklifi Gönder').click()
    expect(provider.get_by_text(re.compile('Teklifiniz:.*1.450'))).to_be_visible(timeout=15000)
    second=login_api(SECOND,SECOND_PASSWORD)
    api('/requests/'+records[0]["id"]+'/quote',{"quotedPrice":"1600.00","estimatedDays":3,"message":"İkinci test teklifi"},second)
    page.reload()
    page.get_by_role('button',name=re.compile('Taleplerim')).click()
    expect(page.get_by_text(re.compile('Mobil test teklifi.*2 gün'))).to_be_visible(timeout=15000)
    expect(page.get_by_text(re.compile('İkinci test teklifi.*3 gün'))).to_be_visible()
    assert page.get_by_text(re.compile('Mobil test teklifi')).bounding_box()['y'] < page.get_by_text(re.compile('İkinci test teklifi')).bounding_box()['y']
    page.goto(WEB+'/giris?next=https://example.com')
    login(page,CUSTOMER,PASSWORD)
    expect(page).to_have_url(WEB+'/musteri')
    b.close()
print('Chromium: anonim draft, login, doğru kategori/ilçe, tek talep, fiyat-süre karşılaştırması, dış yönlendirme reddi.')
