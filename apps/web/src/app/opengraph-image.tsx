import { ImageResponse } from 'next/og';

export const alt = 'PoyrazAI — Dijital Hizmet, Proje İhalesi ve Yerel Usta Pazaryeri';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0F172A',
          color: '#F8FAFC',
          padding: '64px 72px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '14px',
              backgroundColor: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '30px',
              fontWeight: 800,
              color: '#FFFFFF',
            }}
          >
            P
          </div>
          <div style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.02em' }}>
            PoyrazAI
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '960px' }}>
          <div
            style={{
              fontSize: '58px',
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
            }}
          >
            Doğru uzmanı bulun, güvenle işinizi teslim alın.
          </div>
          <div style={{ fontSize: '26px', color: '#CBD5E1', lineHeight: 1.4 }}>
            Sabit fiyatlı hazır hizmet paketleri, proje teklif ihaleleri ve 81 ilde konum bazlı yerel usta ağı.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid #1E293B',
            paddingTop: '24px',
            fontSize: '20px',
            color: '#34D399',
            fontWeight: 700,
          }}
        >
          <span>poyrazai.com</span>
          <span>Hazır Hizmet • Proje İhalesi • 81 İl Yerel Ağ</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
