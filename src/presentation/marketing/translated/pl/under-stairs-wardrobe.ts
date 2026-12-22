import type { Guide } from '../../guide-types';

/** Polish version of the English 'under-stairs-wardrobe' page (under stairs wardrobe designer). */
export const page: Guide = {
  slug: 'pl/szafa-pod-schodami',
  lang: 'pl',
  translationOf: 'under-stairs-wardrobe',
  label: 'Projektowanie szafy pod schodami',
  title: 'Szafa pod schodami: darmowy projekt 3D online | FurniDraw',
  description: 'Zaprojektuj szafę pod schodami w 3D, bezpłatnie na start. Zmieść płaszcze, buty i szuflady pod skosem, '
    + 'a potem pobierz rysunki z wymiarami i listę formatek.',
  eyebrow: 'PLANER ZABUDOWY POD SCHODAMI',
  heading: 'Szafa pod schodami.\nZaplanuj zabudowę pod skosem w 3D.',
  intro: 'Zamień trudne miejsce pod schodami w szafę. '
    + 'Ustaw skos, zaplanuj sekcje na płaszcze, buty i szuflady i pobierz rysunki przygotowane dokładnie pod ten kształt.',
  shape: 'under-stairs',
  sections: [
    {
      title: 'Szafa pod schodami, która podąża za prawdziwym skosem.',
      body: 'Trójkątna przestrzeń pod schodami jest cenna, ale trudno ją umeblować. '
        + 'Zacznij od kształtu „pod schodami” w FurniDraw i dopasuj jego obrys do swoich schodów, łącznie z poziomym odcinkiem '
        + 'przy wyższym końcu. Do poddaszy i skosów dachu użyj naszego '
        + '[projektanta szafy pod skosem (po angielsku)](/sloped-ceiling-wardrobe-designer/).',
    },
    {
      title: 'Pomysły na szafę pod schodami dla każdej wysokości.',
      body: 'Każda część skosu nadaje się do czego innego, więc planuj według wysokości. Auto design postępuje według tego schematu. '
        + 'Wypełnia każdą sekcję do najniższego punktu skosu nad nią, więc klin powyżej tego punktu zostaje w jego propozycjach pusty.',
      list: [
        'Niski koniec: półki na buty, którym wystarczy niewiele wysokości.',
        'Środek: koszule i marynarki na krótkim drążku albo szuflady.',
        'Wysoki koniec: długie płaszcze i sukienki, a nad nimi miejsce na rzeczy sezonowe.',
      ],
    },
    {
      title: 'Przykład: szafa pod schodami o szerokości 2 m.',
      body: 'Daliśmy Auto design miejsce o szerokości 200 cm i głębokości 60 cm, wznoszące się od 69 cm na niskim końcu do 230 cm, '
        + 'a dalej poziome, z 8 koszulami i marynarkami, 6 długimi płaszczami, 10 złożonymi rzeczami i 10 parami butów. '
        + 'Najlepsza propozycja mieści wszystkie złożone rzeczy, około 86% długich ubrań, 75% butów i 70% koszul i marynarek. '
        + 'Pod schodami zmieści się mniej niż w prostej szafie, więc policz swoje rzeczy, zanim się zdecydujesz.',
      list: [
        'Sekcja 1 (41 cm), najniższa: trzy półki na buty.',
        'Sekcja 2 (50 cm): krótki drążek.',
        'Sekcja 3 (50 cm): dwie szuflady i sześć półek na buty.',
        'Sekcja 4 (50 cm), najwyższa: drążek na długie ubrania, a nad nim miejsce na półkę.',
      ],
    },
    {
      title: 'Rysunki warsztatowe z wymiarami dla zabudowy pod skosem.',
      body: 'Zabudowa pod schodami wymaga dokładnych cięć pod kątem i drzwi o nietypowym kształcie. FurniDraw generuje '
        + 'zwymiarowane widoki z przodu z kątami skosu, wysokościami cięcia lewej i prawej krawędzi oraz poziomami półek w środku. '
        + 'Przekaż te rysunki stolarzowi, by każda płyta pasowała na równo.',
    },
    {
      title: 'Docinanie do kąta schodów i przeszkody pod biegiem.',
      body: 'Pod schodami często wystają belki konstrukcyjne, narożniki tynkarskie i przewody elektryczne. '
        + 'Przy ścianach bocznych planer dodaje blendy szersze niż szczelina, by monter dociął je na miejscu. '
        + 'Góra szafy biegnie wzdłuż skosu bez blendy, więc zmierz schody w kilku miejscach.',
    },
  ],
  faqs: [
    [
      'Jak zmierzyć kąt schodów pod szafę?',
      'Zmierz szerokość przy podłodze, największą wysokość na wysokim końcu i wysokość w kilku punktach wzdłuż skosu. '
        + 'Wpisz te wymiary w FurniDraw, by ustalić dokładny skos.',
    ],
    [
      'Czy pod schodami można połączyć szuflady z drążkami?',
      'Tak. Wysokie sekcje możesz wyposażyć w drążki, a niższe w szuflady lub półki na buty.',
    ],
    [
      'Czy mogę sam zbudować szafę pod schodami?',
      'Jeśli umiesz ciąć płyty pod kątem – tak. Rysunki podają wysokość z każdej strony każdych skośnych drzwi i każdej płyty, '
        + 'a lista formatek – wymiary gotowe. Zanim zaczniesz ciąć, poproś stolarza o sprawdzenie pomiarów na miejscu.',
    ],
    [
      'Czy FurniDraw liczy skośne wieńce i drzwi?',
      'Tak. Silnik wylicza skośne wieńce górne i skośne fronty wraz z rozmieszczeniem zawiasów i kątami krawędzi.',
    ],
    [
      'Jaki zapas zostawić na nierówne schody?',
      'Zostaw przy każdej ścianie bocznej blendę o szerokości 30–50 mm, docinaną na miejscu do tynku. Pod skosem blendy nie ma: '
        + 'zmierz wysokość w kilku miejscach, projektuj do najniższej i zapytaj stolarza, ile luzu tam zostawić.',
    ],
  ],
};
