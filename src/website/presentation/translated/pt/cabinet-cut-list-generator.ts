import type { Guide } from '../../guide-types';

/** Brazilian Portuguese version of the English 'cabinet-cut-list-generator' page (cabinet cut list generator). */
export const page: Guide = {
  slug: 'pt/plano-de-corte-moveis',
  lang: 'pt',
  translationOf: 'cabinet-cut-list-generator',
  label: 'Plano de corte de móveis',
  title: 'Plano de Corte de Móveis: Lista de Peças em 3D | FurniDraw',
  description: 'Gere o plano de corte dos seus armários a partir do projeto 3D: '
    + 'lista de peças precisa, com medidas finais, espessuras das chapas e contagem de ferragens.',
  eyebrow: 'PLANO DE CORTE E LISTA DE PEÇAS PARA A OFICINA',
  heading: 'Plano de corte de móveis.\nLista de peças em 3D para a oficina.',
  intro: 'Transforme projetos de armários em 3D em listas de corte precisas para a oficina. '
    + 'Gere as medidas peça por peça, as espessuras das chapas, o sentido do veio e a contagem de ferragens em um clique.',
  shape: 'regular',
  sections: [
    {
      title: 'Converta projetos 3D de armários em listas de corte precisas.',
      body: 'Calcular a lista de corte à mão está sujeito a erros de conta, que geram chapas desperdiçadas e retrabalho caro. '
        + 'O gerador de lista de corte do FurniDraw tira as medidas das peças automaticamente do seu modelo paramétrico 3D. '
        + 'Veja nosso guia de [como ler uma lista de corte de armários (em inglês)](/guides/read-a-cabinet-cutting-list/) '
        + 'para as margens de usinagem.',
    },
    {
      title: 'Controle laterais da caixaria, prateleiras, divisórias, frentes e fundos.',
      body: 'A lista de peças gerada organiza os componentes por função na montagem e por espessura do material. '
        + 'Diferencie as chapas de 18 mm da caixaria (MDF, MDP melamínico ou compensado) dos fundos de 6 mm e dos tampos da bancada. '
        + 'Quantidades, comprimentos finais e larguras finais aparecem com clareza, para agilizar a oficina.',
      list: [
        'Relação de peças organizada por material e espessura da chapa.',
        'Identificação de cada peça ligada diretamente às elevações 2D e às vistas 3D.',
        'Medidas finais exatas, prontas para o corte na seccionadora ou para otimização em CNC.',
      ],
    },
    {
      title: 'Marcação das bordas, sentido do veio e espessura das chapas.',
      body: 'Nossa documentação detalha as medidas finais das peças, com uma coluna Bordas que marca quais bordas longas e curtas '
        + 'levam fita de borda. Cada peça é listada com o comprimento no sentido do veio, para que os padrões amadeirados fiquem '
        + 'uniformes. As medidas são finais, então desconte a fita de borda antes de cortar.',
    },
    {
      title: 'Exporte desenhos CAD cotados e lista de ferragens.',
      body: 'Junto com a lista de corte, baixe elevações cotadas para a oficina, cortes transversais dos armários e uma lista '
        + 'de ferragens completa. Com [preços (em inglês)](/pricing/) transparentes, você projeta de graça e paga só quando '
        + 'exporta a documentação.',
    },
  ],
  faqs: [
    [
      'As medidas da lista de corte são finais ou medidas brutas de corte?',
      'O FurniDraw gera as medidas finais das peças. Pergunte à sua oficina ou ao fornecedor das chapas se é preciso descontar '
        + 'a espessura da fita de borda antes de cortar.',
    ],
    [
      'Posso exportar a lista de corte para um programa de plano de corte?',
      'Sim. A lista de peças traz dados de medidas limpos, que podem ser lançados em programas de otimização e plano de corte de chapas.',
    ],
    [
      'A lista de corte considera canais e rebaixos para o fundo?',
      'A profundidade da caixaria e as medidas do fundo são calculadas considerando um fundo de 6 mm encaixado em rebaixo '
        + 'ou canal na parte de trás.',
    ],
    [
      'O gerador de lista de corte é grátis?',
      'Você pode projetar armários e ver a lista de peças no navegador de graça. Exportar a documentação formal em PDF '
        + 'para a oficina usa créditos acessíveis.',
    ],
  ],
};
