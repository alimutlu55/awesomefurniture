import type { Guide } from '../../guide-types';

/** French version of the English 'cabinet-cut-list-generator' page (cabinet cut list generator). */
export const page: Guide = {
  slug: 'fr/fiche-de-debit-meuble',
  lang: 'fr',
  translationOf: 'cabinet-cut-list-generator',
  label: 'Fiche de débit meuble',
  title: 'Fiche de débit meuble générée depuis la 3D | FurniDraw',
  description: 'Générez une fiche de débit et une liste de débit précises pour vos meubles à partir du modèle 3D : '
    + 'cotes finies, épaisseurs de panneaux et quincaillerie.',
  eyebrow: 'FICHE DE DÉBIT ET PLANS D’ATELIER',
  heading: 'Générateur de fiche de débit.\nPièces 3D et nomenclatures d’atelier.',
  intro: 'Transformez vos meubles conçus en 3D en listes de débit précises pour l’atelier. '
    + 'Obtenez en un clic les cotes pièce par pièce, l’épaisseur des panneaux, le sens du fil et le nombre de quincailleries.',
  shape: 'regular',
  sections: [
    {
      title: 'Du meuble en 3D à une liste de débit précise.',
      body: 'Calculer une liste de débit à la main expose aux erreurs de calcul, donc à des panneaux gâchés et à des reprises '
        + 'coûteuses. Le générateur de FurniDraw déduit automatiquement les dimensions des pièces directement de votre modèle 3D '
        + 'paramétrique. Consultez notre guide [comment lire une liste de débit (en anglais)](/guides/read-a-cabinet-cutting-list/) '
        + 'pour les surcotes d’usinage.',
    },
    {
      title: 'Côtés, étagères, séparations, façades et fonds : chaque panneau suivi.',
      body: 'La liste générée classe les pièces logiquement, par rôle dans l’assemblage et par épaisseur. '
        + 'Distinguez les panneaux de caisson de 18 mm (MDF, mélaminé ou contreplaqué) des fonds de 6 mm et des plans de travail. '
        + 'Quantités, longueurs finies et largeurs finies sont clairement affichées, pour un atelier efficace.',
      list: [
        'Nomenclature des pièces organisée par matériau et épaisseur de panneau.',
        'Repérage des pièces qui renvoie directement aux élévations 2D et aux vues 3D.',
        'Cotes finies exactes, prêtes pour la scie à panneaux ou l’optimisation sur CNC.',
      ],
    },
    {
      title: 'Chants, sens du fil et épaisseurs de panneaux.',
      body: 'Notre dossier détaille les cotes finies des pièces, avec une colonne Chants qui indique quels chants longs '
        + 'et courts sont plaqués. Chaque pièce est donnée avec sa longueur dans le sens du fil, pour que les décors bois '
        + 'restent cohérents. Ce sont des cotes finies : déduisez le placage de chant avant de couper.',
    },
    {
      title: 'Exportez plans cotés et liste de quincaillerie.',
      body: 'Avec la liste de débit, téléchargez les élévations d’atelier cotées, les coupes des caissons et une liste '
        + 'de quincaillerie complète. Nos [tarifs transparents (en anglais)](/pricing/) vous permettent de concevoir '
        + 'entièrement gratuitement et de ne payer que l’export des documents.',
    },
  ],
  faqs: [
    [
      'Les cotes de la liste de débit sont-elles finies ou brutes ?',
      'FurniDraw donne les cotes finies des pièces. Demandez à votre atelier ou à votre fournisseur de panneaux '
        + 's’il faut déduire l’épaisseur du chant avant la découpe.',
    ],
    [
      'Puis-je exporter la liste de débit vers un logiciel d’optimisation de découpe ?',
      'Oui. La liste des pièces fournit des données dimensionnelles propres, à saisir dans un logiciel d’imbrication '
        + 'ou d’optimisation de découpe des panneaux.',
    ],
    [
      'La liste de débit tient-elle compte des rainures et feuillures du fond ?',
      'La profondeur des caissons et la taille du fond sont calculées pour un fond de 6 mm logé dans une feuillure '
        + 'ou une rainure arrière.',
    ],
    [
      'Le générateur de fiche de débit est-il gratuit ?',
      'Vous pouvez concevoir vos meubles et consulter la liste des pièces gratuitement dans le navigateur. '
        + 'L’export du dossier d’atelier officiel en PDF utilise des crédits abordables.',
    ],
  ],
};
