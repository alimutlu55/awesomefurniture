import type { Guide } from '../../guide-types';

/** Polish version of the English 'furniture-technical-drawings' page (automatic furniture drawings from the 3D design). */
export const page: Guide = {
  slug: 'pl/automatyczne-rysunki-meblowe',
  lang: 'pl',
  translationOf: 'furniture-technical-drawings',
  label: 'Automatyczne rysunki meblowe',
  title: 'Automatyczne rysunki meblowe z projektu 3D | FurniDraw',
  description: 'Generowanie rysunków mebli z projektu 3D: rzut pomieszczenia, widoki ścian, rysunek warsztatowy każdej szafki, '
    + 'arkusze wierceń drzwi, lista formatek i okuć w PDF A3.',
  eyebrow: 'AUTOMATYCZNE RYSUNKI MEBLOWE I RYSUNKI WARSZTATOWE',
  heading: 'Automatyczne rysunki meblowe.\nGenerowane z Twojego projektu 3D.',
  intro: 'Zaprojektuj szafy, komody i szafki kuchenne w 3D, a FurniDraw narysuje komplet, z którego warsztat zrobi i zamontuje '
    + 'meble: rzuty, widoki, rysunki warsztatowe i zestawienia, zwymiarowane w milimetrach, w jednym pliku PDF A3.',
  shape: 'regular',
  sections: [
    {
      title: 'Rysunki z modelu, nie rysowane ręcznie.',
      body: 'Każdy arkusz powstaje z tego samego projektu 3D, który edytujesz, więc zmiana szerokości, półki czy drzwi jest już w '
        + 'następnym komplecie, bez przerysowywania. Meble zachowują swoje oznaczenia (W1, K3…) na wszystkich arkuszach, więc rzut, '
        + 'widoki i zestawienia się zgadzają. Projektuj w [konfiguratorze szaf na wymiar](/pl/projektowanie-szafy-online/) lub w '
        + '[programie do projektowania kuchni](/pl/projektowanie-kuchni-online/).',
    },
    {
      title: 'Co zawiera komplet rysunków.',
      body: 'Jeden komplet obejmuje całe zlecenie, od pomieszczenia po wiercenia w drzwiach:',
      list: [
        'Rzut pomieszczenia z każdym meblem oznaczonym i zwymiarowanym od ścian.',
        'Widok każdej ściany pomieszczenia oraz widok z przodu każdego mebla wolnostojącego.',
        'Rysunek warsztatowy każdej szafki i szafy, według którego się ją wykonuje.',
        'Arkusze drzwi: każdy rodzaj drzwi z otworami pod puszki zawiasów i uchwyty, oklejonymi krawędziami i kierunkiem usłojenia.',
        'Detale kuchenne tam, gdzie są potrzebne: wentylacja, narożniki i sprzęt AGD.',
        'Lista formatek, lista okuć, zestawienie mebli i zestawienie materiałów.',
      ],
    },
    {
      title: 'Sprawdzone przed wydaniem rysunków.',
      body: 'Zanim komplet zostanie wydany do produkcji, FurniDraw sprawdza projekt: błąd krytyczny (drzwi, których nie da się '
        + 'zawiesić, element, którego wybrana metoda nie zbuduje) wstrzymuje komplet do czasu poprawki, a uwagi do przeglądu, '
        + 'takie jak miejsce na otwarcie drzwi, są wypisane na osobnym arkuszu. Każdy komplet ma swoją rewizję, więc warsztat wie, '
        + 'według której wersji pracuje.',
    },
    {
      title: 'Projektowanie za darmo, pierwszy komplet gratis.',
      body: 'Projektowanie w 3D jest bezpłatne i nie wymaga konta. Pierwszy komplet rysunków jest za darmo; kolejne kosztują kredyty, '
        + 'a zmiany tego samego projektu przez 24 godziny nic nie kosztują. Zobacz [cennik](/pricing/) oraz '
        + '[listę formatek do rozkroju](/pl/lista-formatek-rozkroj/), jeśli potrzebujesz samej listy cięcia.',
    },
  ],
  faqs: [
    [
      'W jakich jednostkach są rysunki?',
      'W milimetrach, na arkuszach A3, pobieranych jako jeden plik PDF.',
    ],
    [
      'Czy rysunki zawierają wiercenia?',
      'Arkusze drzwi wymiarują otwory pod puszki zawiasów i uchwyty każdych drzwi. Otwory w korpusie w rastrze System 32 rozmieszcza '
        + '„Wykonanie”; programy CNC i pliki CAM nie są dołączone.',
    ],
    [
      'Czy wymiary na liście formatek są wymiarami gotowymi?',
      'Tak. Lista formatek podaje wymiary gotowe i zaznacza oklejone krawędzie; jeśli Twoja piła tego wymaga, odejmij okleinę przed cięciem.',
    ],
    [
      'Czy kuchnia i szafa mogą być w jednym komplecie?',
      'Tak. Wszystko w pomieszczeniu jest rysowane razem: rzut i widoki ścian pokazują każdy mebel, a każdy ma własny rysunek warsztatowy.',
    ],
  ],
};
