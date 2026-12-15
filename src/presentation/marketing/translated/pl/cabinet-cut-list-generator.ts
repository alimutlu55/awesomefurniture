import type { Guide } from '../../guide-types';

/** Polish version of the English 'cabinet-cut-list-generator' page (cabinet cut list generator). */
export const page: Guide = {
  slug: 'pl/lista-formatek-rozkroj',
  lang: 'pl',
  translationOf: 'cabinet-cut-list-generator',
  label: 'Generator listy formatek',
  title: 'Lista formatek do rozkroju płyt z projektu 3D | FurniDraw',
  description: 'Generator listy formatek do szafek: z projektu 3D dostajesz zestawienie elementów do rozkroju płyt, '
    + 'wymiary gotowe, grubości płyt i liczbę okuć.',
  eyebrow: 'GENERATOR LISTY FORMATEK I PLANY WARSZTATOWE',
  heading: 'Generator listy formatek.\nElementy z 3D i zestawienia dla warsztatu.',
  intro: 'Zamień projekt szafek w 3D w dokładną listę formatek dla warsztatu. '
    + 'Wymiary każdego elementu, grubości płyt, kierunek słojów i liczba okuć – jednym kliknięciem.',
  shape: 'regular',
  sections: [
    {
      title: 'Z projektu szafek w 3D do dokładnej listy formatek.',
      body: 'Ręczne liczenie formatek łatwo kończy się błędem w rachunkach, a to oznacza zmarnowane płyty i kosztowne poprawki. '
        + 'Generator FurniDraw wylicza wymiary elementów automatycznie, prosto z parametrycznego modelu 3D. '
        + 'Naddatki na obróbkę omawia nasz poradnik [jak czytać listę formatek (po angielsku)](/guides/read-a-cabinet-cutting-list/).',
    },
    {
      title: 'Boki, półki, przegrody, fronty i plecy w jednym zestawieniu.',
      body: 'Wygenerowana lista elementów porządkuje części według roli w montażu i grubości materiału. '
        + 'Odróżnisz płyty korpusu 18 mm (MDF, płyta laminowana lub sklejka) od pleców 6 mm i blatów. '
        + 'Ilości, długości i szerokości gotowe są podane czytelnie, co usprawnia pracę w warsztacie.',
      list: [
        'Zestawienie elementów uporządkowane według materiału i grubości płyty.',
        'Oznaczenia części powiązane bezpośrednio z rysunkami 2D i widokami 3D.',
        'Dokładne wymiary gotowe, przygotowane do cięcia na pile formatowej lub optymalizacji rozkroju na CNC.',
      ],
    },
    {
      title: 'Oznaczenia obrzeży, kierunek słojów i grubości płyt.',
      body: 'Dokumentacja podaje wymiary gotowe elementów, a kolumna obrzeży zaznacza, które dłuższe i krótsze krawędzie są oklejone. '
        + 'Każda część ma długość podaną wzdłuż słojów, więc dekory drewnopodobne układają się spójnie. '
        + 'Wymiary są gotowe, więc przed cięciem odejmij grubość obrzeża.',
    },
    {
      title: 'Rysunki CAD z wymiarami i zestawienie okuć.',
      body: 'Oprócz listy formatek pobierzesz zwymiarowane widoki warsztatowe, przekroje szafek i pełne zestawienie okuć. '
        + 'Dzięki przejrzystemu [cennikowi (po angielsku)](/pricing/) projektujesz całkowicie za darmo i płacisz tylko za eksport dokumentacji.',
    },
  ],
  faqs: [
    [
      'Czy wymiary na liście formatek są gotowe, czy z naddatkiem?',
      'FurniDraw podaje wymiary gotowe elementów. Zapytaj warsztat lub dostawcę płyt, czy przed cięciem trzeba odjąć grubość obrzeża.',
    ],
    [
      'Czy mogę przenieść listę formatek do programu do rozkroju płyt?',
      'Tak. Lista elementów zawiera czyste dane wymiarowe, które wprowadzisz do programu do rozkroju i optymalizacji cięcia płyt.',
    ],
    [
      'Czy lista uwzględnia wpust lub felc na plecy?',
      'Głębokości korpusów i wymiary pleców są liczone z uwzględnieniem pleców 6 mm osadzonych we wpuście lub felcu z tyłu korpusu.',
    ],
    [
      'Czy generator listy formatek jest darmowy?',
      'Projektowanie szafek i przeglądanie listy elementów w przeglądarce jest bezpłatne. '
        + 'Eksport oficjalnej dokumentacji warsztatowej w PDF wymaga niedrogich kredytów.',
    ],
  ],
};
