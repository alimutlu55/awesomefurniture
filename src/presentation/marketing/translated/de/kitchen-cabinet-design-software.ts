import type { Guide } from '../../guide-types';

/** German translation of the English 'kitchen-cabinet-design-software' product page (kitchen cabinet planner). */
export const page: Guide = {
  slug: 'de/kuechenplaner',
  lang: 'de',
  translationOf: 'kitchen-cabinet-design-software',
  label: 'Küchenplaner online',
  title: 'Küchenplaner online: Küchenschränke gratis in 3D | FurniDraw',
  description: 'Küchenplaner online: Planen Sie Unter-, Hänge- und Hochschränke modular in 3D im Browser, '
    + 'mit Arbeitsplatte, Sockel und Zuschnittliste für die Werkstatt.',
  eyebrow: 'MODULARE KÜCHENPLANUNG & 3D-CAD',
  heading: 'Küchenplaner online.\nUnter-, Hänge- und Hochschränke in 3D.',
  intro: 'Planen Sie modulare Unter-, Hänge- und Hochschränke direkt im Browser. '
    + 'Gestalten Sie durchgehende Arbeitsplatten und Sockel, prüfen Sie die Öffnungen für Geräte '
    + 'und exportieren Sie Zeichnungen für die Werkstatt.',
  shape: 'regular',
  sections: [
    {
      title: 'Küchengrundriss in 2D und 3D planen.',
      body: 'Zeichnen Sie zuerst den Umriss Ihrer Küche, setzen Sie Türen und Fenster und markieren Sie Wasser- und Stromanschlüsse. '
        + 'Mit unserem [kostenlosen 2D/3D-Raumplaner (auf Englisch)](/2d-3d-room-planner/) bleiben Grundriss und 3D-Ansicht '
        + 'synchron, sodass Sie Laufwege und den Zugang zu den Geräten prüfen können.',
    },
    {
      title: 'Modulare Unter-, Hänge- und Hochschränke zusammenstellen.',
      body: 'Bauen Sie Küchenzeilen aus modularen Standardkorpussen: Unterschränke mit 600 mm, 800 mm und 1000 mm, '
        + 'hohe Vorrats- und Geräteschränke sowie Hängeschränke mit 720 mm oder 900 mm. Die Korpusse teilen sich '
        + 'durchgehende Arbeitsplatten und zurückgesetzte Sockel. Zur Ergonomie lesen Sie unseren '
        + '[Ratgeber zur Küchenplanung (auf Englisch)](/guides/kitchen-layout-planning/).',
      list: [
        'Modulare Unterschränke mit verstellbaren Schubladen, Böden und Auszugssystemen.',
        'Hohe Vorratsschränke mit Auszügen sowie Umbauschränke für Kühlschrank und Backofen.',
        'Durchgehende Arbeitsplatten und zurückgesetzte Sockel mit genauen Nivellierhöhen.',
      ],
    },
    {
      title: 'Fronten, Schubladensysteme und Freiräume für Beschläge.',
      body: 'Wählen Sie moderne glatte Fronten oder klassische Rahmenfronten im Shaker-Stil. Planen Sie Schubladen auf '
        + 'unten montierten Führungen und verdeckt liegende Topfscharniere. FurniDraw öffnet jede Tür und Schublade auf '
        + 'ihrer echten Bahn, wählt ein Scharnier, das an einem Auszug oder einer Wand daneben vorbeikommt, und die '
        + 'Zeichnungen warnen, wo eine offene Tür an eine Wand, einen anderen Schrank oder eine Zimmertür stoßen würde.',
    },
    {
      title: 'Bemaßte Schrankzeichnungen und Zuschnittlisten für die Werkstatt.',
      body: 'Erstellen Sie vollständige Küchenansichten, Montagepläne in der Draufsicht und Stücklisten mit den '
        + 'fertigen Plattenmaßen für Korpusse, Böden und Türen. Sie planen kostenlos im Browser; die Credits für den Export, '
        + 'wenn Sie die Pläne an Ihren Schreiner oder Küchenmonteur geben, finden Sie unter '
        + '[Preise (auf Englisch)](/pricing/).',
    },
  ],
  faqs: [
    [
      'Kann ich Küchenzeilen in 2D und in 3D planen?',
      'Ja. Sie wechseln zwischen einem genauen 2D-Grundriss zum Prüfen der Maße und einem interaktiven 3D-Modell, '
        + 'in dem Sie Oberflächen, Türöffnungen und die Proportionen des Raums ansehen.',
    ],
    [
      'Wie funktionieren Arbeitsplatte und Sockel über mehrere Schränke?',
      'Nebeneinander stehende Unterschränke teilen sich automatisch eine durchgehende Arbeitsplatte und eine '
        + 'ununterbrochene Sockellinie. Beide passen sich automatisch an, sobald Sie einen Schrank in der Zeile '
        + 'hinzufügen, entfernen oder in der Größe ändern.',
    ],
    [
      'Gibt es Zuschnittlisten und Plattenmaße für die Küchenschränke?',
      'Ja. Die Werkstattunterlagen enthalten eine vollständige Zuschnittliste mit Fertigmaßen für jede Korpusseite, '
        + 'jeden Boden, jede obere Traverse, jeden Einlegeboden und jede Front.',
    ],
    [
      'Kann ich Tiefe und Breite der Schränke anpassen?',
      'Ja. Breite, Tiefe und Höhe der Schränke lassen sich parametrisch ändern – für Nischen, schmale Zeilen '
        + 'oder Geräte mit abweichenden Maßen.',
    ],
    [
      'Prüft das Programm die Freiräume an Eckschränken?',
      'Ja. FurniDraw hält Abstandsregeln an Ecken ein, damit Schubladen und Drehtüren der Unterschränke '
        + 'an angrenzenden Griffen vorbeikommen.',
    ],
    [
      'Sind Bohrpläne für CNC-Maschinen enthalten?',
      'Jede Tür hat ein eigenes Zeichnungsblatt mit bemaßten Topf- und Griffbohrungen, und „Fertigen“ legt die '
        + 'Bohrungen im Korpus nach System 32 auf der 37-mm-Linie an. CNC-G-Code und CAM-Maschinendateien sind nicht '
        + 'enthalten.',
    ],
  ],
};
