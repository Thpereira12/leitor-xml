# 10 — Passo 3: análise em lote com cenários fiscais

## Contexto

Até aqui o leitor analisava uma nota por vez. Num levantamento de implantação, a pergunta útil é outra: **quais cenários fiscais o cliente realmente pratica?** Para responder, é preciso olhar centenas de XMLs, agrupar os itens que se comportam igual e destacar onde há variação ou erro recorrente. É desse retrato que sai a configuração de TES, CFGTRIB e regras.

## Decisões

- **D4.1 — Módulo sem interface (`batch-analyzer.js`)** sobre o `analyzeXml`. Testável no Node e usado pela tela e pelo terminal.
- **D4.2 — O cenário é do item, não da nota.** A chave de agrupamento (`SCENARIO_FIELDS`) é:
  `documento · operação · finalidade · CRT do emitente · UF origem/destino · idDest · indIEDest · indFinal · CFOP (ou código de serviço) · origem · CST/CSOSN ICMS · modBCST (se houver ST) · cBenef · CST IPI · CST PIS · CST COFINS · CST IBS/CBS · cClassTrib · retenção (NFS-e)`
  - **Alíquotas, redução, MVA e NCM ficam fora da chave** e aparecem como valores observados. Se o mesmo cenário tiver mais de uma alíquota ou redução, ele é marcado como **variação**: um sinal de exceção por NCM ou de cadastro inconsistente, que vale investigar.
- **D4.3 — Ocorrências agregadas por `ruleId`**, com notas afetadas, total e exemplos. **Duplicatas** (mesma chave de acesso) contam uma vez só. **Falhas** (XML malformado, não suportado ou ilegível) não interrompem o lote.
- **D4.4 — Tela "Lote"** com seleção de vários arquivos ou de uma pasta.
  - Tudo é processado no navegador, sem envio a servidor.
  - O processamento é feito em fatias de 10 arquivos, para a tela não travar.
  - Cada nota guarda só o resumo, para a memória aguentar volumes grandes.
- **D4.5 — CSV no padrão do Excel em português** (`;`, vírgula decimal, UTF-8 com BOM e CRLF), em três arquivos: cenários, ocorrências e documentos.
- **D4.6 — Comando opcional** `node scripts/lote.js <pasta> [saida]`, que gera os mesmos CSVs. Precisa do Node.

## O que entrou

- `batch-analyzer.js`: `createBatch()` (incremental: `add`, `addFailure`, `result`), `analyzeBatch`, `scenariosCsv`, `occurrencesCsv` e `documentsCsv`.
- `batch-ui.js` e a aba **Lote** no `index.html`, com indicadores, tabela de cenários (só com as colunas preenchidas), tabela de ocorrências, falhas e duplicatas, e exportação.
- `scripts/lote.js`.
- O núcleo passou a expor `idDest`, `tpNF` e `finNFe` (códigos crus) no modelo da nota. Os relatórios não mudaram.

## Relatório `.md` para IA

O botão **Gerar relatório .md para IA** (e o `relatorio-lote.md` do `scripts/lote.js`) produz um Markdown pensado para ser lido por uma IA de análise fiscal. A função é `batchMarkdown(result, { anonimizar })`.

| Seção | Conteúdo |
|---|---|
| Front matter YAML | `tipo`, `formato_versao`, `gerado_em` (horário local com fuso), contagens, valor total e período de emissão |
| Como ler este relatório | Definição de cenário, valores observados, variação, MVA inferida, status de ST, "não conferido" e limitações conhecidas |
| Resumo e perfil | Indicadores, emitentes (UF, CRT, documentos, valor), tipo/operação/finalidade e fluxo por UF |
| Sinais para análise | Só fatos calculados: variação de alíquota, MVA inferida, ST divergente, erros recorrentes, totais divergentes e não conferidos, falhas e duplicatas |
| Cenários fiscais | Visão geral em tabela e detalhe por cenário (chave, valores, observados, exemplos) |
| Ocorrências, falhas e duplicatas | Tabelas |
| Dados estruturados | Bloco JSON com cenários e ocorrências para processamento automático |

**Anonimização (ligada por padrão):** emitentes viram `E1, E2…`, destinatários `D1, D2…` e documentos `Doc n`. Nomes, CNPJ/CPF, chaves de acesso e nomes de arquivo, que costumam conter a chave, não aparecem. UFs, CFOP, CST e valores são mantidos. Na tela, a caixa "Anonimizar" desliga a anonimização; no terminal, é a opção `--sem-anonimizar`.

O formato é versionado (`formato_versao: 1`) para que uma skill ou um prompt de análise possa depender dele com segurança.

**Relatório e skill têm papéis separados:**

| Peça | Conteúdo | Muda quando |
|---|---|---|
| Relatório `.md` (`batchMarkdown`) | Dados e **dicionário dos dados** ("Como ler este relatório") | O gerador muda: nova versão de `formato_versao` |
| Skill `.claude/skills/analise-fiscal-lote-leitor-xml/SKILL.md` | **Método de análise**: princípios (fato × hipótese, CFGTRIB antes da TES, sem fórmula genérica), roteiro por cenário e formato da resposta | Você ajusta o método: nova `versao` da skill, com registro no Histórico |

- **Uso em qualquer IA:** envie primeiro o `SKILL.md` e depois o relatório. No Claude Code, a skill é carregada automaticamente neste repositório.
- **Ligação entre as duas peças:** o relatório indica `skill_analise` no cabeçalho, e a skill declara `formatos_relatorio: [1]`. Se o formato não estiver na lista, a skill manda parar e avisar.
- **Trava automática:** um teste falha se o gerador subir o `formato_versao` sem a skill declarar suporte.

## Verificação

- 62 testes passando (16 novos de lote, relatório e skill), em UTC e no horário de Brasília. Os testes do relatório conferem o YAML, a ordem das seções, o JSON válido, a ausência de vazamentos com anonimização, os sinais e o escape de tabela.
- Testado no Chrome real abrindo o `index.html` direto do disco: o lote com os 5 XMLs de referência gerou 7 cenários, 20 regras e 1 falha, sem nenhum erro de JavaScript. O CSV baixou com BOM e a análise de nota única seguiu normal.

## Limitações conhecidas

- **NFS-e Nacional:** o código do serviço (`cTribNac`), o número e o emitente ainda não são lidos (veja o doc 08). Os cenários dessas notas ficam com a chave incompleta.
- **`.zip`** ainda não é aceito, porque exigiria uma biblioteca. Por enquanto, descompacte e selecione a pasta.
- A chave do cenário é uma proposta inicial. Ajustá-la é mudar a lista `SCENARIO_FIELDS`.

## Próximo passo

Passo 4: a partir de cada cenário, propor a configuração correspondente no Protheus (TES e CFGTRIB/FISA170) com base no que a nota praticou, sempre como sugestão revisável e nunca como fórmula genérica.
