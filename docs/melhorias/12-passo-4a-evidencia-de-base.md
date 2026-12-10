# 12 — Passo 4a: evidência de composição da base por cenário

## Contexto

Para configurar a fórmula de base de um tributo no Configurador de Tributos, é preciso saber **o que compõe a base**: entra frete? Desconto? IPI? O ICMS sai da base de PIS/COFINS? A orientação do projeto é tirar essa fórmula **do cenário real**, nunca de um modelo genérico.

O motor já fazia essa descoberta, mas só para o ICMS e só dentro da conferência de ICMS-ST. Este passo leva a descoberta a todo item e a consolida por cenário no lote. É a base do 4b (doc 11), que vai traduzir a evidência em rascunho de regra.

## Decisões

- **D9.1 — Descoberta genérica no motor.** `FiscalEngine.analyzeBaseComposition({ tax, values, base, reduction })` testa as combinações de componentes do item e devolve a que reproduz a `vBC` informada, com classificação (exato, arredondamento, divergente), confiança e marca de ambiguidade.
- **D9.2 — Componentes por tributo** (`BASE_COMPONENTS`):

  | Tributo | Componentes testados |
  |---|---|
  | ICMS | desconto (−), frete, seguro, outras despesas, IPI; redução de BC (`pRedBC`) como fator |
  | IPI | desconto (−), frete, seguro, outras despesas |
  | PIS / COFINS | desconto (−), frete, seguro, outras despesas, IPI, **ICMS (−)** |

  O campo `standard` só desempata combinações com a mesma diferença. Não é regra fiscal.
- **D9.3 — Consolidação por componente, não por fórmula exata.** Um item sem frete não tem como "incluir frete". Comparar fórmulas inteiras acusaria variação falsa. Cada componente do cenário fica:

  | Situação | Significado |
  |---|---|
  | **incluído** | Entra na base em todos os itens em que aparece |
  | **não inclui** | Aparece no item, mas fica fora da base |
  | **misto** | Entra em uns itens e não em outros: **variação de base**, a investigar |
  | **não observado** | Valor zero em todos os itens: sem evidência, precisa ser definido |

  Itens **ambíguos** (mais de uma combinação reproduz a base) e **não reproduzidos** são contados, mas não servem de evidência.
- **D9.4 — Evidência, não verdade.** O resultado mostra o que as notas praticaram. Se está de acordo com a legislação é papel da análise (skill) e da configuração (4b).

## O que entrou

- **Motor:** `analyzeBaseComposition` e `BASE_COMPONENTS`. A conferência de ICMS-ST continua idêntica (há teste).
- **Lote:** `cenario.bases[ICMS|IPI|PIS|COFINS]` com `formula`, `naoInclui`, `mistos`, `naoObservados`, `reproduzidos`, `naoReproduzidos`, `ambiguos` e `reducoes` (ICMS). Também `cenario.variacaoBase` e `resumo.cenariosComVariacaoBase`. A função `baseLabel()` gera o texto curto.
- **Tela Lote:** coluna "Base de cálculo (evidência)" e indicador "Variação de base". A linha fica destacada quando há variação de alíquota ou de base.
- **CSV de cenários:** colunas `Base ICMS/IPI/PIS/COFINS (evidencia)` e `Variacao de base`.
- **Relatório `.md` → `formato_versao: 2`:** definição no "Como ler", indicador no resumo, sinais (base mista e não reproduzida), bloco "Composição da base (evidência)" por cenário e `bases` no JSON.
- **Skill → 1.1.0**, com `formatos_relatorio: [1, 2]` e um passo de roteiro para usar a evidência como ponto de partida da fórmula no Configurador. Ao subir o formato, a trava de teste do passo 3 bloqueou até a skill ser atualizada, como previsto.
- **Fixtures** em `tests/fixtures/composicao/`: duas notas sintéticas com frete, desconto, IPI fora e dentro da base do ICMS, redução de BC de 40% e ICMS excluído da base de PIS/COFINS. Os valores foram calculados de forma independente.

## Verificação

- 73 testes passando (11 novos), em UTC e no horário de Brasília. Os relatórios de referência do núcleo não mudaram.
- Tela de nota única idêntica à do `main` em 8 cenários.
- Chrome real abrindo do disco: sem erros. O cenário com IPI misto aparece destacado, com "misto: IPI (1 inclui, 2 excluem)".

## Limitações

- A descoberta testa somas e subtrações de componentes do próprio item. Bases com pauta, preço de referência, valor aduaneiro (II) ou ajustes fora do item aparecem como **não reproduzidas**, e isso é proposital.
- Para o ICMS, a redução de BC vem do XML (`pRedBC`). Redução expressa só na alíquota não é tratada aqui.
- Não há evidência para ICMS-ST neste passo: a base ST continua coberta pela conferência de ST (doc 07).
