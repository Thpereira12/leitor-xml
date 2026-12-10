# 11 — Pendente (4b): rascunho de regra no CFGTRIB por cenário

> **Status:** em estudo. Não implementar antes de mapear as referências do Configurador de Tributos.

## Objetivo

Para cada cenário fiscal do lote (doc 10) e a evidência de base de cálculo (doc 12), propor um **rascunho de configuração no Protheus**:

- **Configurador de Tributos (CFGTRIB/FISA170):** perfil, regra, fórmula de base, alíquota e exceções, tudo derivado do que o cenário praticou.
- **TES:** só o que o XML evidencia (CFOP; se há destaque de ICMS, IPI e ST), sem atribuir à TES a determinação do tributo.

Sempre como **proposta revisável**, com pendências explícitas. Campo sem referência fica "a definir", nunca como palpite.

## Por que está pendente

O mapeamento "cenário → campos do Configurador" precisa vir das **19 referências do CFGTRIB** reunidas no Obsidian (cadastros, perfis, regras, fórmulas, escrituração, importação e diagnóstico). Escrever esse mapeamento sem elas criaria justamente a fórmula genérica que o projeto quer evitar.

## Proposta de desenho (para validar no estudo)

- Tabela versionada `data/cfgtrib-mapeamento.js`, no esquema de `fiscal-data.js` (doc 09), com a fonte de cada mapeamento apontando para a referência do Obsidian ou a documentação TOTVS (TDN/Central).
- Entrada: a chave do cenário (`SCENARIO_FIELDS`) + a evidência de base (`bases` do cenário).
- Saída por cenário: `{ tributo, perfil?, regra?, formulaBase, aliquotaObservada, excecoes[], pendencias[], fonte }`.
- Exibição: aba Lote, CSV e relatório `.md` (nova versão de formato + atualização da skill).

## Perguntas para o estudo

1. Quais entidades do Configurador recebem cada informação do cenário (CFOP, CST, UF, CRT, NCM, cBenef)?
2. Como uma fórmula de base é expressa no Configurador (componentes, exclusões, redução)? Ela mapeia diretamente para a evidência do doc 12?
3. Qual é a granularidade certa: uma regra por cenário, por tributo dentro do cenário ou por grupo de cenários?
4. Onde ficam as exceções por NCM e por UF?
5. O que continua obrigatoriamente na TES quando o Configurador está ativo?
6. Que informações o XML **não** traz e sempre terão de ser pendências (ex.: enquadramento legal, regime especial)?

## Quando retomar

Com as respostas acima (ou as referências disponíveis para leitura), definir as decisões estruturais e só então implementar.
