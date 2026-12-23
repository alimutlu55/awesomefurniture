import type { Guide } from '../../guide-types';

/** German translation of the English 'cabinet-cut-list-generator' niche page (cabinet cut lists). */
export const page: Guide = {
  slug: 'de/zuschnittliste-erstellen',
  lang: 'de',
  translationOf: 'cabinet-cut-list-generator',
  label: 'Zuschnittliste erstellen',
  title: 'Zuschnittliste erstellen: Stückliste aus 3D-Plänen | FurniDraw',
  description: 'Zuschnittliste erstellen: Zuschnitt- und Stücklisten für Schränke direkt aus dem 3D-Entwurf, '
    + 'mit Fertigmaßen, Plattenstärken und Anzahl der Beschläge.',
  eyebrow: 'ZUSCHNITTLISTE & WERKSTATTPLÄNE FÜR SCHRÄNKE',
  heading: 'Zuschnittliste erstellen.\nTeile und Werkstattlisten aus 3D.',
  intro: 'Machen Sie aus Ihrem 3D-Schrankentwurf eine genaue Zuschnittliste für die Werkstatt. '
    + 'Maße Teil für Teil, Plattenstärken, Faserrichtung und Beschlagmengen mit einem Klick.',
  shape: 'regular',
  sections: [
    {
      title: 'Vom 3D-Schrankentwurf zur genauen Zuschnittliste.',
      body: 'Zuschnittlisten von Hand zu rechnen ist fehleranfällig – das kostet Plattenmaterial und teure Nacharbeit. '
        + 'Der Zuschnittlistengenerator von FurniDraw leitet die Maße der Teile automatisch aus Ihrem parametrischen '
        + '3D-Modell ab. Zu Bearbeitungszugaben lesen Sie unseren Ratgeber '
        + '[So lesen Sie eine Zuschnittliste (auf Englisch)](/guides/read-a-cabinet-cutting-list/).',
    },
    {
      title: 'Korpusplatten, Böden, Trennwände, Fronten und Rückwände im Blick.',
      body: 'Die erzeugte Stückliste ordnet die Teile nach ihrer Aufgabe im Möbel und nach Materialstärke. '
        + 'So unterscheiden Sie 18-mm-Korpusplatten (MDF, beschichtete Spanplatte oder Sperrholz) von 6-mm-Rückwänden '
        + 'und Arbeitsplatten. Stückzahl, fertige Länge und fertige Breite stehen übersichtlich da – '
        + 'das spart Zeit in der Werkstatt.',
      list: [
        'Teileliste nach Plattenmaterial und Stärke geordnet.',
        'Teilebezeichnungen, die sich direkt in den 2D-Ansichten und der 3D-Ansicht wiederfinden.',
        'Genaue Fertigmaße, bereit für den Zuschnitt an der Plattensäge oder die CNC-Optimierung.',
      ],
    },
    {
      title: 'Kantenmarkierungen, Faserrichtung und Plattenstärken.',
      body: 'Unsere Unterlagen nennen die Fertigmaße jedes Teils, mit einer Spalte „Kanten“, die zeigt, '
        + 'welche Längs- und Querkanten bekantet werden. Jedes Teil ist mit der Länge in Faserrichtung aufgeführt, '
        + 'damit Holzdekore einheitlich verlaufen. Die Maße sind Fertigmaße: Ziehen Sie die Kantenstärke vor dem Zuschnitt ab.',
    },
    {
      title: 'Bemaßte CAD-Zeichnungen und Beschlaglisten exportieren.',
      body: 'Zusätzlich zur Zuschnittliste laden Sie bemaßte Werkstattansichten, Schnitte durch den Korpus '
        + 'und eine vollständige Beschlagliste herunter. Mit unseren transparenten [Preisen (auf Englisch)](/pricing/) '
        + 'planen Sie völlig kostenlos und zahlen nur für den Export der Unterlagen.',
    },
  ],
  faqs: [
    [
      'Sind die Maße in der Zuschnittliste Fertigmaße oder Rohmaße?',
      'FurniDraw gibt die Fertigmaße der Teile aus. Fragen Sie Ihre Werkstatt oder Ihren Plattenlieferanten, '
        + 'ob vor dem Zuschnitt die Kantenstärke abgezogen werden soll.',
    ],
    [
      'Kann ich die Zuschnittliste in eine Software zur Plattenoptimierung übernehmen?',
      'Ja. Die Stückliste liefert saubere Maßdaten, die sich in Programme für Plattenaufteilung '
        + 'und Zuschnittoptimierung eingeben lassen.',
    ],
    [
      'Berücksichtigt die Zuschnittliste Nuten und Fälze für die Rückwand?',
      'Korpustiefen und Rückwandmaße werden für eine 6 mm starke Rückwand berechnet, '
        + 'die hinten in einen Falz oder eine Nut eingelassen ist.',
    ],
    [
      'Ist der Zuschnittlistengenerator kostenlos?',
      'Schränke entwerfen und Stücklisten ansehen ist im Browser kostenlos. '
        + 'Für den Export der Werkstattunterlagen als PDF werden günstige Credits verwendet.',
    ],
  ],
};
