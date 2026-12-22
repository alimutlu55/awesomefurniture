import type { Guide } from '../../guide-types';

/** Turkish version of the English 'under-stairs-wardrobe' page (under stairs wardrobe designer). */
export const page: Guide = {
  slug: 'tr/merdiven-alti-dolap', lang: 'tr', translationOf: 'under-stairs-wardrobe',
  label: 'Merdiven altı dolap tasarımı',
  title: 'Merdiven Altı Dolap Tasarımı: Ücretsiz 3D Plan | FurniDraw',
  description: 'Merdiven altı dolap ve gardırobunu 3D tasarla, ücretsiz başla. Eğimin altına mont, ayakkabı ve çekmeceleri '
    + 'sığdır; ölçülü çizim ve kesim listesi al.',
  eyebrow: 'MERDİVEN ALTI DEPOLAMA PLANLAMA',
  heading: 'Merdiven altı dolap tasarımı.\nEğimli dolabını 3D planla.',
  intro: 'Merdivenin altındaki değerlendirmesi zor alanı gardıroba dönüştür. '
    + 'Eğimi ayarla, montlar, ayakkabılar ve çekmeceler için bölümler planla ve tam o şekle göre hazırlanmış çizimler al.',
  shape: 'under-stairs',
  sections: [
    {
      title: 'Merdiven altına gerçek eğimi takip eden bir dolap tasarla.',
      body: 'Merdivenin altındaki üçgen alan değerlidir ama değerlendirmesi zordur. '
        + "FurniDraw'da merdiven altı şekliyle başla ve dış hattını merdivenine göre ayarla; yüksek uçtaki düz sahanlık da buna dahil. "
        + 'Çatı katı ve çatı eğimi altındaki alanlar için [eğimli tavan gardırop tasarımı (İngilizce)](/sloped-ceiling-wardrobe-designer/) '
        + 'sayfasına da göz at.',
    },
    {
      title: 'Her yükseklik için merdiven altı dolap fikirleri.',
      body: 'Eğimin her kısmı farklı bir depolamaya uygundur; bu yüzden yüksekliğe göre planla. Otomatik tasarım da bu düzeni izler. '
        + 'Her bölümü üstündeki eğimin en alçak noktasına kadar doldurur; bu yüzden önerilerinde o noktanın üstündeki kama biçimli alan boş kalır.',
      list: [
        'Alçak uç: az yükseklik isteyen ayakkabı rafları.',
        'Orta kısım: kısa askıda gömlek ve ceketler ya da çekmeceler.',
        'Yüksek uç: tam boy paltolar ve elbiseler, üstünde mevsimlik eşyalar için yer.',
      ],
    },
    {
      title: "Örnek: merdiven altında 2 m'lik bir gardırop.",
      body: "Otomatik tasarıma 200 cm genişliğinde ve 60 cm derinliğinde, alçak uçta 69 cm'den 230 cm'ye yükselip sonra düz devam eden "
        + 'bir alan verdik; içine 8 gömlek ve ceket, 6 uzun palto, 10 katlanmış parça ve 10 çift ayakkabı sığmalıydı. İlk önerisi '
        + "katlanmış parçaların tamamını, uzun giysilerin yaklaşık %86'sını, ayakkabıların %75'ini ve gömlek ve ceketlerin %70'ini alıyor. "
        + 'Merdiven altı, düz bir gardıroptan daha az eşya alır; bu yüzden karar vermeden önce eşyalarını say.',
      list: [
        '1. bölüm (41 cm), en alçak: üç ayakkabı rafı.',
        '2. bölüm (50 cm): kısa askılık.',
        '3. bölüm (50 cm): iki çekmece ve altı ayakkabı rafı.',
        '4. bölüm (50 cm), en yüksek: tam boy askılık, üstünde raf alanı.',
      ],
    },
    {
      title: 'Eğimli tavanlar için ölçülü atölye çizimleri oluştur.',
      body: 'Merdiven altı dolaplar hassas açılı kesimler ve standart dışı kapak geometrileri ister. FurniDraw; eğim açılarını, '
        + 'sol ve sağ dikmelerdeki kesim yüksekliklerini ve iç raf seviyelerini gösteren ölçülü ön görünüşler oluşturur. '
        + 'Her panelin tam yerine oturması için bu çizimleri marangozuna ver.',
    },
    {
      title: 'Eğime göre traşlama ve merdiven taşıyıcılarındaki engeller.',
      body: 'Merdivenlerin alt yüzünde çoğu zaman çıkıntı yapan taşıyıcı kirişler, sıva köşe profilleri ve elektrik kabloları bulunur. '
        + 'Planlayıcı yan duvarlara, boşluktan daha geniş kesilen dolgu parçaları ekler; montajcı bunları yerinde duvara göre keser. '
        + 'Dolabın üstü eğimi dolgu parçası olmadan izler, bu yüzden merdiveni birkaç noktada ölç.',
    },
  ],
  faqs: [
    [
      'Merdiven altı dolap için merdiven eğimini nasıl ölçerim?',
      'Zemin genişliğini, yüksek uçtaki en büyük dikey yüksekliği ve eğim boyunca birkaç noktadaki yüksekliği ölç. '
        + "Tavan eğimini tam olarak belirlemek için bu ölçüleri FurniDraw'a gir.",
    ],
    [
      'Merdiven altında çekmeceleri askı borularıyla birleştirebilir miyim?',
      'Evet. Yüksek bölümlere askı boruları, daha alçak bölümlere çekmeceler ya da ayakkabı rafları koyabilirsin.',
    ],
    [
      'Merdiven altı dolabı kendim yapabilir miyim?',
      'Açılı panel kesmeye alışkınsan evet. Çizimler her eğimli kapak ve panelin iki yanındaki yüksekliği, kesim listesi de '
        + 'bitmiş ölçüleri verir. Kesmeden önce yerinde alınan ölçüleri bir marangoza kontrol ettir.',
    ],
    [
      'FurniDraw eğimli üst panelleri ve açılı kapakları hesaplıyor mu?',
      'Evet. Motor eğimli üst panelleri ve açılı kapakları, bunlara uygun menteşe yerleri ve kenar açılarıyla birlikte hesaplar.',
    ],
    [
      'Düzgün olmayan merdivenler için ne kadar tolerans bırakılmalı?',
      'Her yan duvarda, yerinde sıvaya göre kesilecek 30–50 mm genişliğinde bir dolgu parçası bırak. Eğimin altında dolgu parçası yoktur: '
        + 'yüksekliği birkaç noktada ölç, en düşüğüne göre tasarla ve orada ne kadar boşluk bırakılacağını ustana sor.',
    ],
  ],
};
