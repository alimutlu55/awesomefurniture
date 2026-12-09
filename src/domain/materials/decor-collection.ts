// The wider manufacturer collection: Egger and Kronospan decors checked one by one against the manufacturers' own decor
// pages on 2026-11-29. Each row is [code, surface structure, name, mean sRGB of the official scan]; the scans are in
// public/textures/decors/ with their source URLs in its README. Sourcing and limits: docs/decor-catalog.md.
import type { BoardDecorSKU, BoardManufacturer, DecorCategory } from './decor-types';
import { materialSku } from './decor-factory';

type Row = readonly [code: string, structure: string, name: string, hex: string];

/** What each structure feels like, in the manufacturers' own names (Egger ST/PM/PG, Kronospan two-letter codes). */
const STRUCTURES: Readonly<Record<string, readonly [name: string, roughness: number]>> = {
  ST7: ['Smoothtouch Fine', .8], ST9: ['Smoothtouch Matt', .85], ST10: ['Deepskin Rough', .68], ST12: ['Omnipore Matt', .72],
  ST19: ['Deepskin Excellent', .62], ST20: ['Metal Brushed', .38], ST22: ['Deepskin Linear', .7], ST28: ['Feelwood Nature', .7],
  ST32: ['Feelwood Vintage', .72], ST36: ['Feelwood Brushed', .7], ST37: ['Feelwood Rift', .7], ST38: ['Feelwood Pinegrain', .72],
  ST40: ['Feelwood Oakgrain', .7], ST75: ['ST75', .6], ST76: ['Mineral Rough', .8], ST78: ['ST78', .7], ST87: ['ST87', .75],
  PM: ['PerfectSense Matt lacquer, anti-fingerprint', .94], PG: ['PerfectSense Gloss lacquer', .08],
  SN: ['Super Natural', .7], PW: ['Pure Wood', .68], RW: ['Rift Wood', .7], PN: ['Pluton', .78], SU: ['Super Matt', .82], BS: ['Bureau Structure', .8],
};
const FAMILY: Readonly<Record<DecorCategory, string>> = {
  wood_melamine: 'woodgrain board', natural_veneer: 'real wood veneer', unicolor_matte: 'solid colour board, no woodgrain',
  high_gloss: 'high-gloss lacquered board with sharp reflections', textile_leather: 'textile-look board with a fine woven texture',
  stone_mineral: 'stone and material reproduction board', metallic_brushed: 'brushed metal-look laminate with a linear satin sheen',
  glass_mirror: 'glass',
};
const egger = 'https://www.egger.com/en/furniture-interior-design/decors/';
function decor(manufacturer: BoardManufacturer, category: DecorCategory, [code, structure, name, hex]: Row, sourceUrl: string,
  extra: Partial<BoardDecorSKU> = {}): BoardDecorSKU {
  const [feel, roughness] = STRUCTURES[structure] ?? [structure, .75];
  const id = `${manufacturer.toLowerCase()}-${code.toLowerCase()}-${structure.toLowerCase()}`, url = `/textures/decors/${id}.webp`;
  const solid = category === 'unicolor_matte' || category === 'high_gloss';
  const lacquer = structure === 'PM' || structure === 'PG';
  return materialSku(manufacturer, code, structure, name, category, `${name.toLowerCase()} ${FAMILY[category]}, ${feel} surface`, {
    sourceUrl, ...(lacquer ? { construction: 'lacquered_mdf' as const } : {}),
    ...(category === 'stone_mineral' ? { allowedZones: ['fronts'] as const, construction: 'laminate_on_mdf' as const } : {}),
    ...(category === 'metallic_brushed' ? { grainDirection: 'vertical' as const, allowedZones: ['fronts'] as const, construction: 'laminate_on_mdf' as const } : {}),
    ...extra,
    pbr: { ...(category === 'high_gloss' ? { clearcoat: 1, clearcoatRoughness: .05 } : {}), ...(category === 'metallic_brushed' ? { metalness: .75, relief: 'brushed' as const } : { metalness: 0 }),
      ...(category === 'wood_melamine' ? { relief: 'pores' as const } : category === 'textile_leather' ? { relief: 'weave' as const } : {}),
      baseHex: hex, roughness, ...(solid ? { swatchUrl: url } : { textureUrl: url }), ...extra.pbr },
  });
}
const eggerPage = (code: string, structure: string) => `${egger}${code}_${structure.replace('ST', '')}?country=GB`;
const fromEgger = (category: DecorCategory, rows: readonly Row[]) => rows.map(r => decor('Egger', category, r, eggerPage(r[0], r[1])));
/** Kronospan scans are 1200 × 1800 px tiles of a 1.3 × 1.95 m repeat, grain up the picture (as K003 and K544). */
const KRONOSPAN_TILE = { textureGrainAxis: 'v' as const, textureSizeCm: [130, 195] as const };
const kronospanPage = (group: string, code: string) => `https://www.kronospan.com/en_US/decors/view/kronodesign/${group}/${code}/`;
const fromKronospan = (category: DecorCategory, group: (code: string) => string, rows: readonly Row[]) => rows.map(r =>
  decor('Kronospan', category, r, kronospanPage(group(r[0]), r[0]), category === 'unicolor_matte' ? {} : { pbr: { ...KRONOSPAN_TILE } as BoardDecorSKU['pbr'] }));

const EGGER_STONES: readonly Row[] = [
  ['F032', 'ST78', 'Grey Cascia Granite', '#6f6c66'],
  ['F076', 'ST75', 'Grey Braganza Granite', '#ada8a2'],
  ['F121', 'ST87', 'Anthracite Metal Rock', '#5c5751'],
  ['F187', 'ST9', 'Dark Grey Chicago Concrete', '#605548'],
  ['F229', 'ST75', 'Cremona Marble', '#ebe6dd'],
  ['F235', 'ST76', 'Scivaro Slate', '#454344'],
  ['F237', 'ST76', 'Cupria Slate', '#312b28'],
  ['F243', 'ST76', 'Light Grey Candela Marble', '#a9a5a1'],
  ['F302', 'ST87', 'Ferro Bronze', '#6f5848'],
  ['F311', 'ST87', 'Ceramic Anthracite', '#3a342e'],
  ['F800', 'ST9', 'Crystal Marble', '#efebe5'],
];
const EGGER_METALS: readonly Row[] = [
  ['F323', 'ST20', 'Cobra Bronze', '#886c54'],
  ['F527', 'ST20', 'Golden Brushed Metal', '#c39f6e'],
];
const EGGER_TEXTILES: readonly Row[] = [
  ['F422', 'ST10', 'White Linen', '#f2f3ea'],
  ['F634', 'ST76', 'Grey Canvas', '#98928d'],
  ['F635', 'ST76', 'Anthracite Canvas', '#6b6764'],
];
const EGGER_WOODS: readonly Row[] = [
  ['H1142', 'ST36', 'Brown Sacramento Oak', '#bc9b75'],
  ['H1143', 'ST36', 'Grey Sacramento Oak', '#a29180'],
  ['H1145', 'ST10', 'Natural Bardolino Oak', '#c1a385'],
  ['H1146', 'ST10', 'Grey Bardolino Oak', '#b19a7f'],
  ['H1181', 'ST37', 'Tobacco Halifax Oak', '#876c50'],
  ['H1199', 'ST12', 'Black-Brown Thermo Oak', '#2d221a'],
  ['H1223', 'ST19', 'Sevilla Ash', '#e8dbca'],
  ['H1225', 'ST12', 'Trondheim Ash', '#efebe8'],
  ['H1242', 'ST10', 'Natural Sheffield Acacia', '#caa882'],
  ['H1277', 'ST9', 'Light Lakeland Acacia', '#dbc3a9'],
  ['H1303', 'ST12', 'Brown Belmont Oak', '#896e54'],
  ['H1307', 'ST19', 'Brown Warmia Walnut', '#61412d'],
  ['H1312', 'ST10', 'Sand Beige Whiteriver Oak', '#c8b8a3'],
  ['H1313', 'ST10', 'Grey Brown Whiteriver Oak', '#7d736c'],
  ['H1330', 'ST10', 'Vintage Santa Fe Oak', '#7a644d'],
  ['H1346', 'ST32', 'Anthracite Sherman Oak', '#5b4d47'],
  ['H1367', 'ST40', 'Light Natural Casella Oak', '#ceb18c'],
  ['H1369', 'ST40', 'Marone Casella Oak', '#4e3d33'],
  ['H1377', 'ST36', 'Sand Orleans Oak', '#b7a088'],
  ['H1379', 'ST36', 'Brown Orleans Oak', '#7a685a'],
  ['H1384', 'ST40', 'White Casella Oak', '#e2d0bd'],
  ['H1399', 'ST10', 'Truffle Brown Denver Oak', '#998570'],
  ['H1487', 'ST22', 'Bramberg Pine', '#b18e6b'],
  ['H1714', 'ST19', 'Lincoln Walnut', '#734f33'],
  ['H1715', 'ST12', 'Parona Walnut', '#c49874'],
  ['H1732', 'ST9', 'Sand Birch', '#e7cfaf'],
  ['H1910', 'ST9', 'Willow Beech', '#d4a974'],
  ['H2033', 'ST10', 'Dark Hunton Oak', '#725235'],
  ['H3012', 'ST22', 'Coco Bolo', '#caaa80'],
  ['H3043', 'ST12', 'Dark Brown Eucalyptus', '#241915'],
  ['H309', 'ST12', 'Brown Tonsberg Oak', '#71533f'],
  ['H3131', 'ST12', 'Natural Davos Oak', '#c5ae8a'],
  ['H3133', 'ST12', 'Truffle Brown Davos Oak', '#866c58'],
  ['H3146', 'ST19', 'Beige Grey Lorenzo Oak', '#aa9b88'],
  ['H3156', 'ST12', 'Grey Corbridge Oak', '#9f8875'],
  ['H3165', 'ST12', 'Light Vicenza Oak', '#d8c0a6'],
  ['H3176', 'ST37', 'Pewter Halifax Oak', '#81644a'],
  ['H3303', 'ST10', 'Natural Hamilton Oak', '#bf9e71'],
  ['H3325', 'ST28', 'Tobacco Gladstone Oak', '#625143'],
  ['H3326', 'ST28', 'Grey-Beige Gladstone Oak', '#b2997b'],
  ['H3349', 'ST19', 'Kaisersberg Oak', '#ceb590'],
  ['H3368', 'ST9', 'Natural Lancaster Oak', '#c49960'],
  ['H3395', 'ST12', 'Natural Corbridge Oak', '#be935f'],
  ['H3398', 'ST12', 'Cognac Kendal Oak', '#91673f'],
  ['H3409', 'ST38', 'Natural Mountain Larch', '#e5c79c'],
  ['H3700', 'ST10', 'Natural Pacific Walnut', '#b2926f'],
  ['H3702', 'ST10', 'Tobacco Pacific Walnut', '#614b37'],
  ['H3730', 'ST10', 'Natural Hickory', '#c4a06f'],
  ['H3860', 'ST9', 'Champagne Hard Maple', '#e1cfbb'],
];
const EGGER_COLOURS: readonly Row[] = [
  ['U104', 'ST9', 'Alabaster White', '#fef9e4'],
  ['U113', 'ST9', 'Cotton Beige', '#feeed2'],
  ['U115', 'ST9', 'Carat Beige', '#f1e3c8'],
  ['U125', 'ST9', 'Sand Yellow', '#e5bf90'],
  ['U211', 'ST9', 'Almond Beige', '#b6a294'],
  ['U216', 'ST9', 'Camè Beige', '#faf2e0'],
  ['U222', 'ST9', 'Crema Beige', '#fff3dd'],
  ['U232', 'ST9', 'Apricot Nude', '#ca9a88'],
  ['U323', 'ST9', 'Chilli Red', '#9e0b1f'],
  ['U335', 'ST9', 'Rusty Red', '#8d5750'],
  ['U350', 'ST9', 'Siena Orange', '#d06e00'],
  ['U363', 'ST9', 'Flamingo Pink', '#f09fa6'],
  ['U399', 'ST9', 'Garnet Red', '#5f1e22'],
  ['U399', 'PM', 'Garnet Red', '#5f1e22'],
  ['U504', 'ST9', 'Tyrolean Blue', '#3a536f'],
  ['U522', 'ST9', 'Horizon Blue', '#a5c1e7'],
  ['U540', 'ST9', 'Denim Blue', '#93a6b2'],
  ['U560', 'ST9', 'Deep Sea Blue', '#16336d'],
  ['U565', 'ST9', 'Ocean Blue', '#254f61'],
  ['U575', 'ST9', 'Cosmos Blue', '#132744'],
  ['U599', 'ST9', 'Indigo Blue', '#272e3a'],
  ['U606', 'ST9', 'Forest Green', '#16402b'],
  ['U630', 'ST9', 'Lime Green', '#aaca4b'],
  ['U633', 'ST9', 'Turquoise Blue', '#008397'],
  ['U636', 'ST9', 'Fjord Green', '#909e9e'],
  ['U640', 'ST9', 'Olive Green', '#9b9971'],
  ['U645', 'ST9', 'Agave Green', '#6b6850'],
  ['U699', 'ST9', 'Fir Green', '#1b3628'],
  ['U705', 'ST9', 'Angora Grey', '#e4dcd1'],
  ['U707', 'ST9', 'Silk Grey', '#e5e1dc'],
  ['U708', 'PM', 'Light Grey', '#d4cec9'],
  ['U727', 'ST9', 'Stone Grey', '#a69989'],
  ['U732', 'ST9', 'Dust Grey', '#838683'],
  ['U732', 'PM', 'Dust Grey', '#838683'],
  ['U740', 'ST9', 'Dark Taupe', '#90877a'],
  ['U741', 'ST9', 'Lava Grey', '#605852'],
  ['U748', 'ST9', 'Truffle Brown', '#685a51'],
  ['U750', 'PM', 'Taupe Grey', '#d3caba'],
  ['U755', 'ST9', 'Havanna Grey', '#504647'],
  ['U763', 'ST9', 'Pearl Grey', '#c3c0ba'],
  ['U767', 'ST9', 'Cubanit Grey', '#898075'],
  ['U767', 'PM', 'Cubanit Grey', '#898075'],
  ['U775', 'ST9', 'White Grey', '#e9e6db'],
  ['U788', 'ST9', 'Arctic Grey', '#9b9592'],
  ['U818', 'ST9', 'Dark Brown', '#55392c'],
  ['U899', 'ST9', 'Soft Black', '#3c3835'],
  ['U960', 'ST9', 'Onyx Grey', '#696967'],
  ['U968', 'ST9', 'Carbon Grey', '#36383d'],
  ['U968', 'PM', 'Carbon Grey', '#36383d'],
  ['W1000', 'PM', 'Premium White', '#fcfdf5'],
  ['W1200', 'ST9', 'Porcelain White', '#f7f0e5'],
  ['W960', 'ST7', 'Classic White', '#f5f3ef'],
  ['W990', 'ST7', 'Crystal White', '#fbf5e2'],
];
const KRONOSPAN_WOODS: readonly Row[] = [
  ['K022', 'SN', 'Satin Blackwood', '#d3c3b0'],
  ['K085', 'PW', 'Light Rockford Hickory', '#cfc0af'],
  ['K107', 'PW', 'Elegance Endgrain Oak', '#cfb79e'],
  ['K355', 'PW', 'Platinum Grange Oak', '#a89e94'],
  ['K357', 'PW', 'Greige Castello Oak', '#ada093'],
  ['K525', 'SN', 'Blonde Surfside Ash', '#c7a280'],
  ['K535', 'RW', 'Gold Baroque Oak', '#bc936a'],
  ['K543', 'SN', 'Sand Barbera Oak', '#cead8a'],
  ['3025', 'SN', 'Light Vintage Oak', '#c2a890'],
  ['5500', 'SU', 'Natural Noble Elm', '#b59a80'],
  ['8431', 'SN', 'Fine Oak', '#d7b896'],
  ['K006', 'PW', 'Amber Urban Oak', '#bb9a7f'],
  ['K012', 'SU', 'Pearl Artisan Beech', '#d3c2a9'],
  ['K013', 'SU', 'Sand Artisan Beech', '#cbb499'],
  ['K017', 'PW', 'Blonde Liberty Elm', '#baa792'],
  ['K076', 'PW', 'Sand Expressive Oak', '#bd9f82'],
  ['K081', 'PW', 'Satin Coastland Oak', '#baa892'],
];
const KRONOSPAN_TEXTILES: readonly Row[] = [
  ['K541', 'PN', 'Greige Tessea', '#aea094'],
  ['K542', 'PN', 'Mocha Tessea', '#9f8f80'],
];
const KRONOSPAN_COLOURS: readonly Row[] = [
  ['0515', 'BS', 'Sand', '#f0ddbf'],
  ['0522', 'BS', 'Beige', '#e0d2b7'],
  ['K564', 'BS', 'Almond', '#fef8e0'],
  ['K5982', 'BS', 'Mussel', '#dcd6c0'],
  ['K7031', 'BS', 'Crème', '#fffce9'],
  ['K7166', 'BS', 'Latté', '#786859'],
];
const CONTEMPO = new Set(['K022', 'K085', 'K107', 'K355', 'K357', 'K525', 'K535', 'K541', 'K542', 'K543']);
const kronospanGroup = (fallback: string) => (code: string) => CONTEMPO.has(code) ? 'contempo' : fallback;
export const collectionDecors: readonly BoardDecorSKU[] = [
  ...fromEgger('stone_mineral', EGGER_STONES),
  ...fromEgger('metallic_brushed', EGGER_METALS),
  ...fromEgger('textile_leather', EGGER_TEXTILES),
  ...fromEgger('wood_melamine', EGGER_WOODS),
  ...fromEgger('unicolor_matte', EGGER_COLOURS),
  ...fromKronospan('wood_melamine', kronospanGroup('standard'), KRONOSPAN_WOODS),
  ...fromKronospan('textile_leather', kronospanGroup('standard'), KRONOSPAN_TEXTILES),
  ...fromKronospan('unicolor_matte', kronospanGroup('color'), KRONOSPAN_COLOURS),
];
