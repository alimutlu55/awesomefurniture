import type { Guide } from '../../guide-types';

/** Spanish version of the English 'under-stairs-wardrobe' page (under stairs wardrobe designer). */
export const page: Guide = {
  slug: 'es/armario-bajo-escalera',
  lang: 'es',
  translationOf: 'under-stairs-wardrobe',
  label: 'Armario bajo escalera',
  title: 'Armario bajo escalera a medida: diseño 3D gratis | FurniDraw',
  description: 'Diseña un armario bajo escalera a medida en 3D, empieza gratis. Aprovecha la pendiente '
    + 'para abrigos, zapatos y cajones; obtén planos acotados y lista de corte.',
  eyebrow: 'PLANIFICADOR DE ALMACENAJE BAJO ESCALERA',
  heading: 'Armario bajo escalera a medida.\nPlanifica el hueco inclinado en 3D.',
  intro: 'Convierte el hueco incómodo bajo tu escalera en un armario. '
    + 'Define la pendiente, planifica módulos para abrigos, zapatos y cajones, y obtén planos hechos para esa forma exacta.',
  shape: 'under-stairs',
  sections: [
    {
      title: 'Diseña un armario bajo la escalera que siga la pendiente real.',
      body: 'El espacio triangular bajo una escalera es valioso, pero difícil de amueblar. '
        + 'Empieza con la forma bajo escalera de FurniDraw y ajusta su contorno a tu escalera, incluido un tramo horizontal '
        + 'en el extremo alto, como el de un rellano. Combínalo con nuestro '
        + '[diseñador de armarios abuhardillados (en inglés)](/sloped-ceiling-wardrobe-designer/) para buhardillas y bajo cubierta.',
    },
    {
      title: 'Ideas de armario bajo escalera para cada altura.',
      body: 'Cada parte de la pendiente se presta a un tipo de almacenaje, así que planifícala por alturas. '
        + 'La distribución automática sigue este patrón: llena cada módulo hasta el punto más bajo de la pendiente que tiene '
        + 'encima, de modo que la cuña por encima de ese punto queda vacía en sus propuestas.',
      list: [
        'Extremo bajo: estantes zapateros, que necesitan poca altura.',
        'Zona media: camisas y chaquetas en colgado corto, o cajones.',
        'Extremo alto: abrigos y vestidos en colgado largo, con espacio encima para las cosas de temporada.',
      ],
    },
    {
      title: 'Ejemplo práctico: un armario de 2 m bajo la escalera.',
      body: 'Le dimos a la distribución automática un hueco de 200 cm de ancho y 60 cm de fondo, que sube de 69 cm '
        + 'en el extremo bajo hasta 230 cm y luego sigue horizontal, con 8 camisas y chaquetas, 6 abrigos largos, '
        + '10 prendas dobladas y 10 pares de zapatos. Su mejor propuesta guarda todas las prendas dobladas, cerca del 86 % '
        + 'de la ropa larga, el 75 % de los zapatos y el 70 % de las camisas y chaquetas. Bajo una escalera cabe menos '
        + 'que en un armario recto, así que cuenta lo que tienes antes de decidirte.',
      list: [
        'Módulo 1 (41 cm), el más bajo: tres estantes zapateros.',
        'Módulo 2 (50 cm): colgado corto.',
        'Módulo 3 (50 cm): dos cajones y seis estantes zapateros.',
        'Módulo 4 (50 cm), el más alto: colgado largo con espacio para un estante encima.',
      ],
    },
    {
      title: 'Planos de taller acotados para techos inclinados.',
      body: 'Los muebles bajo escalera exigen cortes en ángulo precisos y puertas con geometrías no estándar. '
        + 'FurniDraw genera alzados frontales acotados con los ángulos de inclinación, las alturas de corte en los montantes '
        + 'izquierdo y derecho y los niveles de los estantes interiores. Entrega estos planos a tu carpintero para que '
        + 'cada tablero encaje a ras.',
    },
    {
      title: 'Ajuste a la inclinación y obstáculos de la zanca.',
      body: 'La parte inferior de las escaleras suele tener zancas de madera que sobresalen, guardavivos de yeso '
        + 'y cableado eléctrico. El planificador añade rellenos de ajuste en las paredes laterales, cortados más anchos que el hueco '
        + 'para que el instalador los adapte en obra. El techo del armario sigue la pendiente sin relleno: mide la escalera en varios puntos.',
    },
  ],
  faqs: [
    [
      '¿Cómo mido el ángulo de la escalera para un armario bajo escalera?',
      'Mide el ancho en el suelo, la altura máxima en el extremo alto y la altura en varios puntos a lo largo '
        + 'de la pendiente. Introduce esas medidas en FurniDraw para definir la inclinación exacta del techo.',
    ],
    [
      '¿Puedo combinar cajones extraíbles con barras de colgar bajo la escalera?',
      'Sí. Puedes configurar módulos altos con barras de colgar y módulos más bajos con cajones o estantes zapateros.',
    ],
    [
      '¿Puedo hacer yo mismo un armario bajo escalera?',
      'Si te ves capaz de cortar tableros en ángulo, sí. Los planos dan la altura de cada lado de cada puerta '
        + 'y panel inclinados, y la lista de corte da las medidas finales. Pide a un carpintero que compruebe '
        + 'las medidas en obra antes de cortar.',
    ],
    [
      '¿Calcula FurniDraw los paneles superiores inclinados y las puertas en ángulo?',
      'Sí. El motor calcula los tableros superiores inclinados y los frentes de puerta en ángulo, con la posición '
        + 'de las bisagras y los ángulos de canto correspondientes.',
    ],
    [
      '¿Qué tolerancia hay que dejar en escaleras irregulares?',
      'Deja un relleno de ajuste de 30–50 mm en cada pared lateral, que se recorta en obra según el yeso. En la pendiente no hay relleno: '
        + 'mide la altura en varios puntos, diseña con la más baja y pregunta a tu carpintero cuánto espacio dejar ahí.',
    ],
  ],
};
