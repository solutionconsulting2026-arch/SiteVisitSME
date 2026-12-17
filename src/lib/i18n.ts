import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
  en: {
    translation: {
      app: {
        confidential: 'Bank internal · Confidential',
        title: 'SME Site Visit',
        startVisit: 'Start visit',
        resumeVisit: 'Continue visit',
      },
      sections: {
        details: 'Visit details',
        locations: 'Locations & premises',
        photos: 'Photos & annotation',
        flq: 'Forced Labour Questionnaire',
        queries: 'Valuation & covenants',
        recommend: 'Recommendation & risk',
        review: 'Review, sign-off & submit',
      },
    },
  },
  ms: {
    translation: {
      app: {
        confidential: 'Dalaman Bank · Sulit',
        title: 'Lawatan Tapak PKS',
        startVisit: 'Mula lawatan',
        resumeVisit: 'Teruskan lawatan',
      },
      sections: {
        details: 'Butiran lawatan',
        locations: 'Lokasi & premis',
        photos: 'Foto & anotasi',
        flq: 'Soal Selidik Buruh Paksa',
        queries: 'Pertanyaan & kovenan',
        recommend: 'Cadangan & risiko',
        review: 'Semak, tandatangan & hantar',
      },
    },
  },
  zh: {
    translation: {
      app: {
        confidential: '银行内部 · 机密',
        title: '中小企业实地考察',
        startVisit: '开始考察',
        resumeVisit: '继续考察',
      },
      sections: {
        details: '考察详情',
        locations: '地点与场所',
        photos: '照片与标注',
        flq: '强迫劳动问卷 (FLQ)',
        queries: '流水核查与契约',
        recommend: '审批建议与风险评级',
        review: '复核、签署并提交',
      },
    },
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', (lng) => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lng;
  }
});

export default i18n;
