import type { Guide } from '../../guide-types';

/** Polish version of the English 'kitchen-cabinet-design-software' page (modular kitchen cabinet planner). */
export const page: Guide = {
  slug: 'pl/projektowanie-kuchni-online',
  lang: 'pl',
  translationOf: 'kitchen-cabinet-design-software',
  label: 'Program do projektowania kuchni',
  title: 'Program do projektowania kuchni: konfigurator 3D online | FurniDraw',
  description: 'Program do projektowania kuchni online w 3D, w przeglądarce. Zaplanuj szafki dolne, górne i wysokie '
    + 'z blatem i cokołem oraz listę formatek dla warsztatu.',
  eyebrow: 'PROJEKTOWANIE KUCHNI MODUŁOWYCH I CAD 3D',
  heading: 'Program do projektowania kuchni.\nSzafki dolne, górne i wysokie w 3D.',
  intro: 'Zaplanuj modułowe szafki kuchenne – dolne, górne i wysokie – w przeglądarce. '
    + 'Zaprojektuj ciągły blat i cokół, sprawdź wnęki na sprzęt AGD i pobierz rysunki gotowe dla warsztatu.',
  shape: 'regular',
  sections: [
    {
      title: 'Planer kuchni w 2D i 3D.',
      body: 'Zacznij od narysowania obrysu kuchni, ustawienia drzwi i okien oraz zaznaczenia przyłączy wody i prądu. '
        + 'W naszym [darmowym planerze pomieszczeń 2D/3D (po angielsku)](/2d-3d-room-planner/) rzut i widok 3D zmieniają się razem, '
        + 'więc sprawdzisz szerokość przejść i dostęp do urządzeń.',
    },
    {
      title: 'Modułowe szafki dolne, górne i wysokie.',
      body: 'Zabudowę kuchenną składasz z typowych modułowych korpusów: szafek dolnych 600, 800 i 1000 mm, '
        + 'wysokich słupków spiżarnianych i do zabudowy AGD oraz szafek górnych 720 lub 900 mm. Korpusy mają wspólny, '
        + 'ciągły blat i cofnięty cokół. O ergonomii przeczytasz w naszym '
        + '[poradniku planowania układu kuchni (po angielsku)](/guides/kitchen-layout-planning/).',
      list: [
        'Modułowe szafki dolne z regulowanymi szufladami, półkami i wysuwanymi organizerami.',
        'Wysokie słupki spiżarniane z wysuwanym wnętrzem oraz zabudowa lodówki i piekarnika.',
        'Ciągły blat i cofnięty cokół na całej długości zabudowy, z dokładną wysokością po wypoziomowaniu.',
      ],
    },
    {
      title: 'Fronty, szuflady i miejsce na okucia.',
      body: 'Wybierz nowoczesne fronty gładkie albo klasyczne fronty w stylu shaker. Ustaw szuflady na prowadnicach '
        + 'montowanych pod szufladą i ukryte zawiasy puszkowe. FurniDraw otwiera każde drzwi i każdą szufladę po ich '
        + 'prawdziwym torze, dobiera zawias, który mija szufladę wysuwaną lub ścianę obok, a rysunki ostrzegają, gdzie '
        + 'otwarte drzwi uderzyłyby w ścianę, inną szafkę albo drzwi pokoju.',
    },
    {
      title: 'Rysunki szafek z wymiarami i lista formatek dla warsztatu.',
      body: 'Wygeneruj pełne widoki ścian kuchni, rzut montażowy z góry i zestawienie elementów z wymiarami gotowych formatek '
        + 'korpusów, półek i frontów. Projektujesz w przeglądarce za darmo; sprawdź w [cenniku (po angielsku)](/pricing/) '
        + 'kredyty na eksport, gdy przekazujesz plany stolarzowi lub monterowi kuchni.',
    },
  ],
  faqs: [
    [
      'Czy mogę planować zabudowę kuchenną w 2D i 3D?',
      'Tak. Możesz przełączać się między dokładnym rzutem 2D do sprawdzania wymiarów a interaktywnym modelem 3D, '
        + 'w którym obejrzysz wykończenia, otwieranie drzwi i proporcje całego pomieszczenia.',
    ],
    [
      'Jak działają blat i cokół przy wielu szafkach?',
      'Sąsiednie szafki dolne automatycznie dzielą ciągły blat i nieprzerwaną linię cokołu, które same się aktualizują, '
        + 'gdy dodajesz, usuwasz lub zmieniasz rozmiar szafki w ciągu zabudowy.',
    ],
    [
      'Czy dostanę listę formatek i wymiary płyt dla szafek kuchennych?',
      'Tak. Dokumentacja warsztatowa zawiera pełną listę formatek w wymiarach gotowych dla każdego boku korpusu, '
        + 'wieńca dolnego, trawersu górnego, półki i frontu.',
    ],
    [
      'Czy mogę zmienić głębokość i szerokość szafek?',
      'Tak. Szerokość, głębokość i wysokość szafek zmieniasz parametrycznie, dopasowując je do wnęk, wąskich ciągów '
        + 'lub nietypowych wymiarów urządzeń AGD.',
    ],
    [
      'Czy program sprawdza miejsce przy szafkach narożnych?',
      'Tak. FurniDraw stosuje zasady odsunięcia w narożnikach, by szuflady szafek dolnych i drzwi na zawiasach mijały sąsiednie uchwyty.',
    ],
    [
      'Czy dostanę plany wierceń dla maszyn CNC?',
      'Każde drzwi mają własny arkusz rysunku ze zwymiarowanymi otworami pod puszki zawiasów i uchwyty, a '
        + '„Wykonanie” rozmieszcza otwory w korpusie w rastrze System 32, na linii 37 mm. Kod G dla CNC i pliki '
        + 'maszynowe CAM nie są dołączone.',
    ],
  ],
};
