import type { Guide } from '../../guide-types';

/** Brazilian Portuguese version of the English 'kitchen-cabinet-design-software' page (modular kitchen cabinet planner). */
export const page: Guide = {
  slug: 'pt/projetar-cozinha-planejada',
  lang: 'pt',
  translationOf: 'kitchen-cabinet-design-software',
  label: 'Programa para projetar cozinha planejada',
  title: 'Projetar Cozinha Planejada: Programa 3D Grátis | FurniDraw',
  description: 'Programa para projetar cozinha planejada em 3D no navegador: monte armários modulares inferiores, aéreos e torres '
    + 'com bancada, rodapé e lista de corte.',
  eyebrow: 'PROJETO DE COZINHA MODULAR E CAD 3D',
  heading: 'Programa para projetar cozinha planejada.\nArmários inferiores, aéreos e torres em 3D.',
  intro: 'Projete armários de cozinha modulares, inferiores, aéreos e torres, direto no navegador. '
    + 'Desenhe bancadas e rodapés contínuos, confira os vãos dos eletrodomésticos e exporte desenhos prontos para a oficina.',
  shape: 'regular',
  sections: [
    {
      title: 'Planejador de cozinha em 2D e 3D.',
      body: 'Comece desenhando o contorno da cozinha, posicionando portas e janelas e marcando os pontos hidráulicos e elétricos. '
        + 'Use nosso [planejador de ambientes 2D/3D grátis (em inglês)](/2d-3d-room-planner/) para manter a planta e a vista 3D '
        + 'sincronizadas e conferir as áreas de circulação e o acesso aos eletrodomésticos.',
    },
    {
      title: 'Configure armários modulares inferiores, aéreos e torres.',
      body: 'Monte as linhas da cozinha com caixarias modulares padrão: armários inferiores de 600 mm, 800 mm e 1000 mm; '
        + 'torres despenseiro e torres para eletrodomésticos; e armários aéreos de 720 mm ou 900 mm. As caixarias compartilham '
        + 'bancada contínua e rodapé recuado. Leia nosso [guia de planejamento do layout da cozinha (em inglês)](/guides/kitchen-layout-planning/) '
        + 'para acertar a ergonomia.',
      list: [
        'Armários inferiores modulares com gavetas, prateleiras e organizadores deslizantes ajustáveis.',
        'Torres despenseiro com armazenamento deslizante e torres para geladeira e forno.',
        'Bancada contínua e rodapé recuado ao longo da linha, com alturas de nivelamento precisas.',
      ],
    },
    {
      title: 'Frentes, sistemas de gavetas e folgas das ferragens.',
      body: 'Escolha entre portas lisas modernas ou o perfil clássico Shaker. Configure gavetas em corrediças de montagem inferior '
        + 'e dobradiças de caneco ocultas (padrão europeu). O FurniDraw calcula a folga de abertura das portas e o curso das gavetas '
        + 'para evitar choques com paredes vizinhas, puxadores ou eletrodomésticos.',
    },
    {
      title: 'Exporte desenhos cotados dos armários e lista de corte para a oficina.',
      body: 'Gere elevações completas da cozinha, plantas de instalação vistas de cima e listas de peças com as medidas finais '
        + 'das chapas da caixaria, das prateleiras e das portas. Projete grátis no navegador; consulte nossos '
        + '[preços (em inglês)](/pricing/) para os créditos de exportação quando for entregar o projeto ao marceneiro '
        + 'ou ao montador da cozinha.',
    },
  ],
  faqs: [
    [
      'Posso planejar as linhas de armários da cozinha em 2D e em 3D?',
      'Sim. Você alterna entre uma planta 2D precisa, para conferir as medidas, e um modelo 3D interativo, '
        + 'para ver acabamentos, a abertura das portas e as proporções gerais do ambiente.',
    ],
    [
      'Como funcionam a bancada e o rodapé em vários módulos?',
      'Armários inferiores lado a lado compartilham automaticamente uma bancada contínua e uma linha de rodapé sem interrupção, '
        + 'que se atualizam sozinhas sempre que você adiciona, remove ou redimensiona um armário da linha.',
    ],
    [
      'A lista de corte e as medidas das chapas estão incluídas para os armários de cozinha?',
      'Sim. A documentação para a oficina traz uma lista de corte completa com as medidas finais de cada lateral, base, '
        + 'travessa superior, prateleira e frente de cada caixaria.',
    ],
    [
      'Posso personalizar a profundidade e a largura dos armários?',
      'Sim. Você ajusta a largura, a profundidade e a altura dos armários de forma paramétrica, para nichos sob medida, '
        + 'linhas estreitas ou eletrodomésticos fora do padrão.',
    ],
    [
      'O programa verifica as folgas dos armários de canto?',
      'Sim. O FurniDraw aplica regras de recuo no canto para que gavetas inferiores e portas de abrir passem livres dos puxadores vizinhos.',
    ],
    [
      'Os planos de furação para máquinas CNC estão incluídos?',
      'Os desenhos exportados trazem as referências de furação padrão do Sistema 32 e o recuo de 37 mm para as furadeiras múltiplas '
        + 'da oficina. Código G bruto e arquivos de CAM para as máquinas não estão incluídos.',
    ],
  ],
};
