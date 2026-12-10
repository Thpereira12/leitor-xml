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

## Verificação

- 55 testes passando (9 novos de lote), em UTC e no horário de Brasília.
- Testado no Chrome real abrindo o `index.html` direto do disco: o lote com os 5 XMLs de referência gerou 7 cenários, 20 regras e 1 falha, sem nenhum erro de JavaScript. O CSV baixou com BOM e a análise de nota única seguiu normal.

## Limitações conhecidas

- **NFS-e Nacional:** o código do serviço (`cTribNac`), o número e o emitente ainda não são lidos (veja o doc 08). Os cenários dessas notas ficam com a chave incompleta.
- **`.zip`** ainda não é aceito, porque exigiria uma biblioteca. Por enquanto, descompacte e selecione a pasta.
- A chave do cenário é uma proposta inicial. Ajustá-la é mudar a lista `SCENARIO_FIELDS`.

## Próximo passo

Passo 4: a partir de cada cenário, propor a configuração correspondente no Protheus (TES e CFGTRIB/FISA170) com base no que a nota praticou, sempre como sugestão revisável e nunca como fórmula genérica.
