import type { Guide } from './guide-types';

/** Concealed cabinet hinge types: overlays, opening angles, drilling and counts, as FurniDraw chooses them. */
export const hingeGuide: Guide = {
  slug: 'guides/cabinet-hinge-types-guide',
  published: '2026-11-04',
  updated: '2026-12-15',
  label: 'Concealed cabinet hinge types',
  title: 'Concealed Cabinet Hinge Types: 110°, 155°, 170° & Overlays',
  description: 'Types of concealed cabinet hinges explained: full overlay, half overlay and inset, 95°, 110°, 155° and 170° '
    + 'opening angles, zero protrusion, 35 mm cups and how many hinges a door needs.',
  eyebrow: 'CABINET HARDWARE & HINGE ENGINEERING',
  heading: 'Concealed cabinet hinge types.\nOverlays, angles & zero protrusion.',
  intro: 'A concealed (European, cup) hinge is chosen by three things: how the door sits on the carcass (its overlay), '
    + 'how far it has to open, and what stands behind it. This guide covers each choice and the hinge it leads to.',
  shape: 'regular',
  sections: [
    {
      title: 'Overlay types: full overlay, half overlay and inset.',
      body: 'Full overlay hinges mount the door completely over the cabinet carcass edge (typically leaving a 1–2 mm reveal). '
        + 'Half overlay hinges allow two adjacent doors to share a single central 18 mm partition. Inset hinges position '
        + 'the door flush inside the cabinet face frame, requiring precise 2–3 mm perimeter reveal gaps. The three are the same '
        + 'hinge body with a different arm crank, so pick the overlay first and the hinge maker\'s matching arm second.',
    },
    {
      title: 'Opening angles: 95°, 110°, 155° and 170° concealed hinges.',
      body: 'The opening angle decides how far the door swings and where it ends up. A standard 110° concealed hinge is the '
        + 'everyday choice, but an open door on a 110° hinge still stands partly in front of the opening. Wider hinges fold '
        + 'the door further back, and a few special hinges trade angle for another job:',
      list: [
        '110° standard hinge: shelves, hanging rails and most kitchen base and wall units.',
        '155° zero-protrusion hinge: bays with internal drawers, pull-outs or baskets, so the door clears the opening and the drawer fronts pass it.',
        '155° and 170° wide-angle hinges: doors beside another cabinet, where the door folds back out of the way of the one next to it.',
        '95° thick-door hinge: heavy or thick fronts that a standard arm cannot carry.',
        '95° glass or mirror hinge: a clamp that holds a glass door without a drilled cup.',
        '95° blind-corner hinge: the door beside a blind corner cabinet, where a corner post takes the place of a side.',
      ],
    },
    {
      title: 'Which hinge goes where: how FurniDraw chooses.',
      body: 'In the [online wardrobe designer](/wardrobe-designer/) and the [kitchen cabinet design software](/kitchen-cabinet-design-software/) '
        + 'every door is given its hinge from the same rules, in order: blind corner, glass or mirror, zero protrusion over a pull-out, '
        + 'wide angle beside another cabinet, thick door, otherwise standard. A door beside a wall keeps its hinge and gets a 90° opening '
        + 'stop, so its handle stays off the wall. You can still choose another hinge for a door, and '
        + 'the doors open in 3D along their real paths, so you see whether an inner drawer clears them.',
    },
    {
      title: 'Hinge drilling: 35 mm cup and the 37 mm line.',
      body: 'Concealed hinges require a standard 35 mm diameter cup hole drilled 11.5–12.5 mm deep into the rear of the door leaf. '
        + 'The edge distance is typically 3–5 mm from the door edge. Mounting plates fasten to the carcass '
        + 'at the standard 37 mm setback line using System 32 hole spacing. FurniDraw\'s drawings give each kind of door its own '
        + 'sheet with the cup and handle holes dimensioned.',
    },
    {
      title: 'How many hinges a door needs.',
      body: 'Common practice counts hinges by door height: two up to 900 mm, three up to 1600 mm, four up to 2000 mm and five above. '
        + 'Hinges sit about 100 mm from each end and evenly between. A heavy door (thick MDF, a mirror on its carrier) takes more, '
        + 'as many as its weight needs at the hinge\'s rated load; FurniDraw adds them and lists them in the hardware list.',
    },
  ],
  faqs: [
    [
      'What are the main types of concealed cabinet hinges?',
      'By overlay: full overlay, half overlay and inset. By opening angle: 95°, 110°, 155° and 170°. And by job: zero protrusion '
        + 'for doors in front of drawers, thick-door, glass and blind-corner hinges.',
    ],
    [
      'What is a zero-protrusion hinge?',
      'A wide-angle hinge (usually 155°) that swings the door fully clear of the cabinet opening, so internal drawers and pull-outs '
        + 'can slide out past the open door.',
    ],
    [
      'Is a 110 degree concealed hinge enough?',
      'For shelves and hanging space, yes, and beside a wall too, with a 90° opening stop and a narrow filler that gives the handle '
        + 'room. For a door with internal drawers behind it choose a 155° zero-protrusion hinge instead.',
    ],
    [
      'What size hole does a concealed hinge need?',
      'A 35 mm cup hole, about 12 mm deep, 3–5 mm in from the door edge. The mounting plate fixes to the cabinet side on the 37 mm line.',
    ],
  ],
};

/** Closet vs wardrobe: the difference, the space each takes, and how to plan either. */
export const closetGuide: Guide = {
  slug: 'guides/closet-vs-wardrobe',
  published: '2026-11-04',
  updated: '2026-12-15',
  label: 'Closet vs. wardrobe: the difference',
  title: 'Closet vs Wardrobe: Key Differences & Space Guide | FurniDraw',
  description: 'Closet vs wardrobe explained: a closet is built into the room, a wardrobe is furniture. Compare space, '
    + 'depth, doors and how to plan either in 3D for free.',
  eyebrow: 'STORAGE PLANNING & TERMINOLOGY GUIDE',
  heading: 'Closet or wardrobe?\nThe difference, and how to plan each.',
  intro: 'A closet is part of the room: a recess or a small room behind a door, fitted with rails and shelves. A wardrobe is '
    + 'a piece of furniture with its own sides, top and back, standing free or fitted wall to wall. Both are planned the same way: '
    + 'from the space and what you store.',
  shape: 'regular',
  rooms: ['dressing', 'bedroom'],
  sections: [
    {
      title: 'The difference between a closet and a wardrobe.',
      body: 'The words follow the building more than the furniture. In North America most bedrooms are built with a closet: a '
        + 'framed recess (a reach-in closet) or a small room (a walk-in closet). In Britain, Europe and much of the world rooms '
        + 'are built without one, so storage is a wardrobe: freestanding, or a fitted wardrobe built into an alcove or across a wall.',
      list: [
        'Closet: built into the walls of the house; the room\'s walls are its sides and back.',
        'Wardrobe: a cabinet with its own sides, top, base and back; it can be moved, or fitted and scribed to the walls.',
        'Fitted wardrobe: a wardrobe made to fill a space floor to ceiling, the closest thing to a closet in a room without one.',
        'Walk-in closet or dressing room: a whole room fitted with storage, see the [walk-in closet planner](/walk-in-closet-planner/).',
      ],
    },
    {
      title: 'Which takes less space, a closet or a wardrobe?',
      body: 'A closet uses the wall itself, so it gives the most inside for the floor it takes. A wardrobe adds its own boards: two '
        + '18 mm sides, a back and often a plinth, so plan about 4–5 cm more width and 2 cm more depth for the same inside. Either way, '
        + 'hanging needs about 60 cm of depth from the back to the doors; see [standard wardrobe dimensions](/guides/standard-wardrobe-dimensions/).',
    },
    {
      title: 'Describe the space before choosing a layout.',
      body: 'Terminology varies: British English refers to "fitted wardrobes" and "alcove cupboards", '
        + 'while North American terminology uses "reach-in closets" and "walk-in closets". '
        + 'Describe your actual physical space to your maker: alcove recess, wall-to-wall run, or dedicated room. '
        + 'Our guide on [how to measure for a fitted wardrobe](/guides/measure-for-a-fitted-wardrobe/) lists what to measure.',
    },
    {
      title: 'Build an inventory of your clothing.',
      body: 'Separate short hanging items from long coats, folded clothes, and shoes. Account for everyday items '
        + 'versus seasonal luggage. In our [free online wardrobe designer](/wardrobe-designer/), enter your exact counts into '
        + 'the automatic storage layout tool to receive an instant parametric proposal tailored to your storage volume.',
      list: [
        'Group shirts, jackets, and blouses separately from long overcoats and dresses.',
        'Designate accessible drawer storage for undergarments and accessories.',
        'Reserve top high-level shelves for seasonal bedding, duvets, and luggage.',
      ],
    },
    {
      title: 'Compare interiors and door access in 3D.',
      body: 'Test hanging rails, shelves, and drawers in the 3D studio. Open hinged doors to see how they swing beside a bed, '
        + 'test whether drawers behind them clear the open doors, or try our '
        + '[sliding door wardrobe designer](/sliding-door-wardrobe-designer/) when walkway clearance is tight.',
    },
    {
      title: 'Prepare workshop documentation for your maker.',
      body: 'Generate dimensioned elevations, cutting lists, and hardware schedules. Share the plans with your joiner '
        + 'to confirm site fitting tolerances, materials, and edge banding before fabrication starts. '
        + 'Our transparent [pricing](/pricing/) allows free 3D design and credits only when exporting.',
    },
  ],
  faqs: [
    [
      'What is the difference between a closet and a wardrobe?',
      'A closet is built into the house, its walls are the room\'s walls. A wardrobe is furniture with its own sides, top and back, '
        + 'standing free or fitted into a space.',
    ],
    [
      'Is a fitted wardrobe the same as a closet?',
      'Close: a fitted wardrobe fills a space floor to ceiling and wall to wall like a closet does, but it is built as cabinets '
        + 'with their own boards, so it can be made in a workshop and installed in any room.',
    ],
    [
      'Why do British people say wardrobe and Americans say closet?',
      'Because of how houses are built: North American bedrooms usually come with a built-in closet, while British and European '
        + 'rooms usually do not, so their storage is a piece of furniture.',
    ],
    [
      'How deep should a closet or wardrobe be?',
      'About 60 cm for clothes on hangers, measured inside from the back to the doors; 35–45 cm is enough for shelves and folded clothes only.',
    ],
  ],
};
