import type { Guide } from '../../guide-types';

/** French version of the English 'wardrobe-designer' page (online fitted wardrobe designer). */
export const page: Guide = {
  slug: 'fr/concevoir-dressing-en-ligne',
  lang: 'fr',
  translationOf: 'wardrobe-designer',
  label: 'Créer son dressing en ligne',
  title: 'Créer son dressing sur mesure en ligne, gratuit | FurniDraw',
  description: 'Créez votre dressing sur mesure en ligne, gratuit pour commencer. '
    + 'Plan 3D à la taille de la pièce, puis plans cotés et liste de débit pour votre menuisier.',
  eyebrow: 'DRESSING ET PLACARD SUR MESURE EN 3D',
  heading: 'Créez votre dressing sur mesure en ligne.\nPlanificateur 3D gratuit.',
  intro: 'Entrez les dimensions de votre pièce et ce que vous avez à ranger. '
    + 'FurniDraw propose tringles, tiroirs et étagères, que vous réorganisez en 3D.',
  shape: 'regular',
  sections: [
    {
      title: 'Comment créer son dressing en ligne.',
      body: 'Pas besoin de savoir utiliser un logiciel de CAO, ni de rien télécharger. Commencez par l’espace, avec notre '
        + '[guide pour prendre les mesures d’un placard sur mesure (en anglais)](/guides/measure-for-a-fitted-wardrobe/), '
        + 'puis dessinez le dressing autour.',
      list: [
        'Entrez la largeur, la hauteur et la profondeur de l’espace.',
        'Comptez vos vêtements et laissez la conception automatique proposer un aménagement, '
          + 'ou ajoutez vous-même tringles, étagères et tiroirs.',
        'Choisissez le style des portes, la finition et les poignées, puis vérifiez le résultat en 3D.',
        'Exportez les plans cotés et la liste de débit pour votre menuisier.',
      ],
    },
    {
      title: 'Un plan de dressing pensé pour les dimensions exactes de votre pièce.',
      body: 'FurniDraw vous permet de concevoir des placards sur mesure de mur à mur et du sol au plafond, qui s’adaptent '
        + 'aux dimensions exactes de votre pièce. Contrairement aux planificateurs d’intérieur génériques qui posent des blocs '
        + 'préfabriqués figés, notre moteur construit un meuble paramétrique : caissons en panneaux standard de 18 mm, '
        + 'fonds de 6 mm en retrait et socles personnalisables. Consultez nos '
        + '[dimensions standard d’un placard (en anglais)](/guides/standard-wardrobe-dimensions/) '
        + 'pour les profondeurs, les hauteurs de penderie et l’espacement des étagères.',
    },
    {
      title: 'Un placard aménagé selon ce que vous possédez vraiment.',
      body: 'Dites au planificateur ce que vous devez ranger : comptez vos chemises, vestes, manteaux longs, pulls pliés '
        + 'et paires de chaussures. L’algorithme d’aménagement automatique de FurniDraw propose une configuration intérieure '
        + 'optimisée, avec des hauteurs de penderie adaptées (1050 mm pour la penderie courte, 1600 mm pour les manteaux longs).',
      list: [
        'Répartition automatique en colonnes selon vos vêtements et la hauteur que vous atteignez.',
        'Zones verticales dédiées aux chemises, aux robes, aux pulls pliés et aux chaussures.',
        'Portes et tiroirs s’ouvrent en 3D selon leur trajectoire réelle : vous voyez si un tiroir intérieur passe les '
          + 'portes.',
      ],
    },
    {
      title: 'Placard encastré ou sur mesure : concevez pour l’espace que vous avez.',
      body: '« Sur mesure » et « encastré » désignent le plus souvent la même chose : un placard qui remplit l’espace '
        + 'entre les murs, le sol et le plafond au lieu de se poser devant. Les pièces difficiles ont chacune leur point '
        + 'de départ : le [planificateur de placard en niche (en anglais)](/alcove-wardrobe-designer/), '
        + 'le [planificateur de placard sous pente (en anglais)](/sloped-ceiling-wardrobe-designer/) '
        + 'et le [placard sous escalier](/fr/placard-sous-escalier/). Pour toute une pièce dressing, '
        + 'utilisez le [planificateur de dressing-room (en anglais)](/walk-in-closet-planner/).',
    },
    {
      title: 'Styles de façades, finitions du caisson et dégagements de la quincaillerie.',
      body: 'Découvrez les façades Lisse, Shaker, Chant profilé et Prise de main, avec des décors bois réalistes '
        + 'et des stratifiés mats. Le logiciel applique les règles de dégagement de la quincaillerie : charnières standard '
        + 'à 110° pour les colonnes courantes, et [charnières 155° à débord zéro (en anglais)](/guides/cabinet-hinge-types-guide/) '
        + 'là où des tiroirs intérieurs doivent coulisser sans buter contre les portes ouvertes.',
    },
    {
      title: 'De l’outil de conception aux plans que votre menuisier peut fabriquer.',
      body: 'Exportez des plans techniques complets, prêts pour la CAO : élévations de face, coupes, tableaux de débit '
        + 'des panneaux et listes de quincaillerie. Remettez ce dossier clair directement à votre menuisier ou à un artisan '
        + 'près de chez vous. Concevez 100 % gratuitement dans votre navigateur ; nos [tarifs transparents (en anglais)](/pricing/) '
        + 'ne s’appliquent qu’à l’export des plans ou des rendus IA.',
    },
    {
      title: 'Exemple concret : un dressing de 2,4 m conçu à partir du nombre de vêtements.',
      body: 'Nous avons donné à la conception automatique un espace de 240 cm de large, 240 cm de haut et 60 cm de profondeur, '
        + 'avec une garde-robe typique : 24 chemises et vestes, 6 manteaux longs et robes, 12 pantalons, 30 vêtements pliés, '
        + '8 paires de chaussures et 30 petits objets. Sa meilleure proposition compte quatre colonnes, avec une zone d’étagères '
        + 'en haut pour les affaires de saison. L’exemple ci-dessus contient toute la liste.',
      list: [
        'Colonne 1 (51 cm) : penderie pleine hauteur pour les manteaux et les robes.',
        'Colonne 2 (60 cm) : deux tiroirs, avec une penderie à chemises au-dessus.',
        'Colonne 3 (60 cm) : deux tiroirs, un tiroir pour petits objets et cinq étagères à chaussures.',
        'Colonne 4 (60 cm) : un tiroir et deux étagères, avec une penderie à chemises au-dessus.',
      ],
    },
  ],
  faqs: [
    [
      'Puis-je créer mon dressing en ligne gratuitement ?',
      'Oui. Vous pouvez dessiner vos pièces, configurer des placards sur mesure, ajuster les aménagements intérieurs '
        + 'et enregistrer vos brouillons dans votre navigateur, entièrement gratuitement, sans saisir de moyen de paiement '
        + 'ni créer de compte.',
    ],
    [
      'Quels styles de portes et types de charnières sont proposés ?',
      'Le studio propose des portes Lisse, Shaker, Chant profilé et Prise de main, ainsi que des charnières standard à 110°, '
        + 'des charnières grand angle 155° à débord zéro pour les tiroirs intérieurs, des charnières à 170° et des portes encastrées.',
    ],
    [
      'Un menuisier ou un artisan local peut-il fabriquer à partir de ces plans ?',
      'Oui. Le dossier exporté comprend des élévations cotées, des coupes de caissons, des listes de quincaillerie '
        + 'et des listes de débit en cotes finies, présentées spécialement pour les menuisiers et ébénistes professionnels.',
    ],
    [
      'Comment FurniDraw gère-t-il les murs et plafonds irréguliers ?',
      'Vous pouvez prévoir des fileurs d’ajustement (en général de 25 à 40 mm de large) à gauche, à droite et en haut. '
        + 'Votre menuisier les recoupe sur place pour épouser les défauts des murs et les plinthes.',
    ],
    [
      'Faut-il télécharger ou installer un logiciel ?',
      'Non. FurniDraw fonctionne entièrement dans votre navigateur web, sur ordinateur de bureau, portable, tablette '
        + 'ou téléphone compatible WebGL.',
    ],
  ],
};
