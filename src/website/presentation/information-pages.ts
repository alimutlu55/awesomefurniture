import type { Guide } from './guides';
import { IMAGE_DAYS } from '../../pictures/application/projects/design-image';
import { creditPackList, creditUseLines } from './credit-prices';

/** The business that runs FurniDraw, named wherever the law asks who the seller and the data controller is. */
const OPERATOR = 'ALI MUTLU IT Consultancy (ul. Ogińskiego 11 lok. 9, 03-318 Warszawa, Poland; NIP 5214015390)';

/** Corporate, pricing, support and legal trust documentation. */
export const informationPages: readonly Guide[] = [
  {
    slug: 'about',
    label: 'About FurniDraw',
    title: 'About FurniDraw — 3D Furniture CAD & Engineering',
    description: 'About FurniDraw: browser 3D furniture design software '
      + 'bridging consumer room planners and precision woodworking CAD. Free to try.',
    eyebrow: 'ABOUT FURNIDRAW',
    heading: 'Furniture engineering,\nfrom room layout to workshop cut list.',
    intro: 'FurniDraw combines parametric room planning, fitted furniture design and '
      + 'workshop-ready documentation into one accessible browser workspace.',
    shape: 'regular',
    sections: [
      {
        title: 'Bridging consumer planners and workshop CAD.',
        body: 'FurniDraw is built to fill the gap '
          + 'between decorative room visualizers and complex desktop CAD tools like SketchUp or Fusion 360. '
          + 'While consumer visualizers only drag pre-made blocks and cannot engineer internal carcasses or hinges, '
          + 'FurniDraw generates real joinery, fitting clearances, and workshop cut lists directly in your web browser. '
          + 'Start planning in our [free online wardrobe designer](/wardrobe-designer/) or [kitchen cabinet design software](/kitchen-cabinet-design-software/).',
      },
      {
        title: 'Parametric accuracy to the millimetre.',
        body: 'Every wardrobe and cabinet is engineered with real millwork parameters: 18 mm board construction, '
          + '6 mm inset backs, 60–100 mm plinth offsets, scribing allowances for uneven walls, and '
          + 'concealed hinge calculations. Change an overall dimension or ceiling angle, and every shelf, '
          + 'partition, and cut list line updates instantly.',
      },
      {
        title: 'Drawings made to be checked and built in a workshop.',
        body: 'Hole positions follow common cabinetmaking practice (System 32 spacing and the 37 mm hinge line) '
          + 'rather than one hardware maker\'s template, so check them against the hardware you buy. Exported drawings '
          + 'give boring references for manual and line-boring setups; CNC toolpaths and G-code files are not included. '
          + 'As our [terms](/terms/) say, every dimension should be checked on site by the person who builds the piece.',
      },
      {
        title: 'Get in touch.',
        body: 'For technical questions, trade enquiries or feedback from your workshop, email support@furnidraw.com.',
      },
    ],
  },
  {
    slug: 'pricing',
    label: 'Pricing & credits',
    title: 'FurniDraw Pricing — Free 3D Design & Credit Packs',
    description: 'Start designing furniture in FurniDraw for free. Pay only when exporting '
      + 'drawings or AI renders. Transparent pay-as-you-go credit packs.',
    eyebrow: 'PRICING & CREDITS',
    heading: 'Start designing for free.\nPay only for exports and renders.',
    intro: 'Plan rooms and design custom furniture in your browser without entering payment details '
      + 'or creating an account. Purchase credits only when exporting drawings or AI renders.',
    shape: 'regular',
    sections: [
      {
        title: 'What is always 100% free.',
        body: 'You can design unlimited 2D room layouts, sloped ceiling configurations, fitted wardrobes, '
          + 'and kitchen cabinet runs completely free in your browser. All 3D modeling tools, real material '
          + 'swatches, automatic storage layout solvers, and local draft saving require no payment and no account. '
          + 'Explore our [wardrobe designer](/wardrobe-designer/) and [guides](/guides/) at zero cost.',
      },
      {
        title: 'Pay only when exporting drawings and renders.',
        body: 'Credits are only deducted when you generate high-resolution AI photorealistic room visualisations '
          + 'or export a technical drawing set (dimensioned plans, elevations, sections, cutting and hardware lists '
          + 'as an A3 PDF). Credits do not expire and carry over across projects.',
        list: creditUseLines(),
      },
      {
        title: 'Available credit packages.',
        body: 'Buy a pack inside the studio when you need one. Prices include VAT where it is charged: zloty in Poland, '
          + 'euro elsewhere in the EU and US dollars everywhere else.',
        list: creditPackList(),
      },
      {
        title: 'Secure payments.',
        body: 'Payments are processed by Stripe; FurniDraw never sees or stores your card number. An AI image is '
          + `charged when you order it. It is made even if you leave the page, and waits for you for ${IMAGE_DAYS} days. If it `
          + 'cannot be made, its credits go back to your balance.',
      },
    ],
  },
  {
    slug: 'contact',
    label: 'Contact FurniDraw',
    title: 'Contact FurniDraw — Engineering Support & Inquiries',
    description: 'Contact FurniDraw for customer support, trade partnerships, '
      + 'and woodworking inquiries. Response within 24 business hours.',
    eyebrow: 'CONTACT & SUPPORT',
    heading: 'We are here to help.\nGet in touch with our team.',
    intro: 'Have a question about designing a custom wardrobe, exporting technical drawings, '
      + 'or using FurniDraw for your carpentry business? Reach out to us.',
    shape: 'regular',
    sections: [
      {
        title: 'Who runs FurniDraw.',
        body: `${OPERATOR}.`,
      },
      {
        title: 'Customer support & technical assistance.',
        body: 'For questions regarding your designs, saved browser sessions, or drawing exports, '
          + 'email support@furnidraw.com. If reporting a design question, please include your '
          + 'browser version, room dimensions, and any spec JSON from the studio.',
      },
      {
        title: 'Joinery & trade partnerships.',
        body: 'Are you an independent cabinetmaker, joiner, or kitchen installer? Tell us what your workshop needs '
          + 'from customer drawing handoffs and cut lists: trade@furnidraw.com.',
      },
      {
        title: 'Response time & business hours.',
        body: 'Our engineering and support team reviews messages Monday through Friday between 08:00 '
          + 'and 18:00 CET. We aim to reply to all inquiries within 24 hours. For billing inquiries, '
          + 'please include your Stripe order reference.',
      },
    ],
  },
  {
    slug: 'privacy',
    label: 'Privacy policy',
    title: 'FurniDraw Privacy Policy — What We Keep and Why',
    description: 'FurniDraw privacy policy: who is responsible for your data, what is saved and where, '
      + 'who receives it, how long it is kept and your rights.',
    eyebrow: 'LEGAL & PRIVACY',
    heading: 'Your privacy.\nWhat we keep, and why.',
    intro: 'You can design without an account. Your designs are still saved to our cloud, under a guest identity, '
      + 'so that they are there when you come back. This page says what we keep, who receives it and what you can ask of us.',
    shape: 'regular',
    sections: [
      {
        title: 'Who is responsible.',
        body: `${OPERATOR} runs FurniDraw and is the controller of your personal data. `
          + 'For anything about your data, email privacy@furnidraw.com.',
      },
      {
        title: 'Designing without an account.',
        body: 'When you open the studio, we create a guest identity (a random ID, with no name or email) and keep its sign-in '
          + 'in your browser. Your designs are saved under it in our cloud database as you work, with a copy in your '
          + 'browser. We need this to provide the service you asked for. A design is private unless you share it: '
          + 'anyone who has its link can then open it.',
      },
      {
        title: 'Accounts and purchases.',
        body: 'If you create an account, we keep your email address, your designs, and your credit and purchase history. '
          + 'We need them to provide your account and what you buy. Purchase records are also kept for as long as tax and accounting law requires. '
          + 'Stripe takes the payment: we never see your card number, and we receive the payment result and the email you gave there.',
      },
      {
        title: 'AI images.',
        body: 'When you ask for an AI image, we send pictures of your design and a description of it to Google, whose Gemini '
          + 'model makes the image. We do not send your name or email. The image is made by AI and can differ from your design. '
          + `The image is kept on our server for ${IMAGE_DAYS} days, so that you can fetch it even if you left the page, and is then `
          + 'deleted. No other user can open it. The pictures of your design are deleted once the image is made.',
      },
      {
        title: 'Usage counts, without knowing who you are.',
        body: 'We count what is used in FurniDraw: for example how often the studio is opened or a design is shared, with the '
          + 'country, language, screen type and the site a visit came from. A count carries no visitor ID, account or '
          + 'design, so we cannot tell which counts are yours. We use them to improve '
          + 'FurniDraw, not for advertising, and delete them after 13 months. Counting is off if your browser sends Do Not Track '
          + 'or Global Privacy Control. We also count visits by AI assistants and crawlers.',
      },
      {
        title: 'Usage data, only if you accept.',
        body: 'The studio asks whether you accept cookies and similar technologies for usage data (we use browser storage). If you accept, we record the steps you take, such as drawing or opening Make: the '
          + 'steps of one visit share a random session ID, so we can see where people stop and what to improve. A new visit '
          + 'gets a new ID: it ends when you close the tab or after half an hour without use. We never add your name, account or '
          + 'designs to it, and it does not let us recognise you when you come back. If you reject or do not answer, no '
          + 'session ID is made. Your answer holds for six months. You can change it at any time under Usage data in the '
          + 'studio menu. Steps are deleted after 13 months.',
      },
      {
        title: 'What is kept in your browser.',
        body: 'We use browser storage, not advertising cookies: your sign-in, a copy of your designs, your language, units and '
          + 'display settings, when you last visited (for the welcome back card), your answer about usage data and, only if it '
          + 'is yes, the session ID of your visit.',
      },
      {
        title: 'Who receives data.',
        body: 'These companies process data for us: Supabase (accounts and database), Cloudflare (hosting, security, '
          + 'server logs and the AI images we keep for you), Stripe (payments) and Google (AI images, and sign-in where you choose it). Some of them may process data outside the European Economic '
          + 'Area. We do not sell your data.',
      },
      {
        title: 'How long we keep it.',
        body: 'Designs and account data are kept until you ask us to erase them. A design you delete leaves your library at '
          + 'once, but a copy stays in our database until you ask us to erase it. Guest designs are not erased automatically. '
          + `An AI image is deleted after ${IMAGE_DAYS} days.`,
      },
      {
        title: 'Your rights.',
        body: 'You can ask for a copy of your data, have it corrected or erased, and limit or object to its use. '
          + 'Email privacy@furnidraw.com. You can also complain to your data protection '
          + 'authority; in Poland this is the President of the Personal Data Protection Office (UODO).',
      },
    ],
  },
  {
    slug: 'terms',
    label: 'Terms of service',
    title: 'FurniDraw Terms of Service — Platform & Drawings',
    description: 'Terms of service: platform access, intellectual property '
      + 'ownership, credit usage, and workshop verification for cut lists.',
    eyebrow: 'LEGAL & TERMS',
    heading: 'Terms of service.\nClear terms for designing and building.',
    intro: 'Please review these terms governing the use of the FurniDraw 3D design studio, '
      + 'exported technical drawings, and credit system.',
    shape: 'regular',
    sections: [
      {
        title: 'Who you are dealing with.',
        body: `FurniDraw is run by ${OPERATOR}, which is also the seller of credits. `
          + 'Contact: support@furnidraw.com.',
      },
      {
        title: 'Platform access & acceptable use.',
        body: 'FurniDraw provides browser-based 3D design tools for personal and commercial cabinetry '
          + 'planning. You retain full intellectual property ownership of any furniture configurations, '
          + 'room layouts, and custom designs created within the platform.',
      },
      {
        title: 'Workshop verification & manufacturing disclaimer.',
        body: 'While FurniDraw utilizes millimetre-accurate parametric engineering, physical site conditions '
          + 'vary. All exported technical drawings, dimensions, fitting clearances, and cutting lists must '
          + 'be verified on-site by a qualified carpenter, joiner, or installer prior to cutting boards '
          + 'or commencing fabrication.',
      },
      {
        title: 'Credit purchases & digital downloads.',
        body: 'Credit packs provide access to computational features including AI photorealistic rendering '
          + 'and CAD technical drawing generation. Credits are non-transferable and non-expiring. An AI '
          + `image is charged when you order it and stays available to you for ${IMAGE_DAYS} days; if it cannot be made, its credits `
          + 'are returned. Downloaded drawings and cut lists are licensed for unlimited fabrication of the specified project.',
      },
      {
        title: 'Service modifications & warranty.',
        body: 'FurniDraw is provided on an "as is" and "as available" basis, as far as the law allows. If you are a consumer, '
          + 'nothing in these terms limits the rights the law gives you, including rights to withdraw from a purchase and '
          + 'rights when a digital service is faulty. We continuously update our geometry rules, material catalogs, and hardware standards. For legal notices or questions '
          + 'regarding these terms, contact legal@furnidraw.com.',
      },
    ],
  },
];
