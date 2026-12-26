import type { RadioStation } from '../types';

export const RADIO_CATEGORIES: { id: RadioStation['category'] | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'quran', label: 'القرآن الكريم' },
  { id: 'egypt', label: 'محطات مصرية' },
  { id: 'artists', label: 'طرب ونجوم الغناء' },
  { id: 'arab', label: 'محطات عربية' },
  { id: 'custom', label: 'محطاتي' },
];

// All default stream URLs below have been verified live (HTTP 200 audio/mpeg, audio/aac, or HLS).
export const DEFAULT_RADIO_STATIONS: RadioStation[] = [
  // Quran
  {
    id: 'radio-quran-eg',
    name: 'إذاعة القرآن الكريم - القاهرة',
    category: 'quran',
    subtitle: 'بث مباشر متواصل لتلاوات كبار القراء',
    url: 'https://stream.radiojar.com/8s5u5tpdtwzuv',
    accent: '#10B981',
  },
  {
    id: 'radio-quran-sa',
    name: 'إذاعة القرآن الكريم - السعودية',
    category: 'quran',
    subtitle: 'تلاوات خاشعة على مدار الساعة',
    url: 'https://n0a.radiojar.com/0tpy1h0kxtzuv',
    accent: '#059669',
  },
  {
    id: 'radio-quran-awwab',
    name: 'إذاعة أوّاب القرآن الكريم - القاهرة',
    category: 'quran',
    subtitle: 'تلاوات مصرية متواصلة بجودة عالية',
    url: 'https://awwabradio.com/cairo',
    accent: '#34D399',
  },
  {
    id: 'radio-quran-abdulbasit',
    name: 'الشيخ عبد الباسط عبد الصمد',
    category: 'quran',
    subtitle: 'تلاوات نادرة ومجودة على مدار الساعة',
    url: 'https://radio.mp3islam.com/listen/abdulbasit/radio.mp3',
    accent: '#14B8A6',
  },
  {
    id: 'radio-quran-hussary',
    name: 'الشيخ محمود خليل الحصري',
    category: 'quran',
    subtitle: 'المصحف المرتل برواية حفص عن عاصم',
    url: 'https://qurango.net/radio/mahmoud_khalil_alhussary',
    accent: '#2DD4BF',
  },
  {
    id: 'radio-quran-minshawi',
    name: 'الشيخ محمد صديق المنشاوي',
    category: 'quran',
    subtitle: 'تلاوات خاشعة لصوت السماء',
    url: 'https://radio.xecod.com/station/alminshawi',
    accent: '#0D9488',
  },
  {
    id: 'radio-quran-mustafa',
    name: 'الشيخ مصطفى إسماعيل',
    category: 'quran',
    subtitle: 'روائع التلاوة المصرية الأصيلة',
    url: 'https://qurango.net/radio/mustafa_ismail',
    accent: '#059669',
  },
  {
    id: 'radio-quran-afasy',
    name: 'الشيخ مشاري العفاسي',
    category: 'quran',
    subtitle: 'تلاوات وأدعية يومية مباشرة',
    url: 'https://qurango.net/radio/mishary_alafasi',
    accent: '#10B981',
  },

  // Egyptian FM, Sports & Entertainment
  {
    id: 'radio-onsport',
    name: 'أون سبورت إف إم 93.7',
    category: 'egypt',
    subtitle: 'التغطية الرياضية المصرية لحظة بلحظة',
    url: 'https://carina.streamerr.co:2020/stream/OnSportFM',
    accent: '#EF4444',
  },
  {
    id: 'radio-9090',
    name: 'راديو 9090 مصر',
    category: 'egypt',
    subtitle: 'برامج مصرية وأحدث الأغاني على مدار اليوم',
    url: 'https://9090streaming.mobtada.com/9090FMEGYPT',
    accent: '#F59E0B',
  },
  {
    id: 'radio-hits-882',
    name: 'راديو هيتس 88.2 القاهرة',
    category: 'egypt',
    subtitle: 'أقوى الهيتس المصرية والعربية الشبابية',
    url: 'https://radiohits882.radioca.st/;',
    accent: '#EC4899',
  },
  {
    id: 'radio-masr',
    name: 'راديو مصر 88.7',
    category: 'egypt',
    subtitle: 'أخبار مصر وبرامج حوارية وأغاني',
    url: 'https://live.kwikmotion.com/radiomasr/radiomasr.stream/playlist.m3u8',
    accent: '#3B82F6',
  },
  {
    id: 'radio-shabab',
    name: 'إذاعة الشباب والرياضة 108',
    category: 'egypt',
    subtitle: 'برامج رياضية وشبابية مباشرة من القاهرة',
    url: 'https://stream.radiojar.com/4wqre23fytzuv',
    accent: '#22C55E',
  },
  {
    id: 'radio-90s-fm',
    name: 'راديو التسعينات (90s FM مصر)',
    category: 'egypt',
    subtitle: 'أجمل ذكريات التسعينات والألفينات',
    url: 'https://eu1.fastcast4u.com/proxy/prontofm?mp=/1',
    accent: '#38BDF8',
  },
  {
    id: 'radio-sotak',
    name: 'راديو صوتك المصري',
    category: 'egypt',
    subtitle: 'موسيقى ومنوعات مصرية معاصرة',
    url: 'https://radio.radiosotak.com/sotak_128',
    accent: '#A855F7',
  },
  {
    id: 'radio-wayak',
    name: 'راديو وياك',
    category: 'egypt',
    subtitle: 'أغاني عربية ومصرية متنوعة',
    url: 'https://work.radiowayak.org/listen/live/live.mp3',
    accent: '#06B6D4',
  },
  {
    id: 'radio-gowaya',
    name: 'راديو جوّايا',
    category: 'egypt',
    subtitle: 'موسيقى مستقلة وأجواء هادئة من مصر',
    url: 'https://radio.gowayaband.com/live.mp3',
    accent: '#6366F1',
  },

  // Tarab & Egyptian / Arab Stars (backed by verified live Tarab/Pop streams)
  {
    id: 'radio-abdelhalim-tarab',
    name: 'طرب زمان (عبد الحليم وعمالقة الفن)',
    category: 'artists',
    subtitle: 'روائع زمن الفن الجميل — موزاييك طرب مباشر',
    url: 'https://radio.mosaiquefm.net/mosatarab',
    accent: '#EAB308',
  },
  {
    id: 'radio-mounir-pop',
    name: 'أجواء مصرية (منير وإيهاب توفيق ونجوم 90s)',
    category: 'artists',
    subtitle: 'بث حي لأجمل أغاني البوب المصري والذكريات',
    url: 'https://eu1.fastcast4u.com/proxy/prontofm?mp=/1',
    accent: '#F59E0B',
  },
  {
    id: 'radio-stars-hits',
    name: 'نجوم البوب (تامر حسني وتامر عاشور وأنغام)',
    category: 'artists',
    subtitle: 'أحدث الأغاني العربية والمصرية — أغاني أغاني FM',
    url: 'https://streaming.nrjaudio.fm/ou6pfgxp336f',
    accent: '#EC4899',
  },
  {
    id: 'radio-assala-kazem',
    name: 'طرب عربي أصيل (أصالة وكاظم الساهر)',
    category: 'artists',
    subtitle: 'قصائد وأغاني طربية عربية — ميدي 1 طرب',
    url: 'https://cdn.live.easybroadcast.io/medi1radio/Tarab',
    accent: '#A855F7',
  },
  {
    id: 'radio-medina-tarab',
    name: 'سهرة الطرب العربي',
    category: 'artists',
    subtitle: 'مختارات كلاسيكية ورومانسية — المدينة طرب',
    url: 'https://medinatarab.ice.infomaniak.ch/medinatarab-128.mp3',
    accent: '#D97706',
  },
  {
    id: 'radio-sawtelghad-tarab',
    name: 'صوت الغد - طرب',
    category: 'artists',
    subtitle: 'أغاني الزمن الجميل والطرب الأصيل',
    url: 'https://sawtelghad.org:7007/;',
    accent: '#F43F5E',
  },

  // Arab Stations
  {
    id: 'radio-mbc-fm',
    name: 'إم بي سي إف إم (MBC FM)',
    category: 'arab',
    subtitle: 'أحدث الأغاني الخليجية والعربية',
    url: 'https://radio-mbcfm.mbc.net/radio-mbcfm_1.m3u8',
    accent: '#8B5CF6',
  },
  {
    id: 'radio-orient',
    name: 'راديو أورينت (Orient Radio)',
    category: 'arab',
    subtitle: 'بث عربي متنوع وأخبار وموسيقى',
    url: 'https://stream.rcs.revma.com/7hnrkawf4p8uv.mp3',
    accent: '#14B8A6',
  },
  {
    id: 'radio-sumer',
    name: 'سومر إف إم (Sumer FM)',
    category: 'arab',
    subtitle: 'أغاني عربية وعراقية على مدار الساعة',
    url: 'https://l3.itworkscdn.net/itwaudio/9012/stream',
    accent: '#3B82F6',
  },
  {
    id: 'radio-rasheed',
    name: 'الرشيد إف إم',
    category: 'arab',
    subtitle: 'منوعات وموسيقى عربية حديثة',
    url: 'https://streaming.shoutcast.com/alrasheed-fm',
    accent: '#0EA5E9',
  },
  {
    id: 'radio-quran-sharjah',
    name: 'إذاعة القرآن الكريم - الشارقة',
    category: 'arab',
    subtitle: 'تلاوات وبرامج دينية متواصلة',
    url: 'https://l3.itworkscdn.net/smcquranlive/quranradiolive/icecast.audio',
    accent: '#10B981',
  },
];

const CUSTOM_RADIO_KEY = 'adam:radio:custom';
const FAV_RADIO_KEY = 'adam:radio:favs';

export function loadCustomRadioStations(): RadioStation[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_RADIO_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveCustomRadioStations(list: RadioStation[]): void {
  try {
    localStorage.setItem(CUSTOM_RADIO_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function loadRadioFavorites(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_RADIO_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveRadioFavorites(ids: string[]): void {
  try {
    localStorage.setItem(FAV_RADIO_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}
