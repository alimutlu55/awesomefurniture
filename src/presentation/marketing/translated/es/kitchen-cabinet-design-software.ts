import type { Guide } from '../../guide-types';

/** Spanish version of the English 'kitchen-cabinet-design-software' page (modular kitchen cabinet planner). */
export const page: Guide = {
  slug: 'es/programa-disenar-cocinas',
  lang: 'es',
  translationOf: 'kitchen-cabinet-design-software',
  label: 'Programa para diseñar cocinas',
  title: 'Programa para diseñar cocinas gratis en 3D | FurniDraw',
  description: 'Programa para diseñar cocinas en 3D en tu navegador. Configura muebles bajos, '
    + 'altos y columnas modulares con encimera, zócalo y listas de corte para el taller.',
  eyebrow: 'DISEÑO DE MUEBLES DE COCINA MODULARES Y CAD 3D',
  heading: 'Programa para diseñar cocinas.\nMuebles bajos, altos y columnas en 3D.',
  intro: 'Planifica muebles de cocina modulares, bajos, altos y columnas, en tu navegador. '
    + 'Diseña encimeras y zócalos continuos, revisa los huecos de los electrodomésticos y exporta planos listos para el taller.',
  shape: 'regular',
  sections: [
    {
      title: 'Planificador de cocinas en 2D y 3D.',
      body: 'Empieza dibujando el perímetro de tu cocina, colocando puertas y ventanas y marcando las tomas de agua '
        + 'y de electricidad. Usa nuestro [planificador de habitaciones 2D/3D gratis (en inglés)](/2d-3d-room-planner/) '
        + 'para mantener sincronizados el plano y la vista 3D, y comprobar así los pasos libres y el acceso a los electrodomésticos.',
    },
    {
      title: 'Configura muebles bajos, altos y columnas modulares.',
      body: 'Monta las líneas de cocina con cuerpos modulares estándar: muebles bajos de 600 mm, 800 mm y 1000 mm; '
        + 'columnas despensa y columnas para electrodomésticos; y muebles altos de 720 mm o 900 mm. Los cuerpos comparten '
        + 'encimeras continuas y zócalos retranqueados. Lee nuestra '
        + '[guía para planificar la distribución de una cocina (en inglés)](/guides/kitchen-layout-planning/) sobre ergonomía.',
      list: [
        'Muebles bajos modulares con cajones, estantes y organizadores extraíbles ajustables.',
        'Columnas despensa con almacenaje extraíble, y columnas para el refrigerador y el horno.',
        'Encimeras continuas y zócalos retranqueados a lo largo de la línea, con alturas de nivelación precisas.',
      ],
    },
    {
      title: 'Frentes, sistemas de cajones y holguras de los herrajes.',
      body: 'Elige entre puertas lisas modernas o perfiles Shaker clásicos. Configura cajones sobre guías de montaje '
        + 'inferior y bisagras europeas ocultas (de cazoleta). FurniDraw abre cada puerta y cada cajón por su recorrido '
        + 'real, elige una bisagra que libre un extraíble o una pared contigua, y los planos avisan de dónde una puerta '
        + 'abierta tocaría una pared, otro mueble o una puerta de la habitación.',
    },
    {
      title: 'Exporta planos acotados y listas de corte para el taller.',
      body: 'Genera alzados completos de la cocina, planos de instalación en planta y despieces con las medidas finales '
        + 'de los tableros de cuerpos, estantes y puertas. Diseña gratis en tu navegador; consulta nuestros '
        + '[precios (en inglés)](/pricing/) para los créditos de exportación cuando entregues los planos '
        + 'a tu ebanista o montador de cocinas.',
    },
  ],
  faqs: [
    [
      '¿Puedo planificar las líneas de muebles de cocina en 2D y en 3D?',
      'Sí. Puedes cambiar entre un plano 2D preciso para comprobar medidas y un modelo 3D interactivo para revisar '
        + 'los acabados, el giro de las puertas y las proporciones generales de la habitación.',
    ],
    [
      '¿Cómo funcionan la encimera y el zócalo cuando hay varios muebles?',
      'Los muebles bajos contiguos comparten automáticamente una encimera continua y una línea de zócalo sin cortes, '
        + 'que se actualizan solas cada vez que añades, quitas o cambias el tamaño de un mueble de la línea.',
    ],
    [
      '¿Se incluyen listas de corte y medidas de tableros para los muebles de cocina?',
      'Sí. La documentación para el taller incluye una lista de corte completa con las medidas finales de cada '
        + 'lateral, base, travesaño superior, estante y frente de cada cuerpo.',
    ],
    [
      '¿Puedo personalizar el fondo y el ancho de los muebles?',
      'Sí. Puedes ajustar de forma paramétrica el ancho, el fondo y el alto de los muebles para adaptarlos a huecos '
        + 'a medida, líneas estrechas o electrodomésticos con medidas no estándar.',
    ],
    [
      '¿Comprueba el programa las holguras de los muebles de esquina?',
      'Sí. FurniDraw aplica reglas de retranqueo en las esquinas para que los cajones de los muebles bajos '
        + 'y las puertas abatibles no choquen con los tiradores contiguos.',
    ],
    [
      '¿Incluye planos de taladrado para máquinas CNC?',
      'Cada puerta tiene su propia hoja de plano con las cazoletas de las bisagras y los taladros de los tiradores '
        + 'acotados, y «Fabricar» sitúa los taladros del casco con el paso System 32, en la línea de 37 mm. No se '
        + 'incluyen código G para CNC ni archivos CAM.',
    ],
  ],
};
