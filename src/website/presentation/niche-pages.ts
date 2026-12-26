import type { Guide } from './guide-types';

/** Niche commercial landing pages targeting high-intent long-tail search terms. */
export const nichePages: readonly Guide[] = [
  {
    slug: '2d-3d-room-planner',
    label: '2D & 3D room & floor planner',
    title: 'Free 2D/3D Room & Floor Planner for Cabinetry | FurniDraw',
    description: 'Free online 2D/3D room and floor planner with AI renders. Draw walls, doors & sloped ceilings, '
      + 'fit custom closets or kitchens & export shop drawings.',
    eyebrow: 'FREE 2D/3D ROOM & FLOOR PLANNER',
    heading: '2D & 3D room and floor planner.\nFit custom cabinetry into your real space.',
    intro: 'Draw walls, define room dimensions, place doors and windows, and design custom-fitted furniture in one synchronized 2D/3D workspace.',
    shape: 'regular',
    rooms: ['bedroom', 'kitchen', 'office'],
    sections: [
      {
        title: 'Interactive 2D floor plan with real-time 3D synchronisation.',
        body: 'Start with the room perimeter. FurniDraw lets you input wall lengths, wall angles, and partition offsets. '
          + 'Switch instantly between top-down 2D floor plans for exact dimensioning and interactive 3D navigation to inspect '
          + 'room proportions, sightlines, and ceiling clearance around custom joinery created in our '
          + '[free online wardrobe designer](/wardrobe-designer/).',
      },
      {
        title: 'Model walls, obstructions, chimney breasts & sloped ceilings.',
        body: 'Real rooms are rarely simple boxes. Our room engine supports 7 architectural room templates including '
          + 'straight walls, corner rooms, chimney breast alcoves, L-shaped spaces, and walk-in dressing areas. '
          + 'Incorporate sloped attic roofs, ceiling boxing, structural pillars, and staircase bulkheads directly into the model.',
        list: [
          'Support for alcoves, pillars, staircase bulkheads, and sloped ceiling planes.',
          'Precise positioning of door openings, window reveals, and heating radiators.',
          'Automatic detection of wall references and clearance lines.',
        ],
      },
      {
        title: 'Fit parametric cabinets directly into awkward room layouts.',
        body: 'Place wardrobes or modular cabinetry against walls and watch them snap to structural boundaries. '
          + 'Resize cabinets to fill alcoves wall-to-wall with automated scribing allowances. You can also plan '
          + '[kitchen cabinet design software](/kitchen-cabinet-design-software/) runs with continuous worktops and plinths.',
      },
      {
        title: 'Test door swings, clearances & walkway tolerances in 3D.',
        body: 'Avoid costly installation surprises. Verify that hinged wardrobe doors clear bedside tables, that drawers extend '
          + 'fully without hitting door frames, and that minimum walkway clearances (typically 800–900 mm) are preserved throughout the space.',
      },
    ],
    faqs: [
      [
        'Can I draw non-square rooms or angled walls?',
        'Yes. FurniDraw supports custom corner angles, alcoves, pillar protrusions, and sloped ceiling sections.',
      ],
      [
        'Do furniture pieces snap to the walls in 2D?',
        'Yes. Cabinets automatically align and snap flush against selected walls.',
      ],
      [
        'Can I plan both bedrooms and kitchens in the same planner?',
        'Yes. The 2D/3D studio allows you to configure fitted wardrobes, closets, and modular kitchen cabinet runs.',
      ],
      [
        'Is the room planner free to use?',
        'Yes. Room modeling and 3D furniture layout are 100% free with no account required.',
      ],
    ],
  },
  {
    slug: 'sloped-ceiling-wardrobe-designer',
    label: 'Sloped ceiling wardrobe designer',
    title: 'Sloped Ceiling Wardrobe Designer — 3D Attic | FurniDraw',
    description: 'Design custom wardrobes for sloped ceilings and lofts in 3D. '
      + 'Configure angled doors, hanging drops, and dimensioned workshop cutting lists.',
    eyebrow: 'SLOPED CEILING & ATTIC WARDROBE DESIGNER',
    heading: 'Sloped ceiling wardrobe designer.\nCustom loft & attic storage.',
    intro: 'Turn awkward loft angles into beautiful storage. '
      + 'Design fitted wardrobes for sloped ceilings with parametric raked doors, custom shelving, and workshop cut lists.',
    shape: 'under-stairs',
    rooms: ['bedroom', 'under-stairs'],
    sections: [
      {
        title: 'Design fitted wardrobes for angled walls and roof slopes.',
        body: 'Attic conversions and mansard roofs present unique challenges for off-the-shelf wardrobes. '
          + 'FurniDraw’s sloped ceiling designer lets you set knee-wall heights, total ceiling height, and the exact roof pitch angle. '
          + 'Similar to our [under-stairs wardrobe designer](/under-stairs-wardrobe/), carcass tops and side gables rake automatically.',
      },
      {
        title: 'Parametric geometry: following rake angles to the exact degree.',
        body: 'Specify the slope start position and degree of pitch. The software calculates the cut angles on vertical partitions, '
          + 'raked top panels, and door stiles. Whether your slope falls to the left or the right, internal shelves align to '
          + 'maximize every centimetre of vertical space.',
        list: [
          'Parametric top outline matching single slopes, stepped tops, and custom profiles.',
          'Automatic calculation of bevel cuts and rake angles on side gables and doors.',
          'Full-height storage in tall sections transitioning to deep drawer bays under the eaves.',
        ],
      },
      {
        title: 'Zone storage for short hanging, shelves & drawers under slopes.',
        body: 'Position full-length hanging where the ceiling is highest, transition to double short-hanging rails in mid-height bays, '
          + 'and place heavy-duty drawers, shoe racks, or pull-out baskets under the lowest eaves where hanging garments cannot fit.',
      },
      {
        title: 'Workshop-ready angled elevations & raked cutting lists.',
        body: 'Fabricating angled furniture requires accurate workshop data. Export dimensioned elevations displaying top panel angles, '
          + 'finished panel heights, and hardware locations using our [cabinet cut list generator](/cabinet-cut-list-generator/).',
      },
    ],
    faqs: [
      [
        'How do I calculate the roof pitch for my attic wardrobe?',
        'Measure the height of the vertical knee wall, the ceiling height where the slope ends, and the horizontal distance between them. '
          + 'Enter these into FurniDraw to generate the exact slope angle.',
      ],
      [
        'Can doors be cut at an angle to fit the sloped ceiling?',
        'Yes. FurniDraw models angled door leaves and calculates specialized hinge positioning along the non-sloped vertical stile.',
      ],
      [
        'What is the minimum recommended height for hanging clothes under a slope?',
        'We recommend a minimum clear height of 1050 mm for shirts and jackets, and 1600 mm for full-length dresses or coats.',
      ],
      [
        'Can I include drawers under low eaves?',
        'Yes. Low knee-wall sections are ideal for deep pull-out drawers that take advantage of the floor depth beneath the eaves.',
      ],
    ],
  },
  {
    slug: 'walk-in-closet-planner',
    label: 'Walk-in closet & wardrobe planner',
    title: 'Free 3D Walk-In Closet & Wardrobe Planner | FurniDraw',
    description: 'Free online 3D walk-in closet & walk-in wardrobe planner. Design small or luxury dressing rooms '
      + 'with hanging bays, shoe shelves, drawers & cut lists.',
    eyebrow: 'WALK-IN CLOSET & WALK-IN WARDROBE PLANNER',
    heading: 'Walk-in closet & wardrobe planner.\nDesign small or luxury dressing rooms in 3D.',
    intro: 'Plan small walk-in closets or luxury dressing rooms in 3D—in inches or centimetres. '
      + 'Compare U-shaped, L-shaped and galley layouts with hanging bays, shoe shelves and drawers.',
    shape: 'regular',
    rooms: ['dressing', 'bedroom'],
    sections: [
      {
        title: 'Design U-shaped, L-shaped and galley walk-in closets in 3D.',
        body: 'Whether transforming a walk-through dressing area or dedicated closet room, FurniDraw helps you plan every wall. '
          + 'Place a wardrobe on each wall and line them up at the corners, so hanging rails, '
          + 'shelving bays, and drawer stacks read as one run.',
      },
      {
        title: 'Calculate storage capacity from your actual garment inventory.',
        body: 'Input your complete wardrobe inventory: shirts, suits, long evening gowns, folded jeans, handbags, and shoes. '
          + 'The planner optimizes vertical space based on our [standard wardrobe dimensions](/guides/standard-wardrobe-dimensions/) '
          + 'by stacking double hanging rails (~2100 mm total height) and giving shoes their own shelves.',
        list: [
          'Wardrobes on adjoining walls that line up at the corners.',
          'Drawer stacks, with shallow drawers for accessories.',
          'Shoe shelves stacked in their own bays.',
        ],
      },
      {
        title: 'Plan corners, doors & interior shelving.',
        body: 'Corner intersections are often wasted space. Check each corner on the plan and in 3D, and leave room for adjacent doors '
          + 'and drawers to open. Configure open-concept boutique closets or enclose bays with glass doors.',
      },
      {
        title: 'Generate accurate material schedules & dimensioned elevations.',
        body: 'Export comprehensive room elevations for every wall of your dressing room. Review carcass dimensions, shelf heights, '
          + 'and hardware placements with your interior designer or joiner. Flexible [pricing](/pricing/) applies only when exporting drawings.',
      },
    ],
    faqs: [
      [
        'What is the minimum room size needed for a walk-in closet?',
        'A single-sided walk-in requires at least 150 cm width (60 cm closet depth + 90 cm walkway). '
          + 'A double-sided closet requires at least 210–240 cm width.',
      ],
      [
        'How deep should walk-in closet shelves and hanging sections be?',
        'Hanging sections require 55–60 cm depth so clothes hangers do not brush against walls. Folded shirt and shoe shelves require 35–40 cm.',
      ],
      [
        'Can I design open-front closets without doors?',
        'Yes. FurniDraw fully supports open boutique-style cabinetry, as well as framed and glass door fronts.',
      ],
      [
        'How do I plan the corners of a walk-in closet?',
        'Place wardrobes on adjoining walls and line them up at the corner. Then check on the plan and in 3D that doors and drawers have room to open.',
      ],
    ],
  },
  {
    slug: 'alcove-wardrobe-designer',
    label: 'Alcove wardrobe designer',
    title: 'Alcove Wardrobe Designer — Built-In Storage | FurniDraw',
    description: 'Design custom alcove wardrobes and chimney breast units in 3D. '
      + 'Calculate scribing fillets, ceiling boxing, plinths, and cut lists.',
    eyebrow: 'ALCOVE WARDROBES & CHIMNEY BREAST CUPBOARDS',
    heading: 'Alcove wardrobe designer.\nBuilt-in chimney breast storage.',
    intro: 'Turn bedroom chimney breast alcoves into seamless built-in storage. '
      + 'Design fitted cupboards that fit recesses perfectly, complete with scribing infills, plinths, and cut lists.',
    shape: 'alcove',
    rooms: ['bedroom', 'living'],
    sections: [
      {
        title: 'Measure and design fitted wardrobes for recesses and alcoves.',
        body: 'Period homes frequently feature chimney breasts flanked by recessed alcoves. Because alcove walls are rarely straight '
          + 'or square, standard freestanding wardrobes leave unsightly gaps. Follow our checklist on '
          + '[how to measure for a fitted wardrobe](/guides/measure-for-a-fitted-wardrobe/) to record widths at multiple heights.',
      },
      {
        title: 'Scribing allowances, infill strips & plinth (toe kick) integration.',
        body: 'The planner provides dedicated side scribing fillets (typically 30–50 mm wide) that allow carpenters to scribe '
          + 'panels tightly against uneven brickwork and skirting boards on-site. Choose whether the wardrobe sits flush with '
          + 'the chimney breast face or recesses slightly to maintain architectural shadow gaps.',
        list: [
          'Built-in scribing fillets for out-of-plumb walls and uneven plasterwork.',
          'Skirting boards of any usual size, taken off where the wardrobe stands.',
          'A filler strip up to a level ceiling.',
        ],
      },
      {
        title: 'Maximize alcove depth for hanging rails, shelves & drawers.',
        body: 'Standard alcove depth is often around 40–50 cm, which is slightly shallower than standard 60 cm hanger depth. '
          + 'You can let the wardrobe stand forward of the chimney breast, its sides in view, or keep it shallow: '
          + 'the hanging rail then faces the front, so clothes hang one behind the other, facing you.',
      },
      {
        title: 'Workshop elevations & cut lists with fitting tolerances.',
        body: 'Export millimetre-accurate cutting lists and front elevations from our [online wardrobe designer](/wardrobe-designer/). '
          + 'Share the documentation with your joiner to ensure all panels and partitions are cut to fit your alcove exactly.',
      },
    ],
    faqs: [
      [
        'What if my alcove walls are not parallel or plumb?',
        'Measure the width at the bottom, middle, and top of the alcove and design to the smallest. FurniDraw cuts the filler strips '
          + 'at the sides wider than their gaps, for your joiner to cut to the walls on site.',
      ],
      [
        'What should I do if my alcove is too shallow for coat hangers?',
        'If your alcove is under 55 cm deep, you can either extend the wardrobe carcass forward into the room with finished sides '
          + 'or hang clothes on rails that face the front.',
      ],
      [
        'Can I build an alcove cupboard with drawers in the lower half?',
        'Yes. A common alcove design features a 3-drawer chest in the bottom section and hanging or shelving space behind doors above.',
      ],
      [
        'Does the software account for high Victorian skirting boards?',
        'Yes. Set the height and thickness of the skirting board in the room. It is taken off where the wardrobe stands, and the assembly '
          + 'plan says how much of it to take off, wall by wall.',
      ],
    ],
  },
  {
    slug: 'cabinet-cut-list-generator',
    label: 'Cabinet cutlist & cut list generator',
    title: 'Free Cabinet Cut List & Cutlist Generator (3D) | FurniDraw',
    description: 'Free 3D cabinet cut list & cutlist generator. Turn wardrobe and kitchen designs into '
      + 'millimetre panel cutlists, edge-banding marks & hardware counts.',
    eyebrow: 'CABINET CUTLIST GENERATOR & WORKSHOP SCHEDULES',
    heading: 'Cabinet cut list & cutlist generator.\n3D panel schedules ready to optimize.',
    intro: 'Transform 3D wardrobe, closet and kitchen designs into accurate workshop cutlists. '
      + 'Generate part-by-part dimensions, board thicknesses, grain direction and hardware counts ready for your saw or cutlist optimizer.',
    shape: 'regular',
    rooms: ['bedroom', 'kitchen'],
    sections: [
      {
        title: 'Convert 3D cabinet designs into accurate workshop cut lists.',
        body: 'Manual cut-list calculations are prone to arithmetic errors, resulting in wasted sheet goods and costly rework. '
          + 'FurniDraw’s cut list generator automatically derives component sizes directly from your 3D parametric model. '
          + 'Review our guide on [how to read a cabinet cutting list](/guides/read-a-cabinet-cutting-list/) for machining allowances.',
      },
      {
        title: 'Track carcass panels, shelves, partitions, fronts & backing boards.',
        body: 'The generated parts list categorizes components logically by assembly role and material thickness. '
          + 'Distinguish 18 mm carcass boards (MDF, MFC, or plywood) from 6 mm backing boards and worktop slabs. '
          + 'Quantities, finished lengths, and finished widths are displayed clearly for workshop efficiency.',
        list: [
          'Component schedule organized by board material and thickness.',
          'Part identification mapping directly to 2D elevations and 3D views.',
          'Exact finished measurements ready for panel saw cutting or CNC optimization.',
        ],
      },
      {
        title: 'Edge marks, grain direction & board thicknesses.',
        body: 'Our documentation details finished component sizes, with an Edges column marking which long and short edges are banded. '
          + 'Each part is listed with its length running along the grain, so woodgrain decors stay consistent. '
          + 'Sizes are finished sizes, so deduct edge banding before cutting.',
      },
      {
        title: 'Export dimensioned CAD drawings & hardware schedules.',
        body: 'Alongside the cut list, download dimensioned workshop elevations, cabinet cross-sections, and a comprehensive '
          + 'hardware schedule. Transparent [pricing](/pricing/) lets you design completely free and pay only when exporting documentation.',
      },
    ],
    faqs: [
      [
        'Are the cutting list dimensions finished sizes or rough cutting sizes?',
        'FurniDraw outputs finished component dimensions. Ask your workshop or board supplier if they require deductions '
          + 'for edge banding thickness before cutting.',
      ],
      [
        'Can I export the cutting list for a cutlist optimizer or sheet nesting software?',
        'Yes. The generated cutlist provides clean millimetre panel dimensions, quantities, board thicknesses and grain direction '
          + 'ready to enter into panel nesting and cutlist optimizer tools.',
      ],
      [
        'Does the cut list include backing board grooves and rebates?',
        'Carcass depths and back board sizes are calculated accounting for a 6 mm back panel set into a rear rebate or groove.',
      ],
      [
        'Is the cut list generator free to use?',
        'You can design cabinets and view parts lists in the browser for free. Exporting formal PDF workshop documentation '
          + 'uses affordable credits.',
      ],
    ],
  },
  {
    slug: 'furniture-technical-drawings',
    label: 'Furniture technical drawings',
    title: 'Furniture Technical Drawings, Generated from 3D | FurniDraw',
    description: 'Automatic furniture technical drawings from your 3D design: room plan, wall elevations, a shop drawing per '
      + 'cabinet, door drilling sheets, cutting and hardware lists, as an A3 PDF.',
    eyebrow: 'AUTOMATIC FURNITURE DRAWINGS & SHOP DRAWINGS',
    heading: 'Furniture technical drawings.\nGenerated from your 3D design.',
    intro: 'Design wardrobes, storage furniture and kitchen cabinets in 3D, and FurniDraw draws the full set a workshop builds and '
      + 'fits from: plans, elevations, shop drawings and schedules, dimensioned in millimetres, as one A3 PDF.',
    shape: 'regular',
    rooms: ['bedroom', 'kitchen'],
    sections: [
      {
        title: 'Drawings made from the model, not drawn by hand.',
        body: 'Every sheet is worked out from the same 3D design you edit, so a change to a width, a shelf or a door is in the next set '
          + 'without redrawing. Pieces keep their marks (W1, K3…) from sheet to sheet, so the plan, the elevations and the lists '
          + 'agree with each other. Design in the [online wardrobe designer](/wardrobe-designer/) or the '
          + '[kitchen cabinet design software](/kitchen-cabinet-design-software/).',
      },
      {
        title: 'What the drawing set holds.',
        body: 'One set covers the job from the room down to the door drilling:',
        list: [
          'Room plan with every piece marked and dimensioned to the walls.',
          'An elevation of every room wall, and a front elevation of each freestanding piece.',
          'A shop drawing for each cabinet and wardrobe, to make it from.',
          'Door sheets: each kind of door with its hinge cups, handle holes, banded edges and grain.',
          'Kitchen details where they apply: ventilation, corners and appliances.',
          'Cutting list, hardware list, furniture schedule and material schedule.',
        ],
      },
      {
        title: 'Checked before the drawings are issued.',
        body: 'Before a set is issued for manufacture, FurniDraw checks the design: a critical finding (a door that cannot hang, a part '
          + 'the chosen method cannot build) stops the set until it is fixed, and review points such as door swing clearances are listed '
          + 'on their own sheet. Each set carries its revision, so the workshop knows which one it is building.',
      },
      {
        title: 'Free to design, one drawing set free.',
        body: 'Designing in 3D is free and needs no account. Your first drawing set is free; after that a set costs credits, and changes '
          + 'to the same design are free for 24 hours. See [pricing](/pricing/), and the '
          + '[cabinet cut list generator](/cabinet-cut-list-generator/) for the cutting list alone.',
      },
    ],
    faqs: [
      [
        'What units are the drawings in?',
        'Millimetres throughout, on A3 sheets, downloaded as one PDF.',
      ],
      [
        'Do the drawings include drilling?',
        'Door sheets dimension each door\'s hinge cups and handle holes. Carcass line-boring follows System 32 and is set out in Make; '
          + 'CNC programs and CAM files are not included.',
      ],
      [
        'Are cutting list sizes finished sizes?',
        'Yes. The cutting list gives finished sizes and marks the banded edges; deduct the edge banding before cutting if your saw needs it.',
      ],
      [
        'Can I draw a kitchen and a wardrobe in the same set?',
        'Yes. Everything in the room is drawn together: the plan and wall elevations show every piece, and each one gets its own shop drawing.',
      ],
    ],
  },
];
