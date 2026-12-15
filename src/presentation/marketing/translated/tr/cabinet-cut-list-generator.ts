import type { Guide } from '../../guide-types';

/** Turkish version of the English 'cabinet-cut-list-generator' page (cabinet cut list generator). */
export const page: Guide = {
  slug: 'tr/kesim-listesi-programi', lang: 'tr', translationOf: 'cabinet-cut-list-generator',
  label: 'Kesim listesi programı',
  title: 'Dolap Kesim Listesi Programı: 3D Parça Listesi | FurniDraw',
  description: 'Kesim listesi programı: 3D dolap tasarımından doğru kesim ve parça listeleri çıkar. '
    + 'Bitmiş ölçüler, plaka kalınlıkları ve donanım adetleri bir arada.',
  eyebrow: 'DOLAP KESİM LİSTESİ PROGRAMI VE ATÖLYE PLANLARI',
  heading: 'Dolap kesim listesi programı.\n3D parçalar ve atölye listeleri.',
  intro: '3D dolap tasarımlarını doğru atölye kesim listelerine dönüştür. '
    + 'Parça parça ölçüleri, plaka kalınlıklarını, lif yönünü ve donanım adetlerini tek tıkla çıkar.',
  shape: 'regular',
  sections: [
    {
      title: '3D dolap tasarımlarını doğru atölye kesim listelerine dönüştür.',
      body: 'Elle yapılan kesim listesi hesapları aritmetik hatalara açıktır; sonuç boşa giden plakalar ve pahalı yeniden işçiliktir. '
        + "FurniDraw'un kesim listesi programı parça ölçülerini doğrudan 3D parametrik modelinden otomatik olarak çıkarır. "
        + 'İşleme payları için [dolap kesim listesi nasıl okunur rehberi (İngilizce)](/guides/read-a-cabinet-cutting-list/) yol gösterir.',
    },
    {
      title: 'Gövde panellerini, rafları, bölmeleri, kapakları ve arkalıkları takip et.',
      body: 'Oluşturulan parça listesi, parçaları montajdaki görevlerine ve malzeme kalınlığına göre mantıklı biçimde gruplar. '
        + '18 mm gövde panellerini (MDF, melaminli sunta ya da kontrplak) 6 mm arkalıklardan ve tezgâh plakalarından ayır. '
        + 'Adetler, bitmiş boylar ve bitmiş enler atölyede hızlı çalışmak için açıkça gösterilir.',
      list: [
        'Plaka malzemesine ve kalınlığına göre düzenlenmiş parça listesi.',
        'Doğrudan 2D görünüşlerle ve 3D görünümle eşleşen parça numaraları.',
        'Panel ebatlama makinesinde kesime ya da CNC optimizasyonuna hazır, tam bitmiş ölçüler.',
      ],
    },
    {
      title: 'Kenar işaretleri, lif yönü ve plaka kalınlıkları.',
      body: 'Dokümanlarımız bitmiş parça ölçülerini verir; Edges (Kenarlar) sütunu hangi uzun ve kısa kenarların bantlandığını işaretler. '
        + 'Her parça, boyu lif yönünde olacak şekilde listelenir; böylece ahşap desenli yüzeyler tutarlı kalır. '
        + 'Ölçüler bitmiş ölçülerdir; kesmeden önce kenar bandı payını düş.',
    },
    {
      title: 'Ölçülü CAD çizimlerini ve donanım listelerini dışa aktar.',
      body: 'Kesim listesinin yanında ölçülü atölye görünüşlerini, dolap kesitlerini ve kapsamlı bir donanım listesini indir. '
        + 'Şeffaf [fiyatlar (İngilizce)](/pricing/) sayesinde tamamen ücretsiz tasarlar, yalnızca dokümanları dışa aktarırken ödersin.',
    },
  ],
  faqs: [
    [
      'Kesim listesindeki ölçüler bitmiş ölçü mü, kaba kesim ölçüsü mü?',
      'FurniDraw bitmiş parça ölçülerini verir. Kesimden önce kenar bandı kalınlığı kadar düşüm gerekip gerekmediğini '
        + 'atölyene ya da plaka tedarikçine sor.',
    ],
    [
      'Kesim listesini plaka optimizasyon programına aktarabilir miyim?',
      'Evet. Parça listesi, plaka yerleşim ve kesim optimizasyon programlarına girilebilecek temiz ölçü verileri sunar.',
    ],
    [
      'Kesim listesi arkalık kanallarını ve lambalarını hesaba katıyor mu?',
      "Gövde derinlikleri ve arkalık ölçüleri, arkada bir lambaya ya da kanala geçen 6 mm'lik arkalık paneline göre hesaplanır.",
    ],
    [
      'Kesim listesi programı ücretsiz mi?',
      'Dolaplarını tasarlayıp parça listelerini tarayıcıda ücretsiz görebilirsin. Resmi PDF atölye dokümanlarını dışa aktarmak '
        + 'uygun fiyatlı krediler kullanır.',
    ],
  ],
};
