import type { BoardDecorSKU } from './decor-types';
import { materialSku as sku } from './decor-factory';

const oak = (code: string, surface: string, name: string, description: string) => sku('Egger', code, surface, name, 'wood_melamine', description);
const matte = (code: string, surface: string, name: string, description: string) => sku('Egger', code, surface, name, 'unicolor_matte', description,
  { ...(surface === 'PM' ? { construction: 'lacquered_mdf', pbr: { baseHex: '#c9bfb5', roughness: .94, metalness: 0 } } : {}) });
const textile = (code: string, name: string, description: string) => sku('Egger', code, 'ST10', name, 'textile_leather', description);
const stone = (code: string, surface: string, name: string, description: string) => sku('Egger', code, surface, name, 'stone_mineral', description,
  { allowedZones: ['fronts'], construction: 'laminate_on_mdf' });
export const libraryDecors: readonly BoardDecorSKU[] = [
  oak('H3309', 'ST28', 'Sand Gladstone Oak', 'sand-beige planked oak with synchronized Feelwood Nature pores and natural cathedrals'),
  oak('H3331', 'ST10', 'Natural Nebraska Oak', 'honey oak with rustic knots, dark grain fissures and matte Deepskin Rough pores'),
  oak('H1344', 'ST32', 'Cognac Brown Sherman Oak', 'aged cognac-brown oak with synchronized Feelwood Vintage relief'),
  oak('H1180', 'ST37', 'Natural Halifax Oak', 'expressive golden oak with dark wind cracks and synchronized Feelwood Rift pores'),
  oak('H1176', 'ST37', 'White Halifax Oak', 'bleached pale oak with dark grain splits and synchronized Feelwood Rift relief'),
  oak('H3157', 'ST12', 'Vicenza Oak', 'balanced linear light-brown oak, restrained cathedrals and matte Omnipore finish'),
  oak('H3158', 'ST19', 'Grey Vicenza Oak', 'cool greige linear oak with matte-gloss Deepskin Excellent pore contrast'),
  oak('H1385', 'ST40', 'Natural Casella Oak', 'natural warm oak with matte-on-matte synchronized Feelwood Oakgrain pores, oiled timber appearance'),
  oak('H1386', 'ST40', 'Brown Casella Oak', 'smoked brown oak with matte-on-matte synchronized Feelwood Oakgrain pores'),
  oak('H3710', 'ST12', 'Natural Carini Walnut', 'planked European walnut with warm brown and reddish tones, matte Omnipore finish'),
  oak('H1250', 'ST36', 'Navarra Ash', 'creamy blonde ash with fine linear figure and brushed Feelwood Brushed pores'),
  sku('Egger', 'H1115', 'ST12', 'Grey-Beige Bamenda', 'wood_melamine', 'fine tropical linear pinstripe grain in grey-taupe with matte Omnipore finish',
    { sourceUrl: 'https://www.egger.com/en/furniture-interior-design/decors/H1115_12', pbr: { baseHex: '#a59b8b', roughness: .72, metalness: 0, relief: 'pores' } }),
  ...([['K003', 'PW', 'Gold Craft Oak', 'amber-gold rustic oak with Pure Wood matte pores'],
    ['K105', 'PW', 'Raw Endgrain Oak', 'raw timber tones and contrasting endgrain details with Pure Wood pores'],
    ['K544', 'RW', 'Hazel Silverjack Oak', 'hazel-brown rustic oak with Rift Wood relief']] as const).map(([code, surface, name, description]) =>
    sku('Kronospan', code, surface, name, 'wood_melamine', description,
      { pbr: { baseHex: '#b49878', roughness: .68, metalness: 0, textureGrainAxis: 'v', textureSizeCm: [130, 195], relief: 'pores' } })),
  sku('Swiss Krono', 'D4424', 'OV', 'Ash Anthracite', 'wood_melamine', 'dark ash with flowing linear grain and ONE Vision tactile structure',
    { pbr: { baseHex: '#544b43', roughness: .7, metalness: 0, relief: 'pores' },
      sourceUrl: 'https://www.swisskrono.com/fileadmin/esign/Produktuebersicht_Product-overview_2022_445136.pdf' }),
  matte('W1100', 'PM', 'Alpine White', 'architectural white with anti-fingerprint PerfectSense Matt lacquer, soft velvet light absorption'),
  matte('W1000', 'ST9', 'Premium White', 'warm gallery white with smooth Smoothtouch Matt surface'),
  matte('U201', 'ST9', 'Pebble Grey', 'warm stone-taupe neutral with smooth Smoothtouch Matt surface'),
  matte('U156', 'ST9', 'Sand Beige', 'warm creamy linen beige with smooth matte finish'),
  matte('U750', 'ST9', 'Taupe Grey', 'mushroom warm grey with powdery smooth matte finish'),
  matte('U780', 'ST9', 'Monument Grey', 'architectural mid-grey with smooth matte finish'),
  matte('U961', 'PM', 'Graphite Grey', 'deep charcoal with anti-fingerprint PerfectSense Matt lacquer and velvet light absorption'),
  matte('U604', 'ST9', 'Reed Green', 'muted eucalyptus green with smooth matte surface'),
  matte('U599', 'PM', 'Indigo Blue', 'midnight navy-indigo with anti-fingerprint PerfectSense Matt lacquer'),
  matte('U502', 'ST9', 'Misty Blue', 'dusty Nordic blue with smooth matte surface'),
  matte('U311', 'ST9', 'Burgundy Red', 'deep wine red with smooth matte surface'),
  matte('U332', 'ST9', 'Orange', 'warm vivid orange with smooth matte surface'),
  matte('U325', 'ST9', 'Antique Rose', 'muted dusty blush rose with smooth matte surface'),
  ...([['0724', 'Grigio Bromo', 'dark blue-grey'], ['0748', 'Beige Arizona', 'warm desert taupe'],
    ['0750', 'Verde Comodoro', 'muted botanical grey-green']] as const).map(([code, name, color]) =>
    sku('Fenix', code, 'NTM', name, 'unicolor_matte', `${color} with super-opaque anti-fingerprint nanotech matte surface and velvet light absorption`,
      { construction: 'laminate_on_mdf' })),
  textile('F416', 'Beige Textile', 'natural warm linen-look woven board with tactile cross-hatch weave, never flat painted wood'),
  textile('F417', 'Grey Textile', 'tailored grey woven fabric reproduction with subtle cross-hatch texture'),
  textile('F433', 'Anthracite Linen', 'dark warm linen reproduction with fine matte cross-hatch weave for wardrobe interiors'),
  sku('Cleaf', 'FA45', 'Penelope', 'Greige Woven Linen', 'textile_leather', 'high-relief Italian linen reproduction with softly crossing woven fibres',
    { pbr: { baseHex: '#a99b8e', roughness: .88, metalness: 0, textureSizeCm: [50, 70], textureGrainAxis: 'v', relief: 'weave' } }),
  sku('Pfleiderer', 'F76084', 'SD', 'Buffalo Leather', 'textile_leather', 'dark buffalo leather reproduction with subtle pebbled matte grain for drawer interiors',
    { thicknessMm: 19, allowedZones: ['drawers'], pbr: { baseHex: '#4f4941', roughness: .85, metalness: 0, relief: 'leather' },
      sourceUrl: 'https://www.pfleiderer.com/file_pim/Werbemittel/dst-express-stock-and-fast-delivery-programme-2021-2024-im0027494.pdf' }),
  stone('F812', 'ST9', 'White Levanto Marble', 'white marble reproduction with refined grey-taupe veining and smooth matte surface'),
  stone('F206', 'ST9', 'Black Pietra Grigia', 'deep charcoal marble reproduction with fine white calcite veins and smooth matte finish'),
  stone('F244', 'ST76', 'Anthracite Candela Marble', 'dark honed marble reproduction with tactile Mattpore stone pitting'),
  stone('F637', 'ST10', 'White Chromix', 'warm plaster and micro-cement concrete reproduction with matte Deepskin Rough texture'),
  stone('F186', 'ST9', 'Light Grey Chicago Concrete', 'poured architectural concrete reproduction with subtle aggregate variation, matte finish'),
  sku('Kronospan', 'K209', 'RS', 'Crema Limestone', 'stone_mineral', 'warm creamy limestone reproduction with porous Rough Stone surface',
    { allowedZones: ['fronts'], construction: 'laminate_on_mdf', pbr: { baseHex: '#ded8ce', roughness: .7, metalness: 0, textureSizeCm: [130, 195] } }),
  ...([['F500', 'Metallic Inox'], ['F765', 'Brushed Silvergrey'], ['F528', 'Bronze Brushed Metal']] as const).map(([code, name]) =>
    sku('Egger', code, 'ST20', name, 'metallic_brushed', 'directional Metal Brushed metallic laminate reproduction with linear satin sheen',
      { grainDirection: 'vertical', allowedZones: ['fronts'], construction: 'laminate_on_mdf' })),
  ...(['W1100', 'U999'] as const).map(code => sku('Egger', code, 'PG', code === 'W1100' ? 'Alpine White' : 'Black', 'high_gloss',
    'PerfectSense Gloss lacquered surface with sharp architectural reflections and a deep glossy clearcoat', { construction: 'lacquered_mdf' })),
  sku('ALPI', '10.87', 'Open-pore', 'Natural Oak Veneer', 'natural_veneer',
    'real recomposed wood veneer with quartered natural oak figure, book-matched leaves and a clear open-pore finish; never printed melamine',
    { construction: 'veneered_mdf', edgeBand: { thicknessMm: 1, matching: true }, edgeBandingSpec: 'Matching real wood veneer lipping; clear open-pore finish',
      pbr: { baseHex: '#a2937f', roughness: .52, metalness: 0, textureGrainAxis: 'v', textureSizeCm: [70, 55], relief: 'pores' } }),
];

/**
 * Boards for drawer boxes alone. Riga Lacquer (Riga Wood, Latvijas Finieris; data sheet of 9/2023): birch plywood with a
 * clear UV lacquer, semi-gloss (25 gloss units), 15 mm in 11 plies (14.3 to 15.3 mm) and 12 mm in 9 (11.5 to 12.5 mm),
 * sheets up to 1250 x 2500 and longer, its edges sealed on request. It is thinner than a cabinet is built of, so it
 * is offered for the drawers of a piece whose runners take it. 9 mm, in 7 plies (8.8 to 9.5 mm), is for the inserts that
 * stand in a drawer (wardrobe/drawer-inserts.ts): no runner and no box joint takes a wall that thin. The app draws it: no
 * maker's picture is used.
 */
const BIRCH_ID = 'riga-wood-riga-lacquer';
const BIRCH = sku('Riga Wood', 'Riga Lacquer', '', 'Birch plywood', 'natural_veneer',
  'clear-lacquered birch plywood drawer boxes: pale creamy birch faces with fine straight grain, the thin light and dark layers of the plywood visible along every edge',
  { allowedZones: ['drawers'], thicknessMm: 15, plies: 11, construction: 'plywood', grainDirection: 'horizontal',
    edgeBand: { thicknessMm: 0, matching: false }, edgeBandingSpec: 'No tape: the layers show, sanded and sealed with clear lacquer',
    sourceUrl: 'https://www.finieris.com/wp-content/uploads/2025/02/Riga-Lacquer-datasheet-EN.pdf',
    pbr: { baseHex: '#e4cfa9', roughness: .5, metalness: 0, textureSizeCm: [120, 60], relief: 'pores' } });
/** The board a drawer's insert is cut from. */
export const INSERT_BOARD: BoardDecorSKU = { ...BIRCH, id: `${BIRCH_ID}-board-9`, stockOf: BIRCH_ID, thicknessMm: 9, plies: 7 };
export const drawerDecors: readonly BoardDecorSKU[] = [
  { ...BIRCH, id: BIRCH_ID }, { ...BIRCH, id: `${BIRCH_ID}-board-12`, stockOf: BIRCH_ID, thicknessMm: 12, plies: 9 }, INSERT_BOARD,
];

export const glassDecors: readonly BoardDecorSKU[] = [
  sku('AGC Glass', 'Planibel Grey', 'Float', 'Smoked Grey Glass', 'glass_mirror',
    'smoked grey body-tinted glass with exterior reflections and softly visible shelves and garments behind it',
    { glassStyle: 'smoked', construction: 'glass', thicknessMm: 6, edgeBand: { thicknessMm: 0, matching: false }, edgeBandingSpec: 'Polished glass edges in a slim 20mm anodized aluminum frame',
      sourceUrl: 'https://www.agc-yourglass.com/en-UK/brands/planibel-coloured',
      pbr: { baseHex: '#9a9ea0', roughness: .08, metalness: 0, transmission: .72, ior: 1.5, thickness: .6 } }),
  sku('AGC Glass', 'Imagin Flutes', 'Reeded', 'Fluted Clear Glass', 'glass_mirror',
    'vertical fluted reeded clear glass, softly blurring shelf contents through vertical light refraction',
    { glassStyle: 'fluted', construction: 'glass', thicknessMm: 6, edgeBand: { thicknessMm: 0, matching: false }, edgeBandingSpec: 'Polished glass edges in a slim 20mm anodized aluminum frame',
      sourceUrl: 'https://www.agc-yourglass.com/en-UK/brands/imagin',
      pbr: { baseHex: '#e1e8e5', roughness: .12, metalness: 0, transmission: .88, ior: 1.5, thickness: .6, relief: 'fluted' } }),
  ...(['Silver', 'Bronze'] as const).map(tint => sku('AGC Glass', `Mirox ${tint}`, 'MNGE', `${tint} Mirror`, 'glass_mirror',
    `full-height architectural ${tint.toLowerCase()} mirror, reflecting the opposite room wall and floor perspective`,
    // A hinged mirror door is 4 mm of mirror on a carrier board the hinge cups are bored in: 16 mm, the thinnest board a
    // 13 mm cup leaves enough behind in (hinges-hardware.ts). 20 mm finished.
    { glassStyle: tint === 'Silver' ? 'silver_mirror' : 'bronze_mirror', construction: 'mirror', thicknessMm: 20,
      edgeBand: { thicknessMm: 0, matching: false },
      edgeBandingSpec: 'Polished edges; safety backing on 16mm carrier, finished assembly 20mm',
      sourceUrl: 'https://www.agc-yourglass.com/en-UK/brands/mirox-mnge',
      pbr: { baseHex: tint === 'Silver' ? '#f0f1ef' : '#bca084', roughness: .02, metalness: 1, transmission: 0 } })),
];
