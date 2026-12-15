import type { Guide } from './guide-types';

/** Additional high-intent storage landing pages backed directly by sliding-door and preset cabinet geometry. */
export const storagePages: readonly Guide[] = [
  {
    slug: 'sliding-door-wardrobe-designer',
    label: 'Sliding door wardrobe designer',
    title: 'Sliding Door Wardrobe Designer — Free 3D Planner | FurniDraw',
    description: 'Design a sliding door wardrobe online for free in 3D. Configure 2-track or 3-track doors, '
      + 'mirror or wood panels, and internal drawer clearances with workshop cut lists.',
    eyebrow: 'SLIDING DOOR WARDROBE PLANNER & 3D CAD',
    heading: 'Sliding door wardrobe designer.\nPlan tracks, panels & internals in 3D.',
    intro: 'Plan custom sliding door wardrobes that save floor space in tight bedrooms. '
      + 'Set exact dimensions, choose 2-track or 3-track doors with plain or framed mirror panels, and check drawer access in 3D.',
    shape: 'regular',
    sections: [
      {
        title: 'Why choose a sliding door wardrobe for a tight bedroom.',
        body: 'Hinged doors need 50–60 cm of clear floor space in front of the wardrobe to swing open beside a bed. '
          + 'Sliding leaves run along flush tracks inside the front of the carcass, so zero walkway clearance is lost. '
          + 'Use our [free 3D wardrobe designer](/wardrobe-designer/) to switch any straight wardrobe between hinged and sliding fronts '
          + 'and compare access in real time.',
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
        title: 'Plain slab leaves or aluminium-framed board, mirror and glass.',
        body: 'Configure frameless plain slab doors with flush recessed pulls (protruding handles are avoided automatically so passing '
          + 'leaves never collide), or choose aluminium-framed leaves with board, mirror or glass infills split by horizontal transoms. '
          + 'Review [standard wardrobe dimensions](/guides/standard-wardrobe-dimensions/) for hanging depths behind sliding tracks.',
      },
      {
        title: 'Check internal drawer clearance behind sliding leaves.',
        body: 'The most common mistake in sliding wardrobe planning is placing an internal drawer across a bay boundary that a sliding '
          + 'leaf always blocks. A 2-track system opens at most half the front at once, while a 3-track system opens up to two-thirds. '
          + 'FurniDraw checks drawer access against the sliding leaves and exports workshop-ready elevations and '
          + '[cabinet cutting lists](/cabinet-cut-list-generator/) for your joiner.',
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
    title: 'Free Online Custom Cabinet Designer in 3D | FurniDraw',
    description: 'Free online cabinet design tool for custom chests of drawers, sideboards, TV units and hallway shoe cabinets. '
      + 'Resize to the millimetre in 3D and export cut lists.',
    eyebrow: 'CUSTOM CABINET & STORAGE DESIGNER',
    heading: 'Custom cabinet designer online.\nChests, sideboards & TV units in 3D.',
    intro: 'Design bespoke storage cabinets to your exact wall dimensions—from bedroom chests of drawers and living-room sideboards '
      + 'to low TV units and slim hallway shoe cabinets—free in your browser.',
    shape: 'regular',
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
          + 'woodgrain decors and matt finishes inside our [3D furniture configurator](/3d-furniture-configurator/).',
      },
      {
        title: 'Plan whole rooms with matching cabinets and wardrobes.',
        body: 'Place custom cabinets alongside fitted wardrobes or kitchen runs inside the same [2D & 3D room planner](/2d-3d-room-planner/). '
          + 'Check door swings, walkway widths and wall proportions together before a single board is ordered.',
      },
      {
        title: 'Workshop drawings, hardware schedules and finished cut lists.',
        body: 'When the cabinet is ready, export A3 PDF [furniture technical drawings](/furniture-technical-drawings/) including front '
          + 'elevations, shop drawings, door drilling sheets, hardware counts and finished panel sizes from our '
          + '[cabinet cut list generator](/cabinet-cut-list-generator/). Designing is free; see [pricing](/pricing/) for export credits.',
      },
    ],
    faqs: [
      [
        'What types of custom cabinets can I design in FurniDraw?',
        'You can design chests of drawers, sideboards, TV units, hallway shoe cabinets, fitted wardrobes, alcove cupboards, '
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
