import type { Guide } from '../../guide-types';

/** French version of the English 'kitchen-cabinet-design-software' page (modular kitchen cabinet planner). */
export const page: Guide = {
  slug: 'fr/logiciel-cuisine-3d',
  lang: 'fr',
  translationOf: 'kitchen-cabinet-design-software',
  label: 'Logiciel cuisine 3D',
  title: 'Logiciel cuisine 3D gratuit pour vos meubles | FurniDraw',
  description: 'Logiciel cuisine 3D en ligne : planifiez vos meubles modulaires, bas, hauts et colonnes, '
    + 'avec plan de travail, plinthes et liste de débit pour l’atelier.',
  eyebrow: 'MEUBLES DE CUISINE MODULAIRES : PLAN ET CAO 3D',
  heading: 'Logiciel de conception de cuisine.\nMeubles bas, hauts et colonnes en 3D.',
  intro: 'Planifiez vos meubles de cuisine modulaires, bas, hauts et colonnes, dans votre navigateur. '
    + 'Dessinez un plan de travail et une plinthe continus, vérifiez les emplacements des appareils '
    + 'et exportez des plans prêts pour l’atelier.',
  shape: 'regular',
  sections: [
    {
      title: 'Plan de cuisine en 2D et en 3D.',
      body: 'Commencez par dessiner le contour de votre cuisine, placez les portes et les fenêtres, et repérez les arrivées '
        + 'd’eau et les branchements électriques. Notre [planificateur de pièce 2D/3D gratuit (en anglais)](/2d-3d-room-planner/) '
        + 'garde le plan et la vue 3D synchronisés, pour vérifier les passages et l’accès aux appareils.',
    },
    {
      title: 'Configurez vos meubles bas, hauts et colonnes modulaires.',
      body: 'Composez vos linéaires avec des caissons modulaires standard : meubles bas de 600, 800 et 1000 mm ; '
        + 'colonnes garde-manger et colonnes pour appareils ; meubles hauts de 720 ou 900 mm. Les caissons partagent '
        + 'un plan de travail continu et une plinthe en retrait. Lisez notre '
        + '[guide d’implantation de cuisine (en anglais)](/guides/kitchen-layout-planning/) pour l’ergonomie.',
      list: [
        'Meubles bas modulaires avec tiroirs réglables, étagères et rangements coulissants.',
        'Colonnes garde-manger à rangements coulissants, et colonnes d’intégration pour réfrigérateur et four.',
        'Plan de travail continu et plinthe en retrait sur tout le linéaire, avec des hauteurs de mise à niveau exactes.',
      ],
    },
    {
      title: 'Façades, tiroirs et dégagements de la quincaillerie.',
      body: 'Choisissez des portes lisses modernes ou des profils Shaker classiques. Configurez des tiroirs sur coulisses '
        + 'à montage inférieur et des charnières invisibles européennes. FurniDraw ouvre chaque porte et chaque tiroir '
        + 'selon sa trajectoire réelle, choisit une charnière qui dégage une coulisse ou un mur voisin, et les plans '
        + 'signalent où une porte ouverte toucherait un mur, un autre meuble ou une porte de la pièce.',
    },
    {
      title: 'Exportez des plans cotés et la liste de débit pour l’atelier.',
      body: 'Générez les élévations complètes de la cuisine, les plans de pose vus de dessus et les nomenclatures qui donnent '
        + 'les cotes finies des panneaux des caissons, des étagères et des portes. Concevez gratuitement dans votre navigateur ; '
        + 'consultez nos [tarifs (en anglais)](/pricing/) pour les crédits d’export quand vous remettez les plans '
        + 'à votre ébéniste ou à votre cuisiniste.',
    },
  ],
  faqs: [
    [
      'Puis-je planifier mes linéaires de cuisine en 2D et en 3D ?',
      'Oui. Passez d’un plan 2D précis, pour vérifier les cotes, à un modèle 3D interactif pour examiner les finitions, '
        + 'l’ouverture des portes et les proportions générales de la pièce.',
    ],
    [
      'Comment le plan de travail et la plinthe se comportent-ils sur plusieurs meubles ?',
      'Les meubles bas côte à côte partagent automatiquement un plan de travail continu et une plinthe sans interruption, '
        + 'mis à jour dès que vous ajoutez, retirez ou redimensionnez un meuble du linéaire.',
    ],
    [
      'La liste de débit et les dimensions des panneaux sont-elles fournies pour les meubles de cuisine ?',
      'Oui. Le dossier d’atelier fournit une liste de débit complète, en cotes finies, pour chaque côté de caisson, '
        + 'dessous, traverse haute, étagère et façade.',
    ],
    [
      'Puis-je personnaliser la profondeur et la largeur des meubles ?',
      'Oui. Ajustez de façon paramétrique la largeur, la profondeur et la hauteur des meubles pour une niche, '
        + 'un linéaire étroit ou des appareils aux dimensions non standard.',
    ],
    [
      'Le logiciel vérifie-t-il les dégagements des meubles d’angle ?',
      'Oui. FurniDraw applique des règles de retrait en angle pour que les tiroirs et les portes battantes '
        + 'des meubles bas passent les poignées voisines.',
    ],
    [
      'Les plans de perçage pour machines CNC sont-ils inclus ?',
      'Chaque porte a sa propre feuille de plan, avec les perçages des boîtiers de charnière et des poignées cotés, '
        + 'et « Fabriquer » place les perçages du caisson au pas System 32, sur la ligne de 37 mm. Le G-code brut et les '
        + 'fichiers FAO pour CNC ne sont pas inclus.',
    ],
  ],
};
