'use client';

import { useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';

export const TURKEY_CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya',
  'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik',
  'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum',
  'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir',
  'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul',
  'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kırıkkale',
  'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa',
  'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye',
  'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Şanlıurfa', 'Şırnak',
  'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

interface LocationPickerProps {
  city: string;
  onCityChange: (city: string) => void;
  district?: string;
  onDistrictChange?: (district: string) => void;
  allowAll?: boolean;
  compact?: boolean;
  allowGps?: boolean;
}

export function LocationPicker({
  city,
  onCityChange,
  district,
  onDistrictChange,
  allowAll = false,
  compact = false,
  allowGps = true,
}: LocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const handleDetectGps = () => {
    setGpsError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Tarayıcınız konum özelliğini desteklemiyor.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=tr`,
          );
          const data = await res.json();
          const addr = data?.address || {};
          const rawCity =
            addr.province || addr.state || addr.city || addr.town || addr.county || '';
          const cleanedCity = String(rawCity).replace(/\s*(İli|Province)$/i, '').trim();
          const matchedCity =
            TURKEY_CITIES.find((c) => c.toLowerCase() === cleanedCity.toLowerCase()) ||
            cleanedCity;

          if (matchedCity) onCityChange(matchedCity);
          if (onDistrictChange) {
            const rawDist = addr.town || addr.suburb || addr.district || addr.county || '';
            if (rawDist && rawDist.toLowerCase() !== matchedCity.toLowerCase()) {
              onDistrictChange(String(rawDist).trim());
            }
          }
        } catch {
          setGpsError('Konum çözümlenemedi, lütfen listeden seçin.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setGpsError('Konum izni reddedildi veya alınamadı.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap gap-2 ${compact ? '' : 'items-center'}`}>
        <div className="relative flex-1 min-w-[140px]">
          <MapPin className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#059669]" />
          <select
            aria-label="Şehir"
            value={city}
            onChange={(e) => onCityChange(e.target.value)}
            className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-8 pr-3 py-2 text-xs font-medium"
          >
            {allowAll && <option value="">Tüm Şehirler</option>}
            {!allowAll && !city && <option value="">Şehir Seçin</option>}
            {city && !TURKEY_CITIES.includes(city) && <option value={city}>{city}</option>}
            {TURKEY_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {onDistrictChange && (
          <input
            type="text"
            aria-label="İlçe"
            value={district || ''}
            onChange={(e) => onDistrictChange(e.target.value)}
            placeholder="İlçe (opsiyonel)"
            className="flex-1 min-w-[120px] rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
          />
        )}

        {allowGps && <button
          type="button"
          onClick={handleDetectGps}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#059669]/40 bg-[#059669]/5 px-3 py-2 text-xs font-bold text-[#059669] hover:bg-[#059669] hover:text-white transition-colors disabled:opacity-50"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          {locating ? 'Konum Alınıyor...' : 'Konumumu Bul (GPS)'}
        </button>}
      </div>
      {gpsError && <p className="text-[11px] font-medium text-red-600">{gpsError}</p>}
    </div>
  );
}
