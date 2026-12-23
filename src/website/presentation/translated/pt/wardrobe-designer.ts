import type { Guide } from '../../guide-types';

/** Brazilian Portuguese version of the English 'wardrobe-designer' page (online fitted wardrobe planner). */
export const page: Guide = {
  slug: 'pt/projetar-guarda-roupa-online',
  lang: 'pt',
  translationOf: 'wardrobe-designer',
  label: 'Projetar guarda-roupa online',
  title: 'Projetar Guarda-Roupa Planejado Online Grátis | FurniDraw',
  description: 'Projete seu guarda-roupa planejado online, grátis para começar. '
    + 'Planeje em 3D na medida do quarto e gere desenhos cotados e lista de corte para o marceneiro.',
  eyebrow: 'PROJETO DE GUARDA-ROUPA PLANEJADO E EMBUTIDO',
  heading: 'Projete seu guarda-roupa online.\nPlanejador 3D de guarda-roupa grátis.',
  intro: 'Informe as medidas do quarto e o que você precisa guardar. '
    + 'O FurniDraw sugere cabideiros, gavetas e prateleiras que você reorganiza em 3D.',
  shape: 'regular',
  sections: [
    {
      title: 'Como projetar seu guarda-roupa online.',
      body: 'Você não precisa saber CAD nem baixar nada. Comece pelo espaço, com o nosso '
        + '[guia de como medir para um guarda-roupa embutido (em inglês)](/guides/measure-for-a-fitted-wardrobe/), '
        + 'e depois molde o guarda-roupa em volta dele.',
      list: [
        'Informe a largura, a altura e a profundidade do espaço.',
        'Conte suas roupas e deixe o Auto design (a distribuição automática) propor um layout, '
          + 'ou adicione cabideiros, prateleiras e gavetas você mesmo.',
        'Escolha o estilo das portas, o acabamento e os puxadores, e confira o resultado em 3D.',
        'Exporte desenhos cotados e a lista de corte para o seu marceneiro.',
      ],
    },
    {
      title: 'Um planejador de guarda-roupa feito na medida exata do seu quarto.',
      body: 'Com o FurniDraw você projeta guarda-roupas embutidos de parede a parede e do piso ao teto, '
        + 'que se adaptam às medidas exatas do seu quarto. Diferente dos planejadores de ambientes genéricos, '
        + 'que posicionam blocos prontos e rígidos, nosso motor monta uma marcenaria paramétrica com chapas de 18 mm '
        + 'na caixaria, fundo de 6 mm encaixado e rodapé personalizável. Consulte nossas '
        + '[medidas padrão de guarda-roupa (em inglês)](/guides/standard-wardrobe-dimensions/) '
        + 'para profundidades, alturas de cabideiro e espaçamento entre prateleiras.',
    },
    {
      title: 'Projete um guarda-roupa embutido a partir do que você realmente tem.',
      body: 'Diga ao planejador o que você precisa guardar: conte camisas, jaquetas, casacos longos, malhas dobradas '
        + 'e pares de sapatos. O algoritmo de distribuição automática do FurniDraw propõe uma configuração interna otimizada, '
        + 'com alturas de cabideiro adequadas (1050 mm para roupas curtas, 1600 mm para casacos longos).',
      list: [
        'Divisão automática dos vãos conforme o inventário de roupas e o alcance de quem usa.',
        'Zonas verticais dedicadas a camisas, vestidos, malhas dobradas e sapatos.',
        'Portas e gavetas abrem em 3D pelo seu percurso real, assim você vê se uma gaveta interna passa pelas portas.',
      ],
    },
    {
      title: 'Planejado ou embutido: projete para o espaço que você tem.',
      body: '“Planejado” e “embutido” costumam descrever a mesma coisa: um guarda-roupa feito para preencher o espaço '
        + 'entre as paredes, o piso e o teto, em vez de ficar na frente deles. Ambientes difíceis têm seus próprios pontos de partida: '
        + 'o [projeto de guarda-roupa em nicho (em inglês)](/alcove-wardrobe-designer/), '
        + 'o [projeto de guarda-roupa sob teto inclinado (em inglês)](/sloped-ceiling-wardrobe-designer/) '
        + 'e o [projeto de armário embaixo da escada](/pt/armario-embaixo-da-escada/). '
        + 'Para um closet inteiro, use o [planejador de closet (em inglês)](/walk-in-closet-planner/).',
    },
    {
      title: 'Estilos de porta, acabamentos da caixaria e folgas das ferragens.',
      body: 'Explore frentes Slab (lisas), Shaker, Profiled (perfiladas) e Rail, com padrões amadeirados realistas e laminados foscos. '
        + 'O programa aplica as regras de folga das ferragens: dobradiças padrão de 110° nos vãos comuns e '
        + '[dobradiças de 155° de projeção zero (em inglês)](/guides/cabinet-hinge-types-guide/) onde gavetas internas '
        + 'precisam de passagem livre para deslizar com as portas abertas.',
    },
    {
      title: 'Do programa de projeto de guarda-roupa aos desenhos que o marceneiro constrói.',
      body: 'Exporte desenhos técnicos completos, prontos para CAD, com elevações frontais, cortes, '
        + 'a relação de corte das chapas e a lista de ferragens. Entregue esse conjunto de documentos direto ao seu '
        + 'marceneiro. Projete 100% grátis no navegador; nossos [preços (em inglês)](/pricing/) transparentes '
        + 'valem só para exportar desenhos ou imagens com IA.',
    },
    {
      title: 'Exemplo prático: um guarda-roupa embutido de 2,4 m planejado a partir das roupas.',
      body: 'Demos ao Auto design um espaço de 240 cm de largura, 240 cm de altura e 60 cm de profundidade, e uma contagem típica: '
        + '24 camisas e jaquetas, 6 casacos longos e vestidos, 12 calças, 30 peças dobradas, 8 pares de sapatos e 30 itens pequenos. '
        + 'A melhor proposta tem quatro vãos, com uma faixa de prateleiras no alto para as coisas de outras estações. '
        + 'O exemplo mostrado acima comporta a lista inteira.',
      list: [
        'Vão 1 (51 cm): cabideiro de altura total para casacos e vestidos.',
        'Vão 2 (60 cm): duas gavetas, com cabideiro de camisas em cima.',
        'Vão 3 (60 cm): duas gavetas, uma gaveta para itens pequenos e cinco prateleiras de sapatos.',
        'Vão 4 (60 cm): uma gaveta e duas prateleiras, com cabideiro de camisas em cima.',
      ],
    },
  ],
  faqs: [
    [
      'Posso projetar meu próprio guarda-roupa online de graça?',
      'Sim. Você pode planejar ambientes, configurar guarda-roupas sob medida, ajustar os acessórios internos e salvar rascunhos '
        + 'no navegador, totalmente grátis, sem informar dados de pagamento nem criar conta.',
    ],
    [
      'Quais estilos de porta e tipos de dobradiça estão disponíveis?',
      'O estúdio inclui portas Slab, Shaker, Profiled e Rail, além de dobradiças padrão de 110°, dobradiças de abertura ampla de 155° '
        + 'com projeção zero para gavetas internas, dobradiças de 170° e configurações de porta embutida (inset).',
    ],
    [
      'Um marceneiro local consegue fabricar a partir desses desenhos?',
      'Sim. A documentação exportada traz elevações cotadas, cortes do móvel, lista de ferragens e lista de corte das peças '
        + 'com medidas finais, formatadas especialmente para marceneiros profissionais.',
    ],
    [
      'Como o FurniDraw lida com paredes e tetos fora de esquadro?',
      'Você pode configurar réguas de ajuste no perímetro (normalmente de 30–50 mm de largura) nas laterais esquerda e direita e no topo. '
        + 'O marceneiro corta essas réguas na obra para acompanhar as irregularidades da parede e os rodapés.',
    ],
    [
      'Preciso baixar ou instalar algum programa?',
      'Não. O FurniDraw funciona inteiramente no navegador, em desktop, notebook, tablet ou celular com suporte a WebGL.',
    ],
  ],
};
