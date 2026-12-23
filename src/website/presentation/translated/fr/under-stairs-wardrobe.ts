import type { Guide } from '../../guide-types';

/** French version of the English 'under-stairs-wardrobe' page (under stairs wardrobe designer). */
export const page: Guide = {
  slug: 'fr/placard-sous-escalier',
  lang: 'fr',
  translationOf: 'under-stairs-wardrobe',
  label: 'Placard sous escalier',
  title: 'Placard sous escalier sur mesure : plan 3D gratuit | FurniDraw',
  description: 'Concevez votre placard sous escalier en 3D, gratuit pour commencer. Manteaux, chaussures et tiroirs '
    + 'sous la pente, puis plans cotés et liste de débit.',
  eyebrow: 'AMÉNAGEMENT SOUS ESCALIER',
  heading: 'Concevoir un placard sous escalier.\nUn rangement sur mesure en 3D.',
  intro: 'Transformez l’espace perdu sous votre escalier en placard. Réglez la pente, prévoyez des colonnes '
    + 'pour les manteaux, les chaussures et les tiroirs, et obtenez des plans faits pour cette forme exacte.',
  shape: 'under-stairs',
  sections: [
    {
      title: 'Un placard sous escalier qui suit la vraie pente.',
      body: 'L’espace triangulaire sous un escalier est précieux mais difficile à meubler. Partez de la forme sous escalier '
        + 'de FurniDraw et ajustez son contour à votre escalier, y compris un palier horizontal à l’extrémité haute. '
        + 'Associez-le à notre [planificateur de placard sous pente (en anglais)](/sloped-ceiling-wardrobe-designer/) '
        + 'pour les combles et les rampants.',
    },
    {
      title: 'Idées d’aménagement sous escalier, hauteur par hauteur.',
      body: 'Chaque partie de la pente convient à un rangement différent : organisez-la donc par hauteur. '
        + 'La conception automatique suit ce principe. Elle remplit chaque colonne jusqu’au point le plus bas de la pente '
        + 'au-dessus d’elle : dans ses propositions, le coin situé au-dessus de ce point reste donc vide.',
      list: [
        'Partie basse : étagères à chaussures, qui demandent peu de hauteur.',
        'Partie centrale : chemises et vestes en penderie courte, ou tiroirs.',
        'Partie haute : manteaux et robes longues en penderie pleine hauteur, avec de la place au-dessus pour les affaires de saison.',
      ],
    },
    {
      title: 'Exemple concret : un placard de 2 m sous l’escalier.',
      body: 'Nous avons donné à la conception automatique un espace de 200 cm de large et 60 cm de profondeur, '
        + 'qui monte de 69 cm à l’extrémité basse jusqu’à 230 cm puis reste à plat, avec 8 chemises et vestes, '
        + '6 manteaux longs, 10 vêtements pliés et 10 paires de chaussures. Sa meilleure proposition range tous les vêtements pliés, '
        + 'environ 86 % des vêtements longs, 75 % des chaussures et 70 % des chemises et vestes. Un escalier contient moins '
        + 'qu’un placard droit : faites le compte de ce que vous possédez avant de vous lancer.',
      list: [
        'Colonne 1 (41 cm), la plus basse : trois étagères à chaussures.',
        'Colonne 2 (50 cm) : penderie courte.',
        'Colonne 3 (50 cm) : deux tiroirs et six étagères à chaussures.',
        'Colonne 4 (50 cm), la plus haute : penderie pleine hauteur avec un espace étagère au-dessus.',
      ],
    },
    {
      title: 'Des plans d’atelier cotés pour les plafonds en pente.',
      body: 'Un meuble sous escalier demande des coupes d’angle précises et des portes de forme non standard. '
        + 'FurniDraw génère des élévations de face cotées qui montrent les angles de pente, les hauteurs de coupe '
        + 'des montants gauche et droit et les niveaux des étagères intérieures. Remettez ces plans à votre menuisier '
        + 'pour que chaque panneau s’ajuste parfaitement.',
    },
    {
      title: 'Ajustage à la pente et obstacles sous le limon.',
      body: 'Le dessous d’un escalier présente souvent des limons en saillie, des baguettes d’angle en plâtre '
        + 'et des câbles électriques. Le planificateur prévoit des fileurs d’ajustement contre les murs latéraux, '
        + 'coupés plus larges que l’écart pour que le poseur les recoupe sur place. Le dessus du meuble suit la pente sans fileur : '
        + 'mesurez l’escalier en plusieurs points.',
    },
  ],
  faqs: [
    [
      'Comment mesurer l’angle de l’escalier pour un placard sous escalier ?',
      'Mesurez la largeur au sol, la hauteur maximale à l’extrémité haute et la hauteur en plusieurs points le long '
        + 'de la pente. Entrez ces mesures dans FurniDraw pour établir exactement la pente du plafond.',
    ],
    [
      'Peut-on combiner tiroirs coulissants et penderies sous un escalier ?',
      'Oui. Vous pouvez prévoir des colonnes hautes avec penderie et des colonnes plus basses avec tiroirs '
        + 'ou étagères à chaussures.',
    ],
    [
      'Puis-je fabriquer moi-même mon placard sous escalier ?',
      'Si vous êtes à l’aise avec la découpe de panneaux en biais, oui. Les plans donnent la hauteur de chaque côté '
        + 'de chaque porte et panneau en pente, et la liste de débit donne les cotes finies. Demandez à un menuisier '
        + 'de vérifier les mesures sur place avant de couper.',
    ],
    [
      'FurniDraw calcule-t-il les panneaux en pente et les portes biaises ?',
      'Oui. Le moteur calcule les panneaux de dessus en pente et les façades biaises, avec l’emplacement des charnières '
        + 'et les angles de chant correspondants.',
    ],
    [
      'Quelle tolérance prévoir pour un escalier irrégulier ?',
      'Prévoyez un fileur d’ajustement de 30 à 50 mm contre chaque mur latéral, à recouper sur place selon le plâtre. La pente n’a pas de fileur : '
        + 'mesurez la hauteur en plusieurs points, retenez la plus basse et demandez à votre menuisier quel jeu y laisser.',
    ],
  ],
};
