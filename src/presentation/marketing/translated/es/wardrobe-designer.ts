import type { Guide } from '../../guide-types';

/** Spanish version of the English 'wardrobe-designer' page (online fitted wardrobe designer). */
export const page: Guide = {
  slug: 'es/disenar-armario-online',
  lang: 'es',
  translationOf: 'wardrobe-designer',
  label: 'Diseñar armario online',
  title: 'Diseñar armario online gratis: planificador 3D | FurniDraw',
  description: 'Diseña tu armario empotrado a medida online, empieza gratis. '
    + 'Planifica en 3D según tu habitación y obtén planos acotados y lista de corte para tu carpintero.',
  eyebrow: 'PLANIFICADOR DE ARMARIOS EMPOTRADOS Y A MEDIDA',
  heading: 'Diseña tu armario empotrado online.\nPlanificador de armarios 3D gratis.',
  intro: 'Introduce las medidas de tu habitación y lo que necesitas guardar. '
    + 'FurniDraw te propone barras, cajones y estantes que puedes reorganizar en 3D.',
  shape: 'regular',
  sections: [
    {
      title: 'Cómo diseñar tu propio armario online.',
      body: 'No necesitas experiencia en CAD ni descargar nada. Empieza por el hueco, con nuestra '
        + '[guía para medir un armario empotrado (en inglés)](/guides/measure-for-a-fitted-wardrobe/), '
        + 'y después da forma al armario a su alrededor.',
      list: [
        'Introduce el ancho, el alto y el fondo del hueco.',
        'Cuenta tu ropa y deja que la distribución automática te proponga un interior, o añade tú mismo barras, estantes y cajones.',
        'Elige el estilo de puerta, el acabado y los tiradores, y revisa el resultado en 3D.',
        'Exporta planos acotados y una lista de corte para tu carpintero.',
      ],
    },
    {
      title: 'Un planificador de armarios hecho a la medida exacta de tu habitación.',
      body: 'Con FurniDraw diseñas armarios empotrados de pared a pared y del suelo al techo que se adaptan '
        + 'a las medidas exactas de tu habitación. A diferencia de los planificadores genéricos, que colocan bloques '
        + 'prefabricados rígidos, nuestro motor construye la carpintería de forma paramétrica con tableros de 18 mm '
        + 'para el cuerpo, traseras de 6 mm embutidas y zócalos personalizables. Consulta nuestras '
        + '[medidas estándar de armarios (en inglés)](/guides/standard-wardrobe-dimensions/) '
        + 'para fondos, alturas de colgado y separación entre estantes.',
    },
    {
      title: 'Diseña un armario empotrado a partir de lo que realmente tienes.',
      body: 'Dile al planificador lo que necesitas guardar: cuenta tus camisas, chaquetas, abrigos largos, '
        + 'jerséis doblados y pares de zapatos. El algoritmo de distribución automática de FurniDraw propone una '
        + 'configuración interior optimizada con las alturas de colgado adecuadas (1050 mm para prendas cortas, '
        + '1600 mm para abrigos largos).',
      list: [
        'División automática en módulos según tu inventario de ropa y la altura a la que llegas.',
        'Zonas verticales dedicadas a camisas, vestidos, punto doblado y zapatos.',
        'Puertas y cajones se abren en 3D por su recorrido real, así ves si un cajón interior pasa sin chocar con las '
          + 'puertas.',
      ],
    },
    {
      title: 'Empotrado o a medida: diseña para el espacio que tienes.',
      body: '«Empotrado» y «a medida» suelen describir lo mismo: un armario hecho para llenar el espacio entre paredes, '
        + 'suelo y techo, en lugar de quedar delante de ellas. Las habitaciones difíciles tienen su propio punto de partida: '
        + 'el [diseñador de armarios para huecos y nichos (en inglés)](/alcove-wardrobe-designer/), '
        + 'el [diseñador de armarios abuhardillados (en inglés)](/sloped-ceiling-wardrobe-designer/) '
        + 'y el [diseño de armarios bajo escalera](/es/armario-bajo-escalera/). '
        + 'Para un vestidor completo, usa el [planificador de vestidores (en inglés)](/walk-in-closet-planner/).',
    },
    {
      title: 'Estilos de frente, acabados del cuerpo y holguras de los herrajes.',
      body: 'Explora frentes lisos, Shaker, perfilados y de travesaños con decorados de madera realistas y laminados mate. '
        + 'El programa aplica las reglas de holgura de los herrajes: bisagras estándar de 110° en los módulos normales y '
        + '[bisagras de 155° sin protrusión (en inglés)](/guides/cabinet-hinge-types-guide/) donde los cajones '
        + 'interiores extraíbles necesitan espacio libre para pasar junto a las puertas abiertas.',
    },
    {
      title: 'De la herramienta de diseño a planos que tu carpintero puede fabricar.',
      body: 'Exporta planos técnicos completos listos para CAD: alzados frontales, secciones, listas de corte de tableros '
        + 'y listas de herrajes. Entrega esta documentación clara directamente a tu carpintero o ebanista de confianza. '
        + 'Diseña 100 % gratis en tu navegador; nuestros [precios (en inglés)](/pricing/) transparentes '
        + 'solo se aplican al exportar planos o imágenes con IA.',
    },
    {
      title: 'Ejemplo práctico: un armario empotrado de 2,4 m planificado a partir de tu ropa.',
      body: 'Le dimos a la distribución automática un hueco de 240 cm de ancho, 240 cm de alto y 60 cm de fondo, '
        + 'y un inventario típico: 24 camisas y chaquetas, 6 abrigos largos y vestidos, 12 pantalones, 30 prendas dobladas, '
        + '8 pares de zapatos y 30 objetos pequeños. Su mejor propuesta tiene cuatro módulos con una zona de estantes '
        + 'en toda la parte superior para las cosas de temporada. El ejemplo de arriba guarda la lista completa.',
      list: [
        'Módulo 1 (51 cm): colgado largo para abrigos y vestidos.',
        'Módulo 2 (60 cm): dos cajones con colgado de camisas encima.',
        'Módulo 3 (60 cm): dos cajones, un cajón para objetos pequeños y cinco estantes zapateros.',
        'Módulo 4 (60 cm): un cajón y dos estantes con colgado de camisas encima.',
      ],
    },
  ],
  faqs: [
    [
      '¿Puedo diseñar mi propio armario online gratis?',
      'Sí. Puedes planificar habitaciones, configurar armarios a medida, ajustar los accesorios interiores y guardar '
        + 'borradores en tu navegador totalmente gratis, sin introducir datos de pago ni crear una cuenta.',
    ],
    [
      '¿Qué estilos de puerta y tipos de bisagra hay?',
      'El estudio incluye puertas lisas, Shaker, perfiladas y de travesaños, junto con bisagras estándar de 110°, '
        + 'bisagras de gran apertura de 155° sin protrusión para cajones interiores, bisagras de 170° '
        + 'y configuraciones de puertas embutidas.',
    ],
    [
      '¿Puede un carpintero o ebanista de mi zona fabricarlo con estos planos?',
      'Sí. La documentación exportada incluye alzados acotados, secciones del mueble, listas de herrajes y listas '
        + 'de corte con las medidas finales de cada pieza, preparadas para ebanistas profesionales.',
    ],
    [
      '¿Cómo resuelve FurniDraw las paredes y los techos irregulares?',
      'Puedes configurar rellenos de ajuste perimetrales (normalmente de 25–40 mm de ancho) en los lados izquierdo '
        + 'y derecho y en la parte superior. Tu carpintero los recorta en obra para adaptarlos a las irregularidades '
        + 'de la pared y a los rodapiés.',
    ],
    [
      '¿Tengo que descargar o instalar algún programa?',
      'No. FurniDraw funciona por completo en tu navegador, en el ordenador de sobremesa, el portátil, la tableta '
        + 'o el móvil, con soporte para WebGL.',
    ],
  ],
};
