import type { Guide } from '../../guide-types';

/** Spanish version of the English 'cabinet-cut-list-generator' page (cabinet cut list generator). */
export const page: Guide = {
  slug: 'es/despiece-muebles',
  lang: 'es',
  translationOf: 'cabinet-cut-list-generator',
  label: 'Despiece de muebles',
  title: 'Despiece de muebles y lista de corte desde 3D | FurniDraw',
  description: 'Genera el despiece de tus muebles y listas de corte precisas a partir del diseño 3D: '
    + 'medidas finales de cada pieza, grosores de tablero y recuento de herrajes.',
  eyebrow: 'GENERADOR DE LISTAS DE CORTE Y PLANOS DE TALLER',
  heading: 'Despiece de muebles y lista de corte.\nPiezas en 3D y listas para el taller.',
  intro: 'Convierte tus diseños de muebles en 3D en listas de corte precisas para el taller. '
    + 'Obtén las medidas pieza a pieza, el grosor de cada tablero, la dirección de la veta y el recuento de herrajes en un clic.',
  shape: 'regular',
  sections: [
    {
      title: 'Del diseño 3D a una lista de corte precisa para el taller.',
      body: 'Calcular la lista de corte a mano da pie a errores aritméticos, que se traducen en tableros desperdiciados '
        + 'y repasos costosos. El generador de listas de corte de FurniDraw obtiene automáticamente las medidas de cada pieza '
        + 'directamente de tu modelo paramétrico 3D. Consulta nuestra guía sobre '
        + '[cómo leer una lista de corte de muebles (en inglés)](/guides/read-a-cabinet-cutting-list/) para los márgenes de mecanizado.',
    },
    {
      title: 'Laterales, estantes, divisiones, frentes y traseras, todo controlado.',
      body: 'La lista de piezas generada agrupa los componentes de forma lógica por su función en el montaje '
        + 'y por el grosor del material. Distingue los tableros de 18 mm del cuerpo (MDF, aglomerado melamínico '
        + 'o contrachapado) de las traseras de 6 mm y de los tableros de encimera. Las cantidades, los largos finales '
        + 'y los anchos finales se muestran con claridad para trabajar con eficiencia en el taller.',
      list: [
        'Despiece organizado por material y grosor de tablero.',
        'Cada pieza identificada y relacionada directamente con los alzados 2D y las vistas 3D.',
        'Medidas finales exactas, listas para la escuadradora o para optimizar el corte en CNC.',
      ],
    },
    {
      title: 'Marcas de canto, dirección de la veta y grosores de tablero.',
      body: 'Nuestra documentación detalla las medidas finales de cada pieza, con una columna de cantos que marca '
        + 'qué cantos largos y cortos van canteados. Cada pieza aparece con su largo en el sentido de la veta, '
        + 'para que los decorados de madera queden uniformes. Son medidas finales: descuenta el canto antes de cortar.',
    },
    {
      title: 'Exporta planos CAD acotados y listas de herrajes.',
      body: 'Junto con la lista de corte, descarga alzados de taller acotados, secciones de los muebles y una lista '
        + 'completa de herrajes. Con nuestros [precios (en inglés)](/pricing/) transparentes diseñas totalmente gratis '
        + 'y solo pagas al exportar la documentación.',
    },
  ],
  faqs: [
    [
      '¿Las medidas de la lista de corte son medidas finales o de corte en bruto?',
      'FurniDraw da las medidas finales de cada pieza. Pregunta a tu taller o a tu proveedor de tableros si necesitan '
        + 'descontar el grosor del canto antes de cortar.',
    ],
    [
      '¿Puedo exportar la lista de corte a un programa de optimización de tableros?',
      'Sí. La lista de piezas ofrece datos de medidas limpios que puedes introducir en programas de nesting '
        + 'y de optimización de corte de tableros.',
    ],
    [
      '¿Tiene en cuenta la lista de corte las ranuras y rebajes de la trasera?',
      'El fondo de los cuerpos y las medidas de la trasera se calculan teniendo en cuenta una trasera de 6 mm '
        + 'encajada en un rebaje o una ranura posterior.',
    ],
    [
      '¿Es gratis el generador de listas de corte?',
      'Puedes diseñar muebles y ver las listas de piezas en el navegador gratis. Exportar la documentación formal '
        + 'de taller en PDF usa créditos asequibles.',
    ],
  ],
};
