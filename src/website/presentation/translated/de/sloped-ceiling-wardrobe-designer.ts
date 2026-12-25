import type { Guide } from '../../guide-types';

/** German version of 'sloped-ceiling-wardrobe-designer' — targets 'Dachschrägenschrank nach Maß' (high DE search demand). */
export const page: Guide = {
  slug: 'de/dachschraegenschrank',
  lang: 'de',
  translationOf: 'sloped-ceiling-wardrobe-designer',
  label: 'Dachschrägenschrank planen',
  title: 'Dachschrägenschrank nach Maß online planen 3D | FurniDraw',
  description: 'Dachschrägenschrank nach Maß kostenlos in 3D planen. Schrank unter der Dachschräge mit '
    + 'abgeschrägten Türen, Kniestock-Schubladen & Zuschnittliste.',
  eyebrow: 'DACHSCHRÄGENSCHRANK & SCHRANK NACH MASS',
  heading: 'Dachschrägenschrank nach Maß.\nSchrank unter der Dachschräge in 3D planen.',
  intro: 'Nutzen Sie schwierige Winkel im Dachgeschoss als passgenauen Stauraum. '
    + 'Planen Sie Ihren Dachschrägenschrank in 3D mit abgeschrägten Türen, Regalen, Schubladen und Zuschnittliste.',
  shape: 'under-stairs',
  sections: [
    {
      title: 'Einbauschrank für Dachschrägen, Kniestock und Abseiten planen.',
      body: 'Dachgeschosswohnungen und Mansardendächer passen selten zu fertigen Schränken von der Stange. '
        + 'Im Dachschrägenschrank-Planer von FurniDraw geben Sie Kniestockhöhe, volle Raumhöhe und die genaue Dachneigung ein. '
        + 'Wie bei unserem [Schrank unter der Treppe](/de/schrank-unter-der-treppe/) passen sich Deckplatten und Korpusseiten '
        + 'automatisch an den Winkel an.',
    },
    {
      title: 'Parametrische Geometrie: gradgenau entlang der Dachschräge.',
      body: 'Legen Sie den Startpunkt der Schräge und den Neigungswinkel fest. Das Programm berechnet die Gehrungs- und '
        + 'Schrägschnitte an senkrechten Trennwänden, abgeschrägten Deckplatten und Türfronten. Ob die Schräge nach links '
        + 'oder rechts abfällt: Böden und Fächer nutzen jeden Zentimeter bis unter den Kniestock aus.',
      list: [
        'Parametrische Oberkante für einfache Dachschrägen, gestufte Abschlüsse und eigene Profile.',
        'Automatische Berechnung der Schrägschnitte und Winkel für Korpusseiten und abgeschrägte Türen.',
        'Volle Schrankhöhe für Kleiderstangen im hohen Bereich und tiefe Schubladen unter dem Kniestock.',
      ],
    },
    {
      title: 'Kleiderstangen, Böden und Schubladen sinnvoll nach Höhe aufteilen.',
      body: 'Platzieren Sie lange Kleidung wie Mäntel und Kleider dort, wo die Decke am höchsten ist, wechseln Sie im mittleren '
        + 'Bereich zu doppelten Stangen für Hemden und Jacken und nutzen Sie den niedrigen Kniestock für tiefe Schubladen, '
        + 'Schuhböden oder Körbe. Mehr zu passenden Aufteilungen finden Sie in unserem '
        + '[Kleiderschrank-Planer](/de/kleiderschrank-planer/).',
    },
    {
      title: 'Werkstattzeichnungen mit Winkeln und Zuschnittliste exportieren.',
      body: 'Ein Dachschrägenschrank nach Maß braucht eindeutige Maße für den Zuschnitt. Exportieren Sie bemaßte Vorderansichten '
        + 'mit allen Neigungswinkeln, linken und rechten Plattenhöhen sowie Beschlagpositionen über unsere '
        + '[Zuschnittliste für Schränke](/de/zuschnittliste-erstellen/).',
    },
  ],
  faqs: [
    [
      'Wie berechne ich den Winkel meiner Dachschräge für den Schrank?',
      'Messen Sie die Höhe am Kniestock, die volle Deckenhöhe am Ende der Schräge und den waagerechten Abstand dazwischen. '
        + 'Geben Sie diese Maße in FurniDraw ein – der genaue Neigungswinkel wird automatisch übernommen.',
    ],
    [
      'Können die Türen schräg passend zur Dachschräge geplant werden?',
      'Ja. FurniDraw plant abgeschrägte Türflügel und setzt die Topfscharniere automatisch an der senkrechten, geraden Türkante.',
    ],
    [
      'Welche Höhe braucht eine Kleiderstange unter einer Dachschräge?',
      'Planen Sie mindestens 1050 mm lichte Höhe für Hemden und Jacken und rund 1600 mm für lange Mäntel und Kleider ein.',
    ],
    [
      'Lohnt sich ein Schrank mit Schubladen unter einem niedrigen Kniestock?',
      'Ja. Niedrige Kniestock-Bereiche eignen sich ideal für tiefe Auszüge und Schubladen, da Sie die gesamte Raumtiefe '
        + 'bequem nutzen können, ohne tief hineinzukriechen.',
    ],
  ],
};
