import type { Guide } from './guide-types';

/** Additional high-intent storage landing pages backed directly by sliding-door, custom-closet and preset cabinet geometry. */
export const storagePages: readonly Guide[] = [
  {
    slug: 'custom-closet-designer',
    label: 'Custom closet designer',
    title: 'Free 3D Custom Closet Designer & Planner | FurniDraw',
    description: 'Free online 3D custom closet designer and organizer planner. Size reach-in or walk-in closet '
      + 'systems in inches or cm, plan drawers & shelves, export cut lists.',
    eyebrow: 'CUSTOM CLOSET DESIGNER & ORGANIZER PLANNER',
    heading: 'Custom closet designer online.\nPlan reach-in & walk-in closets in 3D.',
    intro: 'Design a custom closet system tailored to your exact wall measurements—in inches or centimetres. '
      + 'Plan double hanging, drawers, shoe shelves and doors free in your browser with no signup.',
    shape: 'regular',
    rooms: ['dressing', 'bedroom'],
    sections: [
      {
        title: 'Free online closet design tool for reach-in and walk-in spaces.',
        body: 'Whether you are upgrading a tight reach-in bedroom closet or building a full dressing room, '
          + 'FurniDraw lets you model every wall to the exact inch or millimetre. Switch freely between inches, '
          + 'centimetres and millimetres in the studio, inspect real 3D proportions, and test door swings before buying materials. '
          + 'For full dressing rooms, also explore our [walk-in closet planner](/walk-in-closet-planner/) and '
          + '[walk-in layout examples](/designs/walk-in-wardrobes/).',
      },
      {
        title: 'Plan your custom closet organizer around what you actually own.',
        body: 'A good custom closet system starts with an inventory of your clothes, not generic fixed kits. '
          + 'Enter your counts of shirts, long coats, folded knitwear, trousers and shoes and let Auto design propose '
          + 'a balanced closet layout—or drag dividers, shelves, drawers and hanging rods by hand.',
        list: [
          'Double short-hanging sections (about 40–42 in / 100–105 cm each) to double shirt and jacket capacity.',
          'Dedicated long-hanging bays (60–65 in / 150–165 cm) for dresses and overcoats.',
          'Closet drawer towers and spaced shoe shelving (7–9 in / 18–22 cm per tier) sized to clear hinged or sliding doors.',
          'High upper shelves for luggage, seasonal bins and bedding.',
        ],
      },
      {
        title: 'How to organize a small closet without wasted inches.',
        body: 'Off-the-shelf wire racks and fixed-width modular frames often leave awkward 6-to-10-inch dead zones at each end '
          + 'of a small reach-in closet. Designing a custom-fit closet fills the wall cleanly edge to edge with scribing fillers, '
          + 'and lets you compare open shelving, hinged doors or space-saving doors in our '
          + '[sliding door wardrobe designer](/sliding-door-wardrobe-designer/). See our guide on '
          + '[custom fitted wardrobes vs. modular systems](/guides/custom-wardrobe-vs-modular-systems/) and '
          + '[closet vs. wardrobe dimensions](/guides/closet-vs-wardrobe/).',
      },
      {
        title: 'From 3D closet planner to workshop cutlists and shop drawings.',
        body: 'Once your closet layout looks right in 3D—and you can preview it with an AI room render—export dimensioned '
          + 'elevations, section drawings, hardware counts and a millimetre [cabinet cutlist](/cabinet-cut-list-generator/) '
          + 'for DIY building or your local carpenter. Designing is 100% free with no account; see our transparent '
          + '[pricing](/pricing/) for optional drawing and render exports.',
      },
    ],
    faqs: [
      [
        'Is this custom closet designer free to use online?',
        'Yes. You can draw your room, size a reach-in or walk-in closet in 3D, arrange hanging rods, shelves and drawers, '
          + 'and save drafts completely free in your browser with no account required.',
      ],
      [
        'Can I design a custom closet in inches instead of centimetres?',
        'Yes. The FurniDraw studio supports inches, centimetres and millimetres, and you can switch units at any time while designing.',
      ],
      [
        'What is the minimum depth for a custom reach-in closet?',
        'Allow at least 22–24 inches (55–60 cm) of clear internal depth for clothes on hangers so sleeves clear the doors, '
          + 'or 14–16 inches (35–40 cm) for folded-clothing and shoe shelves.',
      ],
      [
        'Can I use FurniDraw to plan a small closet organizer?',
        'Yes. Enter your exact opening width—even narrow 36-to-60-inch closets—and arrange double hanging, slim drawers and '
          + 'adjustable shelves so every inch of vertical height is used.',
      ],
      [
        'Can I hand the closet plans to a local carpenter or build it myself?',
        'Yes. Exported A3 PDF technical drawings include dimensioned elevations, hardware lists and finished panel cutlists '
          + 'ready for DIY fabrication or a local cabinetmaker.',
      ],
    ],
  },
  {
    slug: 'sliding-door-wardrobe-designer',
    label: 'Sliding wardrobe designer',
    title: 'Sliding Wardrobe Designer — Free 3D Door Planner | FurniDraw',
    description: 'Free 3D sliding wardrobe designer for small bedrooms & fitted walls. Plan 2- or 3-track '
      + 'sliding wardrobe doors, mirrors, drawers & cut lists — no signup.',
    eyebrow: 'SLIDING WARDROBE PLANNER & 3D DOOR DESIGNER',
    heading: 'Sliding door wardrobe designer.\nPlan tracks, mirrors & internals in 3D.',
    intro: 'Plan custom sliding wardrobes that save floor space in small bedrooms. '
      + 'Set exact wall dimensions, configure 2-track or 3-track sliding wardrobe doors with wood or mirror panels, and check drawer access in 3D.',
    shape: 'regular',
    rooms: ['bedroom', 'dressing'],
    sections: [
      {
        title: 'Sliding wardrobe designs for small bedrooms and tight walkways.',
        body: 'Hinged doors need 50–60 cm of clear floor space in front of the wardrobe to swing open beside a bed. '
          + 'Sliding wardrobe doors glide along flush tracks inside the front of the carcass, so zero walkway clearance is lost—'
          + 'ideal for small bedrooms and narrow guest rooms. Use our [free 3D wardrobe designer](/wardrobe-designer/) or '
          + '[bedroom wardrobe layouts](/designs/bedroom/) to compare hinged and sliding fronts in your exact room.',
      },
      {
        title: '2-track and 3-track systems: bottom-running or top-hung.',
        body: 'FurniDraw models real sliding hardware rules rather than flat sliding boxes. Tracks sit recessed inside the top '
          + 'and base panels, and every internal partition, shelf and fitting stops behind the track lanes so leaves glide cleanly '
          + 'in front of them.',
        list: [
          'Carcass depth from 550 mm minimum, with front track depth reserved automatically.',
          '2-track systems (alternating back and front leaves) or 3-track systems where each of three leaves runs on its own lane.',
          'Bottom-running rollers carried by the base track, or top-hung leaves suspended from the head track.',
          'Leaf widths from 450 to 1200 mm, heights up to 2600 mm, spans up to 3000 mm, with 30 mm overlap so no gap shows when shut.',
        ],
      },
      {
        title: 'Mirror wardrobe doors, plain slabs & aluminium-framed glass.',
        body: 'Configure frameless plain slab sliding doors with flush recessed pulls (protruding handles are avoided automatically so passing '
          + 'leaves never collide), or choose aluminium-framed mirror wardrobe doors, board or glass infills split by horizontal transoms. '
          + 'Full-height mirror panels also bounce daylight across compact bedrooms. '
          + 'Review [standard wardrobe dimensions](/guides/standard-wardrobe-dimensions/) for hanging depths behind sliding tracks.',
      },
      {
        title: 'Check internal drawer clearance behind sliding leaves.',
        body: 'The most common mistake in sliding wardrobe planning is placing an internal drawer across a bay boundary that a sliding '
          + 'leaf always blocks. A 2-track system opens at most half the front at once, while a 3-track system opens up to two-thirds. '
          + 'FurniDraw checks drawer access against the sliding leaves and exports workshop-ready elevations and '
          + '[cabinet cutlists](/cabinet-cut-list-generator/) for your joiner.',
      },
    ],
    faqs: [
      [
        'How deep does a sliding door wardrobe need to be?',
        'Allow at least 60–65 cm total depth for hanging clothes behind sliding doors: adult hangers need about 52–55 cm of clear '
          + 'internal depth, plus the track lanes at the front of the carcass (FurniDraw enforces a 550 mm minimum carcass depth).',
      ],
      [
        'Should I choose a 2-track or 3-track sliding wardrobe?',
        'A 2-track system suits two or four leaves and keeps track depth compact, exposing up to half the wardrobe at once. '
          + 'A 3-track system for three leaves lets two leaves stack behind the third, opening up to two-thirds of the front for wider drawer access.',
      ],
      [
        'Can I design sliding wardrobe doors with mirrors or split panels?',
        'Yes. Aluminium-framed sliding leaves support board, mirror and glass infills in a single panel or split horizontally by transoms.',
      ],
      [
        'Can I design a sliding door wardrobe online for free?',
        'Yes. Designing the room, sliding doors, internal bays and finishes in 3D is free in your browser with no account required; '
          + 'credits apply only when exporting drawings or AI renders.',
      ],
    ],
  },
  {
    slug: 'custom-cabinet-designer',
    label: 'Custom cabinet designer',
    title: 'Free Online Custom Cabinet & Storage Designer 3D | FurniDraw',
    description: 'Free online cabinet design tool for custom chests of drawers, sideboards, TV units & hallway shoe cabinets. '
      + 'Resize to the millimetre in 3D and export cut lists.',
    eyebrow: 'CUSTOM CABINET & STORAGE DESIGNER',
    heading: 'Custom cabinet designer online.\nChests, sideboards & TV units in 3D.',
    intro: 'Design bespoke storage cabinets to your exact wall dimensions—from bedroom chests of drawers and living-room sideboards '
      + 'to low TV units and slim hallway shoe cabinets—free in your browser.',
    shape: 'regular',
    rooms: ['living', 'hallway', 'dining'],
    starter: { kind: 'piece', preset: 'chest' },
    sections: [
      {
        title: 'Start from a ready storage cabinet and size it to the millimetre.',
        body: 'You do not have to build every cabinet from scratch. FurniDraw includes ready parametric starting pieces that you can '
          + 'resize freely and adjust internally, all built with real 18 mm carcass boards and 6 mm recessed backs:',
        list: [
          'Chest of drawers (starting at 80 × 90 × 45 cm) for bedrooms and dressing areas.',
          'Sideboard (starting at 180 × 75 × 45 cm) for living and dining rooms.',
          'Low TV unit (starting at 200 × 50 × 40 cm) sized to sit cleanly beneath a screen.',
          'Slim shoe cabinet (starting at 80 × 120 × 35 cm) tailored for hallways.',
        ],
      },
      {
        title: 'Configure drawers, doors, shelves and finishes in real time.',
        body: 'Combine external drawers on bottom-mounted runners, hinged doors with Slab, Shaker, Profiled or Rail fronts, and '
          + 'adjustable shelving bays. Choose whether the piece stands on a recessed plinth or directly on the floor, and inspect '
          + 'woodgrain decors and matt finishes inside our [3D furniture designer](/3d-furniture-configurator/).',
      },
      {
        title: 'Plan whole rooms with matching cabinets and wardrobes.',
        body: 'Place custom cabinets alongside fitted wardrobes or kitchen runs inside the same [2D & 3D room planner](/2d-3d-room-planner/), '
          + 'or start from [living room storage ideas](/designs/living-room/) and [hallway layouts](/designs/hallway/). '
          + 'Check door swings, walkway widths and wall proportions together before a single board is ordered.',
      },
      {
        title: 'Workshop drawings, hardware schedules and finished cutlists.',
        body: 'When the cabinet is ready, export A3 PDF [furniture technical drawings](/furniture-technical-drawings/) including front '
          + 'elevations, shop drawings, door drilling sheets, hardware counts and finished panel sizes from our '
          + '[cabinet cut list generator](/cabinet-cut-list-generator/). Designing is free; see [pricing](/pricing/) for export credits.',
      },
    ],
    faqs: [
      [
        'What types of custom cabinets can I design in FurniDraw?',
        'You can design chests of drawers, sideboards, TV units, hallway shoe cabinets, fitted wardrobes, custom closets, '
          + 'under-stairs storage and modular kitchen cabinets in the same browser studio.',
      ],
      [
        'Is this online cabinet design tool free to use?',
        'Yes. Planning rooms, resizing cabinets, adding drawers or doors and viewing them in 3D is 100% free with no account or download. '
          + 'Optional credits are used only when exporting formal PDF drawings or AI renders.',
      ],
      [
        'Can I give the cabinet cut list directly to a carpenter or board supplier?',
        'Yes. Every cabinet generates finished component dimensions grouped by board thickness (18 mm carcass, 6 mm back), '
          + 'edge-banding marks and hardware quantities.',
      ],
      [
        'Can I design kitchen base and wall cabinets too?',
        'Yes. For full kitchen runs with continuous worktops, plinths and appliance openings, use our '
          + 'kitchen cabinet design software inside the same studio.',
      ],
    ],
  },
];
