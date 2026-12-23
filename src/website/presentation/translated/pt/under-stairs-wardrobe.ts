import type { Guide } from '../../guide-types';

/** Brazilian Portuguese version of the English 'under-stairs-wardrobe' page (under stairs wardrobe planner). */
export const page: Guide = {
  slug: 'pt/armario-embaixo-da-escada',
  lang: 'pt',
  translationOf: 'under-stairs-wardrobe',
  label: 'Armário embaixo da escada',
  title: 'Armário Embaixo da Escada: Projeto 3D Grátis | FurniDraw',
  description: 'Projete um armário embaixo da escada em 3D, grátis para começar. '
    + 'Encaixe casacos, sapatos e gavetas sob a inclinação e gere desenhos cotados e lista de corte.',
  eyebrow: 'PLANEJADOR DE ARMÁRIO EMBAIXO DA ESCADA',
  heading: 'Armário embaixo da escada.\nProjete no formato da escada em 3D.',
  intro: 'Transforme o espaço difícil embaixo da escada em um guarda-roupa. '
    + 'Defina a inclinação, planeje vãos para casacos, sapatos e gavetas e receba desenhos feitos para esse formato exato.',
  shape: 'under-stairs',
  sections: [
    {
      title: 'Projete um guarda-roupa embaixo da escada que acompanha a inclinação real.',
      body: 'O espaço triangular sob uma escada é valioso, mas difícil de mobiliar. '
        + 'Comece pelo formato Sob a escada no FurniDraw e ajuste o contorno à sua escada, inclusive um patamar nivelado na ponta mais alta. '
        + 'Combine com nosso [projeto de guarda-roupa sob teto inclinado (em inglês)](/sloped-ceiling-wardrobe-designer/) '
        + 'para sótãos e beirais do telhado.',
    },
    {
      title: 'Ideias de armário embaixo da escada para cada altura.',
      body: 'Cada trecho da inclinação serve para um tipo de armazenamento, então planeje por altura. O Auto design segue esse padrão. '
        + 'Ele preenche cada vão até o ponto mais baixo da inclinação acima dele, então a cunha acima desse ponto fica vazia nas propostas.',
      list: [
        'Ponta baixa: prateleiras de sapatos, que pedem pouca altura.',
        'Meio: camisas e jaquetas em cabideiro curto, ou gavetas.',
        'Ponta alta: casacos e vestidos longos em cabideiro de altura total, com espaço em cima para as coisas de outras estações.',
      ],
    },
    {
      title: 'Exemplo prático: um guarda-roupa de 2 m embaixo da escada.',
      body: 'Demos ao Auto design um espaço de 200 cm de largura e 60 cm de profundidade, subindo de 69 cm na ponta baixa até 230 cm '
        + 'e depois nivelado, com 8 camisas e jaquetas, 6 casacos longos, 10 peças dobradas e 10 pares de sapatos. A melhor proposta '
        + 'comporta todas as peças dobradas, cerca de 86% das roupas longas, 75% dos sapatos e 70% das camisas e jaquetas. '
        + 'Embaixo de uma escada cabe menos do que em um guarda-roupa reto, então conte o que você tem antes de decidir.',
      list: [
        'Vão 1 (41 cm), o mais baixo: três prateleiras de sapatos.',
        'Vão 2 (50 cm): cabideiro curto.',
        'Vão 3 (50 cm): duas gavetas e seis prateleiras de sapatos.',
        'Vão 4 (50 cm), o mais alto: cabideiro de altura total com espaço para prateleira em cima.',
      ],
    },
    {
      title: 'Gere desenhos de fabricação cotados para tetos inclinados.',
      body: 'Armários embaixo da escada exigem cortes em ângulo precisos e portas com geometria fora do padrão. O FurniDraw gera '
        + 'elevações frontais cotadas com os ângulos de inclinação, as alturas de corte nos montantes esquerdo e direito e os níveis '
        + 'das prateleiras internas. Entregue esses desenhos ao seu marceneiro para que cada painel fique bem faceado.',
    },
    {
      title: 'Ajuste ao ângulo da escada e aos obstáculos sob os degraus.',
      body: 'A parte de baixo da escada costuma ter longarinas salientes, cantoneiras de gesso e fiação elétrica. '
        + 'Nas paredes laterais, o planejador inclui réguas de ajuste mais largas que o vão, para o montador cortar na obra. '
        + 'O topo do armário acompanha a inclinação sem régua, então meça a escada em vários pontos.',
    },
  ],
  faqs: [
    [
      'Como medir o ângulo da escada para um armário embaixo dela?',
      'Meça a largura no piso, a altura máxima na ponta mais alta e a altura em vários pontos ao longo da inclinação. '
        + 'Informe essas medidas no FurniDraw para definir a inclinação exata.',
    ],
    [
      'Posso combinar gavetas com cabideiros embaixo da escada?',
      'Sim. Você pode configurar os vãos altos com cabideiros e os mais baixos com gavetas ou prateleiras de sapatos.',
    ],
    [
      'Posso fazer eu mesmo um armário embaixo da escada?',
      'Se você tem prática em cortar painéis em ângulo, sim. Os desenhos dão a altura de cada lado de cada porta e painel inclinado, '
        + 'e a lista de corte dá as medidas finais. Peça a um marceneiro para conferir as medidas no local antes de cortar.',
    ],
    [
      'O FurniDraw calcula painéis inclinados e portas em ângulo?',
      'Sim. O motor calcula os painéis superiores inclinados e as frentes em ângulo, com a posição das dobradiças '
        + 'e os ângulos das bordas correspondentes.',
    ],
    [
      'Que folga devo deixar para escadas irregulares?',
      'Deixe uma régua de ajuste de 30–50 mm em cada parede lateral, cortada na obra conforme o reboco. Na inclinação não há régua: '
        + 'meça a altura em vários pontos, projete pela mais baixa e pergunte ao marceneiro quanta folga deixar ali.',
    ],
  ],
};
