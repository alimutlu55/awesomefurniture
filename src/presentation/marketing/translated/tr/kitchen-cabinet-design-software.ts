import type { Guide } from '../../guide-types';

/** Turkish version of the English 'kitchen-cabinet-design-software' page (modular kitchen cabinet planner). */
export const page: Guide = {
  slug: 'tr/mutfak-dolabi-tasarim-programi', lang: 'tr', translationOf: 'kitchen-cabinet-design-software',
  label: 'Mutfak dolabı tasarım programı',
  title: 'Mutfak Dolabı Tasarım Programı: Ücretsiz 3D | FurniDraw',
  description: 'Mutfak dolabı tasarım programı: modüler alt, üst ve boy dolapları tarayıcında 3D planla. '
    + 'Tezgâh, baza ve atölye kesim listeleriyle mutfağını tasarla.',
  eyebrow: 'MODÜLER MUTFAK DOLABI PLANLAMA VE 3D CAD',
  heading: 'Mutfak dolabı tasarım programı.\nAlt, üst ve boy dolapları 3D planla.',
  intro: 'Modüler alt, üst ve boy mutfak dolaplarını tarayıcında planla. '
    + 'Kesintisiz tezgâh ve bazalar tasarla, beyaz eşya boşluklarını kontrol et ve atölyeye hazır çizimleri dışa aktar.',
  shape: 'regular',
  sections: [
    {
      title: '2D ve 3D mutfak yerleşimi planlama.',
      body: 'Önce mutfağının duvarlarını çiz, kapı ve pencereleri yerleştir, su ve elektrik bağlantılarını işaretle. '
        + 'Kat planı ile 3D görünümü eşzamanlı tutmak için [ücretsiz 2D/3D oda planlayıcı (İngilizce)](/2d-3d-room-planner/) '
        + 'ile çalış; böylece geçiş boşluklarını ve beyaz eşyalara erişimi kontrol edersin.',
    },
    {
      title: 'Modüler alt, üst ve boy dolapları yapılandır.',
      body: 'Mutfak dizilerini standart modüler dolap gövdeleriyle kur: 600 mm, 800 mm ve 1000 mm alt dolaplar; '
        + 'boy kiler dolapları ve beyaz eşya kabinleri; 720 mm veya 900 mm üst dolaplar. Gövdeler kesintisiz bir tezgâhı ve '
        + 'içeri çekilmiş bazayı paylaşır. Ergonomi için [mutfak yerleşimi planlama rehberi (İngilizce)](/guides/kitchen-layout-planning/) '
        + 'yol gösterir.',
      list: [
        'Ayarlanabilir çekmeceli, raflı ve çekmeli düzenleyicili modüler alt dolaplar.',
        'Çekmeli depolamalı boy kiler dolapları, buzdolabı ve fırın için kabinler.',
        'Kesintisiz tezgâh boyları ve doğru ayar yükseklikleriyle içeri çekilmiş baza dizileri.',
      ],
    },
    {
      title: 'Kapaklar, çekmece sistemleri ve donanım boşlukları.',
      body: 'Modern düz kapaklar ya da klasik Shaker profilleri arasından seç. Çekmeceleri alttan montajlı raylarla, '
        + 'kapakları gizli Avrupa tipi menteşelerle yapılandır. FurniDraw her kapağı ve çekmeceyi gerçek yolunda açar, '
        + 'yanındaki çekmeceye ya da duvara çarpmayan menteşeyi seçer; çizimler de açık bir kapağın nerede duvara, başka '
        + 'bir dolaba ya da oda kapısına değeceği konusunda uyarır.',
    },
    {
      title: 'Ölçülü dolap çizimleri ve atölye kesim listeleri.',
      body: 'Tam mutfak görünüşleri, üstten montaj planları ve gövdeler, raflar ve kapaklar için bitmiş panel ölçülerini veren '
        + 'parça listeleri oluştur. Tarayıcında ücretsiz tasarla; planları mobilya ustana ya da mutfak montajcına verirken '
        + 'kullanılan dışa aktarma kredileri için [fiyatlar (İngilizce)](/pricing/) sayfasına bak.',
    },
  ],
  faqs: [
    [
      'Mutfak dolabı dizilerini hem 2D hem 3D planlayabilir miyim?',
      'Evet. Ölçü kontrolü için hassas bir 2D kat planı ile yüzeyleri, kapak açılışlarını ve odanın genel oranlarını '
        + 'incelemek için etkileşimli bir 3D model arasında geçiş yapabilirsin.',
    ],
    [
      'Tezgâh ve baza birden fazla dolapta nasıl çalışır?',
      'Yan yana duran alt dolaplar kendiliğinden kesintisiz bir tezgâhı ve kesintisiz bir baza hattını paylaşır. Dizide bir dolap '
        + 'eklediğinde, çıkardığında ya da boyutunu değiştirdiğinde tezgâh ve baza otomatik olarak güncellenir.',
    ],
    [
      'Mutfak dolapları için kesim listesi ve panel ölçüleri dahil mi?',
      'Evet. Atölye dokümanları her gövde yanı, alt panel, üst kayıt, raf ve kapak paneli için bitmiş parça ölçülerini veren '
        + 'kapsamlı bir kesim listesi sunar.',
    ],
    [
      'Dolap derinliklerini ve genişliklerini özelleştirebilir miyim?',
      'Evet. Dolap genişliklerini, derinliklerini ve yüksekliklerini özel nişlere, dar dizilere ya da standart dışı beyaz eşya '
        + 'ölçülerine göre parametrik olarak ayarlayabilirsin.',
    ],
    [
      'Program köşe dolap boşluklarını kontrol ediyor mu?',
      'Evet. FurniDraw, alt çekmecelerin ve menteşeli kapakların yandaki kulplara çarpmaması için köşe mesafesi kurallarını uygular.',
    ],
    [
      'CNC makineleri için delik planları dahil mi?',
      'Her kapağın, menteşe çanak delikleri ve kulp delikleri ölçülendirilmiş kendi çizim sayfası vardır; Üret de '
        + 'gövde deliklerini System 32 aralığına ve 37 mm hattına göre yerleştirir. Ham CNC G-kodu ve CAM makine '
        + 'dosyaları dahil değildir.',
    ],
  ],
};
