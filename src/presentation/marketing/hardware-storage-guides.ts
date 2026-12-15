import type { Guide } from './guide-types';

/** Concealed cabinet hinge types: overlays, opening angles, drilling and counts, as FurniDraw chooses them. */
export const hingeGuide: Guide = {
  slug: 'guides/cabinet-hinge-types-guide',
  published: '2026-11-04',
  updated: '2026-11-05',
  label: 'Concealed cabinet hinges guide',
  title: 'Concealed Cabinet Hinges: 110° vs 155° Zero Protrusion',
  description: 'Guide to concealed cabinet hinges: full overlay, '
    + 'half overlay, inset, and 155° zero-protrusion hinges required for internal drawers.',
  eyebrow: 'CABINET HARDWARE & HINGE ENGINEERING',
  heading: 'Concealed cabinet hinges guide.\n110° vs 155° zero-protrusion & inset.',
  intro: 'Understand European concealed cup hinges for custom cabinetry. '
    + 'Compare overlay types, opening angles, and zero-protrusion hinges for pull-out drawers.',
  shape: 'regular',
  sections: [
    {
      title: 'Overlay configurations: full overlay, half overlay and inset.',
      body: 'Full overlay hinges mount the door completely over the cabinet carcass edge (typically leaving a 1–2 mm reveal). '
        + 'Half overlay hinges allow two adjacent doors to share a single central 18 mm partition. Inset hinges position '
        + 'the door flush inside the cabinet face frame, requiring precise 2–3 mm perimeter reveal gaps.',
    },
    {
      title: 'Opening angles: 110° standard vs 155° zero-protrusion.',
      body: 'Standard 110° hinges swing the door open wide enough for everyday access, but the door leaf still protrudes '
        + 'into the bay opening by 25–35 mm. If the cabinet contains internal pull-out drawers or wire baskets, the drawer fronts '
        + 'will crash into the open door. A 155° zero-protrusion hinge swings the door completely clear of the carcass edge. '
        + 'Our [online wardrobe designer](/wardrobe-designer/) and [kitchen cabinet design software](/kitchen-cabinet-design-software/) '
        + 'enforce these clearances automatically.',
      list: [
        '110° Standard hinges: suitable for standard shelves and hanging rail sections.',
        '155° Zero-protrusion hinges: mandatory for bays with internal pull-out drawers or trays.',
        '170° Wide-angle hinges: ideal for corner units and deep accessibility.',
        'Blind corner hinges: designed for 90-degree corner cabinet intersections.',
      ],
    },
    {
      title: 'Hinge drilling patterns: 35 mm cup & System 32 spacing.',
      body: 'Concealed hinges require a standard 35 mm diameter cup hole drilled 11.5–12.5 mm deep into the rear of the door leaf. '
        + 'The edge distance is typically 3–5 mm from the door edge. Mounting plates fasten to the carcass '
        + 'at the standard 37 mm setback line using System 32 hole spacing.',
    },
    {
      title: 'Hinge quantity per door height and weight.',
      body: 'For doors under 100 cm height (under 5 kg), 2 hinges are sufficient. Doors between 100–160 cm require 3 hinges. '
        + 'Tall wardrobe doors between 160–210 cm require 4 hinges, and doors from 210–250 cm require 5 hinges to prevent warping.',
    },
  ],
};

/** Closet vs wardrobe: the difference, the space each takes, and how to plan either. */
export const closetGuide: Guide = {
  slug: 'guides/closet-vs-wardrobe',
  published: '2026-11-04',
  updated: '2026-11-05',
  label: 'Closet vs. wardrobe: planning your storage',
  title: 'Closet vs Wardrobe Planning: Custom Built-In Storage Guide',
  description: 'Compare closet and wardrobe layouts, measure space, and '
    + 'plan hanging rails, shelves, and drawers around what you store.',
  eyebrow: 'STORAGE PLANNING & TERMINOLOGY GUIDE',
  heading: 'Closet or wardrobe?\nPlan around what you store.',
  intro: 'Whether you call it a closet or a wardrobe, start with your available space and '
    + 'garment collection. Key decisions are dimensions, accessibility, and interior zoning.',
  shape: 'regular',
  sections: [
    {
      title: 'Describe the space before choosing a layout.',
      body: 'Terminology varies: British English refers to "fitted wardrobes" and "alcove cupboards", '
        + 'while North American terminology uses "reach-in closets" and "walk-in closets". '
        + 'Describe your actual physical space to your maker: alcove recess, wall-to-wall run, or dedicated room.',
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
      body: 'Test hanging rails, shelves, and drawers in the 3D studio. Inspect door swing arcs beside bedroom beds '
        + 'and ensure drawers pull out smoothly without obstructing doors or walkways.',
    },
    {
      title: 'Prepare workshop documentation for your maker.',
      body: 'Generate dimensioned elevations, cutting lists, and hardware schedules. Share the plans with your joiner '
        + 'to confirm site fitting tolerances, materials, and edge banding before fabrication starts. '
        + 'Our transparent [pricing](/pricing/) allows free 3D design and credits only when exporting.',
    },
  ],
};
