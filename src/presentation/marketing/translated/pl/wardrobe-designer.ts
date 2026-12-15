import type { Guide } from '../../guide-types';

/** Polish version of the English 'wardrobe-designer' page (online fitted wardrobe designer). */
export const page: Guide = {
  slug: 'pl/projektowanie-szafy-online',
  lang: 'pl',
  translationOf: 'wardrobe-designer',
  label: 'Projektowanie szafy online',
  title: 'Konfigurator szafy na wymiar: projekt szafy online w 3D | FurniDraw',
  description: 'Konfigurator szafy na wymiar online, bezpłatnie na start. Zaprojektuj w 3D szafę wnękową do pokoju '
    + 'i pobierz rysunki z wymiarami i listę formatek dla stolarza.',
  eyebrow: 'PROJEKTOWANIE SZAF NA WYMIAR I ZABUDÓW WNĘKOWYCH',
  heading: 'Zaprojektuj szafę na wymiar online.\nDarmowy konfigurator szaf 3D.',
  intro: 'Konfigurator szaf w przeglądarce: wpisz wymiary pomieszczenia i to, co chcesz w nim przechowywać. '
    + 'FurniDraw zaproponuje drążki, szuflady i półki, które dowolnie przestawisz w 3D.',
  shape: 'regular',
  sections: [
    {
      title: 'Jak samodzielnie zaprojektować szafę online.',
      body: 'Nie potrzebujesz doświadczenia z programami CAD ani niczego nie instalujesz. Zacznij od miejsca – pomoże Ci nasz '
        + '[poradnik, jak zmierzyć wnękę pod szafę (po angielsku)](/guides/measure-for-a-fitted-wardrobe/) – a potem dopasuj do niego szafę.',
      list: [
        'Wpisz szerokość, wysokość i głębokość miejsca na szafę.',
        'Policz swoje ubrania i pozwól, by Auto design zaproponował układ wnętrza, albo sam dodaj drążki, półki i szuflady.',
        'Wybierz rodzaj drzwi, wykończenie i uchwyty, a potem obejrzyj efekt w 3D.',
        'Pobierz rysunki z wymiarami i listę formatek do cięcia dla stolarza.',
      ],
    },
    {
      title: 'Planer układu szafy dopasowany do Twojego pokoju.',
      body: 'W FurniDraw zaprojektujesz szafę od ściany do ściany i od podłogi do sufitu, dopasowaną do dokładnych wymiarów pomieszczenia. '
        + 'W odróżnieniu od zwykłych planerów wnętrz, które ustawiają sztywne, gotowe bryły, nasz silnik buduje parametryczną konstrukcję '
        + 'z typowych płyt korpusu 18 mm, pleców 6 mm wpuszczonych w korpus i cokołów, które możesz dostosować. Głębokości, wysokości drążków '
        + 'i odstępy między półkami znajdziesz w poradniku o [standardowych wymiarach szaf (po angielsku)](/guides/standard-wardrobe-dimensions/).',
    },
    {
      title: 'Szafa wnękowa zaprojektowana pod to, co naprawdę masz.',
      body: 'Powiedz planerowi, co chcesz przechowywać: policz koszule, marynarki, długie płaszcze, złożone swetry i pary butów. '
        + 'Algorytm automatycznego układu FurniDraw zaproponuje zoptymalizowane wnętrze z odpowiednią wysokością pod drążkiem '
        + '(1050 mm na krótkie ubrania, 1600 mm na długie płaszcze).',
      list: [
        'Automatyczny podział szafy na sekcje według ilości ubrań i zasięgu ręki.',
        'Osobne strefy w pionie na koszule, sukienki, złożone swetry i buty.',
        'Drzwi i szuflady otwierają się w 3D po swoim prawdziwym torze, więc widzisz, czy szuflada wewnętrzna mija '
          + 'drzwi.',
      ],
    },
    {
      title: 'Szafa na wymiar czy wnękowa: projekt pod Twoją przestrzeń.',
      body: '„Szafa na wymiar”, „szafa wnękowa” i „zabudowa” zwykle oznaczają to samo: szafę, która wypełnia przestrzeń między ścianami, '
        + 'podłogą i sufitem, zamiast stać przed nimi. Nietypowe pomieszczenia mają własne punkty startu: '
        + '[projektowanie szafy we wnęce (po angielsku)](/alcove-wardrobe-designer/), '
        + '[projektowanie szafy pod skosem (po angielsku)](/sloped-ceiling-wardrobe-designer/) '
        + 'i [szafa pod schodami](/pl/szafa-pod-schodami/). Całą garderobę zaplanujesz w '
        + '[planerze garderoby (po angielsku)](/walk-in-closet-planner/).',
    },
    {
      title: 'Fronty, wykończenia korpusu i miejsce na okucia.',
      body: 'Wybieraj spośród frontów gładkich (Slab), Shaker, profilowanych (Profiled) i Rail, z realistycznymi dekorami drewna '
        + 'i matowymi laminatami. Program pilnuje zasad montażu okuć: standardowe zawiasy 110° w zwykłych sekcjach i '
        + '[zawiasy 155° typu zero protrusion (po angielsku)](/guides/cabinet-hinge-types-guide/) tam, gdzie wewnętrzne szuflady '
        + 'muszą swobodnie wysunąć się obok otwartych drzwi.',
    },
    {
      title: 'Od projektu szafy do rysunków, z których stolarz zbuduje mebel.',
      body: 'Pobierz kompletną dokumentację techniczną gotową do CAD: widoki z przodu, przekroje, zestawienie formatek do cięcia '
        + 'i listę okuć. Przekaż ją bezpośrednio stolarzowi lub lokalnemu warsztatowi. Projektujesz w przeglądarce w 100% za darmo; '
        + 'zgodnie z przejrzystym [cennikiem (po angielsku)](/pricing/) płacisz tylko za eksport rysunków lub wizualizacji AI.',
    },
    {
      title: 'Przykład: szafa na wymiar 2,4 m zaplanowana z listy ubrań.',
      body: 'Daliśmy Auto design miejsce o szerokości 240 cm, wysokości 240 cm i głębokości 60 cm oraz typową listę: '
        + '24 koszule i marynarki, 6 długich płaszczy i sukienek, 12 par spodni, 30 złożonych rzeczy, 8 par butów i 30 drobiazgów. '
        + 'Najlepsza propozycja ma cztery sekcje i strefę półek na górze na rzeczy sezonowe. '
        + 'Przykład pokazany powyżej mieści całą listę.',
      list: [
        'Sekcja 1 (51 cm): drążek na długie ubrania – płaszcze i sukienki.',
        'Sekcja 2 (60 cm): dwie szuflady, nad nimi drążek na koszule.',
        'Sekcja 3 (60 cm): dwie szuflady, szuflada na drobiazgi i pięć półek na buty.',
        'Sekcja 4 (60 cm): szuflada i dwie półki, nad nimi drążek na koszule.',
      ],
    },
  ],
  faqs: [
    [
      'Czy mogę za darmo zaprojektować szafę online?',
      'Tak. Możesz planować pomieszczenia, projektować szafy na wymiar, zmieniać wyposażenie wnętrza i zapisywać wersje robocze '
        + 'w przeglądarce całkowicie za darmo, bez podawania danych płatniczych i bez zakładania konta.',
    ],
    [
      'Jakie rodzaje frontów i zawiasów są dostępne?',
      'Studio ma fronty Slab, Shaker, Profiled i Rail, a także standardowe zawiasy 110°, szerokokątne zawiasy 155° typu zero protrusion '
        + 'do szuflad wewnętrznych, zawiasy 170° oraz drzwi wpuszczane w korpus.',
    ],
    [
      'Czy stolarz zbuduje szafę z tych rysunków?',
      'Tak. Eksportowana dokumentacja zawiera zwymiarowane widoki, przekroje korpusów, zestawienia okuć i listę formatek '
        + 'w wymiarach gotowych, przygotowane z myślą o zawodowych stolarzach.',
    ],
    [
      'Jak FurniDraw radzi sobie z krzywymi ścianami i sufitem?',
      'Możesz dodać blendy do docięcia (zwykle o szerokości 25–40 mm) po lewej, po prawej i u góry. '
        + 'Stolarz docina je na miejscu do nierówności ścian i listew przypodłogowych.',
    ],
    [
      'Czy muszę pobierać lub instalować jakiś program?',
      'Nie. FurniDraw działa w całości w przeglądarce na komputerze, laptopie, tablecie lub telefonie z obsługą WebGL.',
    ],
  ],
};
