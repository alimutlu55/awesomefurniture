import type { Guide } from '../../guide-types';

/** Turkish version of the English 'wardrobe-designer' page (online fitted wardrobe designer). */
export const page: Guide = {
  slug: 'tr/gardirop-tasarim-programi', lang: 'tr', translationOf: 'wardrobe-designer',
  label: 'Online gardırop tasarımı',
  title: 'Gardırop Tasarım Programı: Ücretsiz Online 3D | FurniDraw',
  description: 'Ücretsiz gardırop tasarım programı: özel ölçü gömme gardırobunu odana göre online 3D tasarla, '
    + 'ustan için ölçülü çizimler ve kesim listesi al.',
  eyebrow: 'GÖMME VE ÖZEL ÖLÇÜ GARDIROP PLANLAMA',
  heading: 'Gardırobunu online tasarla.\nÜcretsiz 3D gardırop tasarım programı.',
  intro: 'Odanın ölçülerini ve neler saklayacağını gir. FurniDraw askı boruları, çekmeceler ve raflar önerir; '
    + 'sen de hepsini 3D olarak yeniden düzenlersin.',
  shape: 'regular',
  sections: [
    {
      title: 'Kendi gardırobunu online nasıl tasarlarsın?',
      body: 'CAD bilgisine ya da program indirmeye gerek yok. İşe alanı ölçerek başla; bunun için '
        + '[gömme gardırop ölçü alma rehberi (İngilizce)](/guides/measure-for-a-fitted-wardrobe/) yol gösterir. '
        + 'Sonra gardırobu bu alana göre şekillendir.',
      list: [
        'Alanın genişliğini, yüksekliğini ve derinliğini gir.',
        'Giysilerini say ve Otomatik tasarım bir yerleşim önersin ya da askı borularını, rafları ve çekmeceleri kendin ekle.',
        'Kapak modelini, malzemeyi ve kulpları seç, ardından sonucu 3D olarak kontrol et.',
        'Ustan için ölçülü çizimleri ve kesim listesini dışa aktar.',
      ],
    },
    {
      title: 'Odanın tam ölçüsüne göre çalışan gardırop planlama aracı.',
      body: 'FurniDraw ile duvardan duvara ve yerden tavana, odanın ölçülerine tam uyan gömme gardıroplar tasarlarsın. '
        + 'Hazır, sabit blokları yerleştiren genel oda planlayıcılarının aksine motorumuz; standart 18 mm gövde panelleri, '
        + 'içeri alınmış 6 mm arkalıklar ve ayarlanabilir bazalarla parametrik bir dolap yapısı kurar. Derinlikler, askı '
        + 'yükseklikleri ve raf aralıkları için [standart gardırop ölçüleri (İngilizce)](/guides/standard-wardrobe-dimensions/) '
        + 'rehberine göz at.',
    },
    {
      title: 'Gömme gardırobunu sahip olduğun eşyalara göre tasarla.',
      body: 'Planlayıcıya neler saklaman gerektiğini söyle: gömleklerini, ceketlerini, uzun paltolarını, katlanmış kazaklarını '
        + "ve ayakkabılarını çift çift say. FurniDraw'un otomatik yerleşim algoritması, uygun askı yükseklikleriyle "
        + '(kısa askı için 1050 mm, uzun paltolar için 1600 mm) en iyi hale getirilmiş bir iç düzen önerir.',
      list: [
        'Giysi listesine ve uzanma mesafesine göre otomatik bölüm ayırma.',
        'Gömlekler, elbiseler, katlanmış triko ve ayakkabılar için ayrı dikey alanlar.',
        "Kapaklar ve çekmeceler 3D'de gerçek yollarında açılır; iç çekmecenin kapaklara takılmadan geçip geçmediğini "
          + "görürsün.",
      ],
    },
    {
      title: 'Gömme gardırop: elindeki alana göre tasarla.',
      body: 'Gömme gardırop, duvarların önünde duran değil; duvarlar, zemin ve tavan arasındaki alanı dolduracak şekilde '
        + 'yapılan gardıroptur. Zor odalar için ayrı başlangıç noktaları var: '
        + '[niş gardırop tasarımı (İngilizce)](/alcove-wardrobe-designer/), '
        + '[eğimli tavan gardırop tasarımı (İngilizce)](/sloped-ceiling-wardrobe-designer/) ve '
        + '[merdiven altı dolap tasarımı](/tr/merdiven-alti-dolap/). Bütün bir giyinme odası için '
        + '[giyinme odası planlayıcısı (İngilizce)](/walk-in-closet-planner/) işine yarar.',
    },
    {
      title: 'Kapak modelleri, gövde malzemeleri ve donanım boşlukları.',
      body: 'Düz (Slab), Shaker, Profilli ve çıtalı (Rail) kapak modellerini gerçekçi ahşap desenleri ve mat laminelerle dene. '
        + 'Program donanım boşluğu kurallarını uygular: normal bölümlerde 110° standart menteşeler, iç çekmecelerin açık '
        + 'kapakların yanından engelsiz kayması gereken yerlerde '
        + '[155° sıfır çıkıntılı menteşeler (İngilizce)](/guides/cabinet-hinge-types-guide/).',
    },
    {
      title: 'Gardırop tasarım programından ustanın yapabileceği çizimlere.',
      body: "Ön görünüşler, kesitler, panel kesim tabloları ve donanım listeleri içeren, CAD'e hazır kapsamlı teknik çizimleri "
        + 'dışa aktar. Bu net çizim setlerini doğrudan marangozuna ya da ustana ver. Tarayıcında %100 ücretsiz tasarla; '
        + 'şeffaf [fiyatlar (İngilizce)](/pricing/) yalnızca çizimleri veya yapay zekâ görsellerini dışa aktarırken geçerlidir.',
    },
    {
      title: 'Örnek: giysi sayısından planlanan 2,4 m gömme gardırop.',
      body: 'Otomatik tasarıma 240 cm genişliğinde, 240 cm yüksekliğinde ve 60 cm derinliğinde bir alan ve tipik bir eşya listesi '
        + 'verdik: 24 gömlek ve ceket, 6 uzun palto ve elbise, 12 pantolon, 30 katlanmış parça, 8 çift ayakkabı ve 30 küçük eşya. '
        + 'İlk önerisi dört bölümden oluşuyor; en üstte mevsimlik eşyalar için boydan boya bir raf alanı var. '
        + 'Yukarıda gösterilen örnek listenin tamamını alıyor.',
      list: [
        '1. bölüm (51 cm): paltolar ve elbiseler için tam boy askılık.',
        '2. bölüm (60 cm): iki çekmece, üstünde gömlek askılığı.',
        '3. bölüm (60 cm): iki çekmece, bir küçük eşya çekmecesi ve beş ayakkabı rafı.',
        '4. bölüm (60 cm): bir çekmece ve iki raf, üstünde gömlek askılığı.',
      ],
    },
  ],
  faqs: [
    [
      'Kendi gardırobumu online ve ücretsiz tasarlayabilir miyim?',
      'Evet. Odaları planlayabilir, özel ölçü gardırop oluşturabilir, iç donanımları ayarlayabilir ve taslaklarını tarayıcında '
        + 'kaydedebilirsin; ödeme bilgisi girmeden ya da hesap açmadan, tamamen ücretsiz.',
    ],
    [
      'Hangi kapak modelleri ve menteşe tipleri destekleniyor?',
      'Stüdyoda Düz (Slab), Shaker, Profilli ve çıtalı (Rail) kapaklar var. Bunların yanında standart 110° menteşeler, '
        + 'iç çekmeceler için geniş açılı 155° sıfır çıkıntılı menteşeler, 170° menteşeler ve gövde içine oturan (inset) '
        + 'kapak seçenekleri bulunur.',
    ],
    [
      'Bir marangoz ya da usta bu çizimlerle gardırobu yapabilir mi?',
      'Evet. Dışa aktarılan dokümanlarda ölçülü görünüşler, dolap kesitleri, donanım listeleri ve bitmiş parça ölçüleriyle '
        + 'kesim listeleri bulunur; hepsi profesyonel mobilya ustaları için düzenlenmiştir.',
    ],
    [
      'FurniDraw eğri duvarları ve tavanları nasıl ele alıyor?',
      'Sol, sağ ve üst kenarlara genellikle 30–50 mm genişliğinde dolgu parçaları ekleyebilirsin. Ustan bu dolguları yerinde, '
        + 'duvardaki eğrilikleri ve süpürgelikleri takip edecek şekilde keser.',
    ],
    [
      'Bir program indirmem ya da kurmam gerekiyor mu?',
      'Hayır. FurniDraw tamamen web tarayıcında çalışır: WebGL destekli masaüstü, dizüstü bilgisayar, tablet veya telefonda.',
    ],
  ],
};
