import { productPages } from './product-pages';
import { nichePages } from './niche-pages';
import { storagePages } from './storage-pages';
import { closetGuide, hingeGuide } from './hardware-storage-guides';
import type { Guide, GuideSection } from './guide-types';
export type { Guide, GuideSection };

/** Practical informational woodworking, measurement and planning guides. */
export const guideArticles: readonly Guide[] = [
  {
    slug: 'guides/measure-for-a-fitted-wardrobe',
    published: '2026-10-28',
    updated: '2026-11-08',
    label: 'How to measure for a fitted wardrobe',
    title: 'How to Measure for a Fitted Wardrobe: 4-Step Checklist',
    description: 'Measure width, height, depth and obstructions for a fitted wardrobe. '
      + 'A practical 4-step checklist to prepare accurate site measurements.',
    eyebrow: 'MEASURING CHECKLIST & SITE SURVEY GUIDE',
    heading: 'How to measure for a fitted wardrobe.\nA practical step-by-step checklist.',
    intro: 'Record clear widths, heights, depths and obstructions before planning a fitted wardrobe. '
      + 'Use this checklist to prepare site measurements for design and carpentry review.',
    shape: 'alcove',
    rooms: ['bedroom', 'dressing'],
    sections: [
      {
        title: '01. Find the smallest clear dimensions.',
        body: 'Measure the width across floor level, at the midpoint (120 cm), and near the ceiling. '
          + 'Measure the height on the left, in the center, and on the right side. Check depth at multiple positions. '
          + 'Plastered walls, timber floors, and ceilings are never perfectly plumb or level. Record the smallest '
          + 'dimension as your maximum cabinet envelope before designing in our [free online wardrobe designer](/wardrobe-designer/).',
      },
      {
        title: '02. Draw and measure what the tape cannot explain.',
        body: 'Sketch all obstructions: baseboards (skirting), coving, radiators, electrical sockets, light switches, '
          + 'access hatches, and pipes. Note the swing direction and handle clearance of bedroom doors and windows. '
          + 'For sloping ceilings or recesses, reference our [alcove wardrobe designer](/alcove-wardrobe-designer/) and '
          + '[under stairs wardrobe design](/under-stairs-wardrobe/) templates.',
        list: [
          'Width at 3 heights; height at 3 positions; depth at left, middle, and right.',
          'Position and dimensions of electrical outlets, switches, radiators, and pipes.',
          'Door swing radius and clearance to existing furniture and light fixtures.',
        ],
      },
      {
        title: '03. Enter dimensions into the 3D studio and verify tolerances.',
        body: 'Enter your room measurements into FurniDraw in your preferred units: the studio supports centimetres, '
          + 'millimetres, and inches (1 inch = 2.54 cm). Use the 3D model to test clearances and bay widths. '
          + 'Set the wall to the smallest width you measured: the filler strips are cut a little wider and trimmed to the wall on site. '
          + 'Always allow a 30–50 mm scribing fillet along the sides and top to allow your joiner to fit the wardrobe '
          + 'flush against irregular walls. Check our [standard wardrobe dimensions](/guides/standard-wardrobe-dimensions/) for internal sizing.',
      },
      {
        title: '04. Have a joiner check the measurements.',
        body: 'Before ordering sheet goods or cutting boards, have your '
          + 'joiner or carpenter verify critical site measurements against the exported dimensioned drawings. '
          + 'Transparent [pricing](/pricing/) lets you plan 100% free and pay only when generating CAD export packages.',
      },
      {
        title: 'Example: choosing the width to design to.',
        body: 'Say an opening measures 2412 mm at the floor, 2405 mm at the midpoint and 2398 mm near the ceiling. '
          + 'The wardrobe has to pass through the narrowest point, so 2398 mm is the width to design to. '
          + 'With a 30 mm scribing fillet on each side, the cabinets themselves would be 2338 mm wide.',
      },
      {
        title: 'Common measuring mistakes.',
        body: 'Most fitting problems come from a measurement that was never taken, not one that was misread.',
        list: [
          'Taking one width and assuming the walls are parallel.',
          'Measuring depth above the skirting board and forgetting it at the floor.',
          'Leaving out sockets, switches and pipes that sit behind the wardrobe.',
          'Forgetting the room a door needs to open, or the space to bring long panels into the room.',
        ],
      },
    ],
    faqs: [
      [
        'Which width do I use if the walls are not straight?',
        'Use the smallest measurement. Fillets at the sides and top then close the gaps where the walls move away from the wardrobe.',
      ],
      [
        'How much should I allow for uneven walls?',
        'Allow a 30–50 mm scribing fillet along each side and the top, so your joiner can cut it to the wall on site.',
      ],
      [
        'Do I measure from the skirting board or the wall?',
        'Measure both. The width above the skirting is the wall-to-wall size, but the skirting narrows the space at floor level unless it is removed or the wardrobe is cut around it.',
      ],
      [
        'Can I enter my measurements in inches?',
        'Yes. The studio accepts centimetres, millimetres and inches.',
      ],
    ],
  },
  {
    slug: 'guides/standard-wardrobe-dimensions',
    published: '2026-11-04',
    updated: '2026-12-15',
    label: 'Standard wardrobe dimensions guide',
    title: 'Standard Wardrobe Dimensions: Depth, Rail and Shelf Heights',
    description: 'Standard wardrobe dimensions: depth requirements, '
      + 'hanging rail heights for shirts vs coats, drawer clearances, and shelf deflection limits.',
    eyebrow: 'STORAGE ERGONOMICS & DIMENSIONS GUIDE',
    heading: 'Standard wardrobe dimensions guide.\nDepths, hanging rails & shelves.',
    intro: 'Plan your wardrobe layout around standard ergonomic dimensions. '
      + 'Learn required carcass depths, hanging rail drops, and shelf spacing for every clothing category.',
    shape: 'regular',
    rooms: ['bedroom', 'dressing'],
    sections: [
      {
        title: 'Carcass depth requirements: reach-in vs walk-in.',
        body: 'Standard adult hangers are 420–450 mm wide. Adding coat sleeve bulk requires a minimum internal carcass depth '
          + 'of 550 mm for hinged door wardrobes and 580–600 mm in a [sliding door wardrobe designer](/sliding-door-wardrobe-designer/) '
          + 'to prevent sleeves from catching on the tracks. '
          + 'Open [walk-in closet planner](/walk-in-closet-planner/) shelving requires only 350–400 mm depth for folded clothing.',
      },
      {
        title: 'Hanging rail vertical drops: short vs long hanging.',
        body: 'Do not allocate excessive height to short hanging: shirts, jackets, suits, and folded trousers require '
          + '1000–1050 mm clear height below the rail. Full-length evening dresses, long overcoats, and jumpsuits require '
          + '1500–1650 mm. In high-ceiling rooms (240 cm+), stacking two short hanging rails doubles your storage capacity '
          + 'in our [online wardrobe designer](/wardrobe-designer/).',
        list: [
          'Short hanging (shirts, jackets, blazers): 1000–1050 mm clear vertical space.',
          'Long hanging (overcoats, maxi dresses): 1500–1650 mm clear vertical space.',
          'Mid-length hanging (trousers on hangers, skirts): 1100–1200 mm clear vertical space.',
        ],
      },
      {
        title: 'Shelf spacing & drawer ergonomics.',
        body: 'Shelves for folded knitwear and t-shirts should be spaced 280–320 mm apart. Wider gaps cause tall clothing stacks '
          + 'to topple over. Internal drawers should be positioned between 300 mm and 1200 mm from the floor for comfortable '
          + 'reach without stooping. Shoe shelves require 180–220 mm height per pair.',
      },
      {
        title: 'Bay widths and shelf deflection limits.',
        body: 'For standard 18 mm MFC or veneered MDF, keep shelf spans under 800–900 mm to prevent sagging under heavy loads. '
          + 'Wider wardrobes should be divided into multiple narrower bays using vertical partitions (gables).',
      },
    ],
    faqs: [
      [
        'What is the standard depth of a fitted wardrobe?',
        'A standard hanging wardrobe needs 600 mm overall depth (about 550 mm clear inside) so adult hangers and coat sleeves '
          + 'clear the doors. Sliding door wardrobes typically need 600–650 mm overall to allow for the front track lanes.',
      ],
      [
        'How high should a hanging rail be for shirts versus long coats?',
        'Allow 1000–1050 mm clear vertical space for shirts, jackets and folded trousers, and 1500–1650 mm for full-length '
          + 'coats and dresses. Two stacked short-hanging rails fit comfortably in a 220–240 cm tall wardrobe.',
      ],
      [
        'What is the ideal shelf spacing for folded clothes and shoes?',
        'Space shelves 280–320 mm apart for folded jumpers and t-shirts so stacks stay tidy, and 180–220 mm per tier for shoes.',
      ],
      [
        'How wide can an 18 mm wardrobe shelf be without sagging?',
        'Keep 18 mm MFC or MDF shelves under 800–900 mm wide; wider spans should be split with a vertical partition.',
      ],
    ],
  },
  hingeGuide,
  closetGuide,
  {
    slug: 'guides/kitchen-layout-planning',
    published: '2026-11-04',
    updated: '2026-12-15',
    label: 'How to plan a kitchen cabinet layout',
    title: 'Kitchen Layout Planning Guide — Base, Wall & Tall Units',
    description: 'Plan a kitchen cabinet layout around room measurements, appliances, and access. '
      + 'Review base, wall, and tall units in 3D before building.',
    eyebrow: 'KITCHEN ERGONOMICS & LAYOUT GUIDE',
    heading: 'Plan your kitchen layout.\nStart with the room.',
    intro: 'Prepare a room sketch, appliance information and storage requirements before arranging kitchen units. '
      + 'Use 3D layouts to verify workflow ergonomics and service clearances.',
    shape: 'regular',
    rooms: ['kitchen', 'laundry'],
    sections: [
      {
        title: 'Record the room perimeter and existing utility services.',
        body: 'Measure each wall and note the exact locations of water supply lines, waste drainage, gas inlets, '
          + 'electrical circuits, and cooker hood ventilation extraction ducts. Use our [2D & 3D room planner](/2d-3d-room-planner/) '
          + 'to model walls and service points accurately.',
      },
      {
        title: 'Gather appliance specifications before sizing cabinetry.',
        body: 'Obtain installation specification sheets for your oven, hob, dishwasher, sink, and refrigerator. '
          + 'Verify appliance cut-out dimensions, required ventilation air gaps, and door opening clearances. '
          + 'Ensure dishwasher placement allows adjacent plumbing connections.',
        list: [
          'Record appliance model numbers, electrical loads, and installation cut-outs.',
          'Verify worktop depth (typically 600–650 mm) and carcass depth (560–580 mm).',
          'Maintain minimum 50 mm clearance behind appliances for service runs and plumbing.',
        ],
      },
      {
        title: 'Arrange base, wall and tall cabinets logically.',
        body: 'Organize the kitchen around the classic work triangle: food storage, prep/cleaning, '
          + 'and cooking. In our [kitchen cabinet design software](/kitchen-cabinet-design-software/), place base drawers near prep areas, '
          + 'heavy pan pull-outs under the hob, and tall pantry units on the outer ends of runs.',
      },
      {
        title: 'Review the layout with your installer before ordering.',
        body: 'Export technical drawings to review unit positions, continuous worktop lengths, plinth levelling, '
          + 'and corner clearances with your kitchen fitter. Confirm wall fixings, service voids, and worktop joints.',
      },
    ],
    faqs: [
      [
        'What is the standard depth of kitchen base cabinets and worktops?',
        'Modular base carcasses are typically 560–580 mm deep under a 600–650 mm worktop, leaving room for door fronts '
          + 'and a rear service void for pipes and cables.',
      ],
      [
        'How much walkway space should I leave between kitchen cabinet runs?',
        'Leave at least 1000–1200 mm clear walkway between opposing cabinet runs so drawers, oven doors and dishwashers '
          + 'can open safely without colliding.',
      ],
      [
        'What are standard widths for modular kitchen base and wall cabinets?',
        'Common modular widths are 600 mm, 800 mm and 1000 mm for base units, with 720 mm or 900 mm tall wall cupboards '
          + 'and 600 mm appliance housings.',
      ],
      [
        'Can I plan a kitchen layout in 3D online for free?',
        'Yes. You can model your room walls, arrange base, wall and tall units with continuous worktops and plinths, '
          + 'and inspect clearances in 3D for free in your browser.',
      ],
    ],
  },
  {
    slug: 'guides/read-a-cabinet-cutting-list',
    published: '2026-11-04',
    updated: '2026-12-15',
    label: 'How to read a cabinet cutting list',
    title: 'How to Read a Cabinet Cutting List: Workshop Guide',
    description: 'Understand cabinet cutting list dimensions, quantities, and materials. '
      + 'Check finished part sizes and edge-banding allowances before cutting.',
    eyebrow: 'WORKSHOP DOCUMENTATION & CUT LISTS',
    heading: 'Read a cabinet cutting list.\nCheck every part before cutting.',
    intro: 'A cutting list translates a 3D furniture design into panel parts for cutting. '
      + 'Read it alongside dimensioned drawings and understand workshop machining allowances.',
    shape: 'regular',
    sections: [
      {
        title: 'Match each line item to a component in the drawing.',
        body: 'Begin by referencing the cabinet elevation and cross-section drawings to identify each part: side gables, '
          + 'bottom decks, top stretchers, adjustable shelves, partitions, back panels, and door leaves. Check both part '
          + 'quantities and dimensions carefully using our [cabinet cut list generator](/cabinet-cut-list-generator/).',
      },
      {
        title: 'Check units, material specification and board thickness.',
        body: 'Confirm measurement units (millimetres are standard in cabinetmaking workshops). Group parts by board material '
          + 'and thickness (e.g. 18 mm MFC for carcasses, 6 mm MDF for backs). Each part’s length runs with the grain '
          + 'on veneered or woodgrain decors.',
        list: [
          'Verify current drawing revision number matches the cutting list revision.',
          'Check part counts, board thicknesses, and material specifications.',
          'Note grain direction: vertical for gables and doors, horizontal for shelves.',
        ],
      },
      {
        title: 'Distinguish finished dimensions from saw cutting sizes.',
        body: 'FurniDraw cutting lists report finished component sizes. If applying 1 mm or 2 mm thick edge banding, '
          + 'confirm whether your panel saw operator or CNC software requires pre-banding dimensional deductions '
          + 'to achieve the exact finished size after banding is applied.',
      },
      {
        title: 'Review the complete build before releasing to the workshop.',
        body: 'Re-verify site measurements before cutting panels. Ensure assembly joinery (System 32 confirmat screws, '
          + 'cam-and-dowel fasteners, or pocket screws) and hinge plate positions align with the parts schedule '
          + 'in our [furniture making software](/furniture-making-software/).',
      },
    ],
    faqs: [
      [
        'Are FurniDraw cutting list measurements finished sizes or saw cut sizes?',
        'They are finished component sizes in millimetres. If you apply 1 mm or 2 mm edge banding, confirm whether your '
          + 'panel saw or supplier deducts banding thickness before cutting.',
      ],
      [
        'Which measurement shows the woodgrain direction on a cutting list?',
        'Each component is listed with its length running along the grain—vertical on side gables and doors, horizontal on shelves.',
      ],
      [
        'What board thicknesses appear on a standard cabinet cutting list?',
        'Carcass sides, tops, bases, partitions, shelves and fronts are grouped under 18 mm boards, while recessed rear panels '
          + 'are listed separately under 6 mm backing boards.',
      ],
      [
        'Does the cutting list include hardware counts?',
        'Hardware is listed on its own schedule alongside the cutting list, detailing hinges, drawer runners, rails and connectors.',
      ],
    ],
  },
  {
    slug: 'guides/custom-wardrobe-vs-modular-systems',
    published: '2026-12-25',
    updated: '2026-12-25',
    label: 'Custom fitted wardrobe vs. modular systems (IKEA PAX)',
    title: 'Custom Fitted Wardrobe vs Modular Systems (IKEA PAX): Fit Guide',
    description: 'Compare custom fitted wardrobes with modular systems like IKEA PAX: fixed 50/75/100 cm widths '
      + 'vs wall-to-wall alcoves, sloped ceilings, full height & cut lists.',
    eyebrow: 'CUSTOM JOINERY VS. MODULAR WARDROBES',
    heading: 'Custom fitted wardrobe vs. modular systems.\nWhen fixed modules fit—and when they don’t.',
    intro: 'Flat-pack modular wardrobe systems like IKEA PAX are quick to price, but fixed widths and heights leave '
      + 'dead space in alcoves, under stairs and beneath sloped ceilings. Compare exact dimensions before you commit.',
    shape: 'alcove',
    rooms: ['bedroom', 'dressing', 'under-stairs'],
    sections: [
      {
        title: 'Fixed module widths (50 / 75 / 100 cm) vs. exact wall-to-wall sizing.',
        body: 'Modular wardrobe systems work in fixed frame increments—typically 50, 75 and 100 cm wide, and fixed heights such as '
          + '201 or 236 cm. If your bedroom wall happens to be 204 cm wide with a 242 cm ceiling, modular frames fit neatly with small fillers. '
          + 'If your alcove is 188 cm, 265 cm or 318 cm wide, fixed carcasses force you to leave 13–38 cm of unused gap or pack out '
          + 'wide blank filler panels. In our [free 3D wardrobe designer](/wardrobe-designer/) or [custom closet designer](/custom-closet-designer/), '
          + 'every bay divides your exact room width evenly with clean 30–50 mm scribing fillets.',
      },
      {
        title: 'Where custom built-in wardrobes clearly beat flat-pack systems.',
        body: 'Four common room features make standard rectangular modular frames impractical without heavy on-site cutting:',
        list: [
          'Chimney-breast alcoves with shallow depths (40–52 cm) or out-of-plumb plaster walls—plan these in our [alcove wardrobe designer](/alcove-wardrobe-designer/).',
          'Loft conversions and eaves with pitched roofs—angled doors and raked tops require a [sloped ceiling wardrobe designer](/sloped-ceiling-wardrobe-designer/).',
          'Triangular hallways beneath stairs—model stepped or sloped fronts in our [under stairs storage planner](/under-stairs-wardrobe/).',
          'Tall ceilings (255–300 cm) where a 236 cm frame leaves a dusty gap above the wardrobe instead of full-height seasonal storage.',
        ],
      },
      {
        title: 'Board construction, depth & sliding door clearances.',
        body: 'Custom joinery built from 18 mm MFC or veneered MDF with 6 mm rebated backs, full-height partitions and '
          + 'chosen concealed hardware handles heavy shelves and tall doors without bowing. Modular systems use lighter honeycomb '
          + 'or thinner panels to keep flat-pack weight down, and fixed depths (35 or 58 cm). If you are fitting a tight bedroom, '
          + 'check how a custom-depth carcass behaves in our [sliding door wardrobe designer](/sliding-door-wardrobe-designer/) and '
          + '[standard wardrobe dimensions guide](/guides/standard-wardrobe-dimensions/).',
      },
      {
        title: 'How to compare both options for your exact room before buying.',
        body: 'Measure your opening at three heights using our [measuring checklist](/guides/measure-for-a-fitted-wardrobe/), '
          + 'then enter those exact numbers into FurniDraw free in your browser. Even if you later get quotes from a local carpenter '
          + 'or compare against a modular planner, a dimensioned 3D model and [cabinet cutlist](/cabinet-cut-list-generator/) '
          + 'lets every joiner quote on the exact same layout, board count and hardware schedule.',
      },
    ],
    faqs: [
      [
        'When is a modular wardrobe like IKEA PAX better than a custom fitted wardrobe?',
        'Modular frames work well on straight, level walls whose width closely matches 50, 75 or 100 cm multiples and standard '
          + 'ceiling heights, especially if you want fast flat-pack self-assembly on a tight budget.',
      ],
      [
        'Why do modular wardrobes waste space in alcoves and under sloped ceilings?',
        'Because standard frames are rectangular and only come in fixed widths and heights. Any leftover centimetres on the sides '
          + 'or above the top become boxed-in filler or unreachable dust traps, whereas custom joinery adapts to the exact opening.',
      ],
      [
        'Can I design a custom alternative to PAX online for free?',
        'Yes. Enter your wall width, height and depth in FurniDraw free in your browser—no signup needed—to split custom bays, '
          + 'add rails, drawers and sliding or hinged doors, and export dimensioned drawings for a local joiner or DIY build.',
      ],
      [
        'Is building a custom fitted wardrobe from a cut list cheaper than hiring a national fitted-wardrobe brand?',
        'Often yes. Ordering pre-cut, edge-banded 18 mm boards from a local timber merchant using a verified cutlist and hiring '
          + 'an independent carpenter to install them frequently costs less than national showroom brands while matching the exact room.',
      ],
    ],
  },
];

export const guidesHub: Guide = {
  slug: 'guides',
  label: 'Guides',
  title: 'Furniture Design & Cabinetry Guides | FurniDraw',
  description: 'Practical woodworking, measuring, and cabinetry planning guides. '
    + 'Learn standard dimensions, hinge clearances, and cut list reading.',
  eyebrow: 'CABINETRY KNOWLEDGE & WORKSHOP GUIDES',
  heading: 'Furniture design & joinery guides.\nMeasure, plan & build with precision.',
  intro: 'Explore practical engineering guides, measurement checklists, and joinery standards '
    + 'written by cabinetmakers and CAD engineers for fitted furniture projects.',
  shape: 'regular',
  sections: [
    {
      title: 'Planning and measuring built-in furniture.',
      body: 'Successful custom cabinetry starts on site with accurate dimensions. Learn how to record clear room dimensions, '
        + 'handle out-of-plumb walls, and decide between custom joinery and flat-pack frames with our '
        + '[custom fitted wardrobe vs. modular systems guide](/guides/custom-wardrobe-vs-modular-systems/). Plan directly in our '
        + '[free online wardrobe designer](/wardrobe-designer/), [custom closet designer](/custom-closet-designer/), '
        + '[sliding door wardrobe designer](/sliding-door-wardrobe-designer/) or [under stairs storage planner](/under-stairs-wardrobe/). '
        + 'Consult our checklist on [how to measure for a fitted wardrobe](/guides/measure-for-a-fitted-wardrobe/).',
    },
    {
      title: 'Ergonomic standards for custom storage.',
      body: 'Ensure your fitted wardrobes and closets are comfortable to use every day. Reference our '
        + '[standard wardrobe dimensions guide](/guides/standard-wardrobe-dimensions/) for hanging rail drops, drawer depths, '
        + 'and shelf spacing tailored to your clothing collection.',
    },
    {
      title: 'Hardware engineering and hinge clearances.',
      body: 'Understand concealed European cup hinges, mounting plate setbacks, and opening angles. Learn when to specify '
        + '[155° zero-protrusion hinges](/guides/cabinet-hinge-types-guide/) to protect internal drawer fronts from colliding with open doors.',
    },
    {
      title: 'Kitchen layouts and appliance ergonomics.',
      body: 'Organize modular base, wall, and tall units around the classic kitchen work triangle. Follow our '
        + '[kitchen layout planning guide](/guides/kitchen-layout-planning/) and design runs with continuous worktops and plinths '
        + 'using our [kitchen cabinet design software](/kitchen-cabinet-design-software/).',
    },
    {
      title: 'From 3D model to workshop cutting list.',
      body: 'Translate 3D parametric models into accurate panel cutting schedules. Understand finished part sizes, '
        + 'grain direction, and edge-banding deductions using our [guide on how to read a cutting list](/guides/read-a-cabinet-cutting-list/) '
        + 'and [cabinet cut list generator](/cabinet-cut-list-generator/).',
    },
  ],
};

export const guides: readonly Guide[] = [...productPages, ...nichePages, ...storagePages, guidesHub, ...guideArticles];
