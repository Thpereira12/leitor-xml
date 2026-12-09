# 07 — Passo 0: base confiável antes da refatoração

Primeiro passo do roteiro rumo ao "cérebro" (core sem DOM, ocorrências estruturadas, tabelas versionadas e análise em lote). A ideia é corrigir os falsos OK conhecidos **antes** de mover código, para que a refatoração tenha uma linha de base confiável.

## O que mudou

### `npm test` no Node 21+
`node --test tests` passava uma pasta; a partir do Node 21 o runner trata o argumento como arquivo e falhava com `Cannot find module tests`. O script agora é `node --test tests/*.test.js`, e o CI roda em Node 20 e 22.

### Melhoria 02 — conferência de totais
- Toda conferência passa a ter três estados: `ok`, `divergent` e `not-checked` (com motivo). O campo `ok` continua existindo por compatibilidade.
- **NF-e:** `vProd` soma só os itens com `indTot=1` (regra W07-10). `indTot` ausente ou inválido deixa a conferência **Não conferido** e lista os itens.
- **NFS-e:**
  - Removido o OK automático quando havia retenção.
  - Removida a conferência de ISS baseada em alíquota inferida do próprio ISS.
  - O líquido só é conferido sem retenções (com retenções, **Não conferido**: a composição varia por leiaute).
  - O ISS só é conferido na **NFS-e Nacional** (`vISSQN = vBC × pAliqAplic`); alíquota ausente é diferente de zero declarado.
  - Leiautes municipais ficam **Não conferido** até haver fórmula comprovada.
  - Passaram a ser lidas as tags nacionais `vServ`, `vBC`, `vISSQN`, `vLiq`, `vDescIncond`, `vDescCond`, `pAliqAplic` e as retenções.
- Aba Totais, Validações (alerta para divergente, informativo para não conferido) e relatório mostram o mesmo status.

### Melhoria 03 — ICMS-ST por modalidade
- `modBCST` agora chega ao motor (`stMode`). Só a modalidade **4 (MVA)** reconstrói a base. Nas demais (pauta, preço tabelado, listas, valor da operação), a base é **declarada** e só a aritmética do imposto é conferida.
- O resultado traz `steps.base` e `steps.value` separados. Uma divergência material prevalece no status geral sobre centavos de arredondamento.
- MVA inferida a partir da própria `vBCST` gera o status **`hypothesis`** ("Imposto conferido; base depende de MVA inferida"), e não mais "sucesso".
- Falta de `vBCST` ou `pICMSST` gera **`not-checked`** com o dado que falta.
- Modalidade ausente mantém o comportamento legado (tenta MVA) e avisa na explicação.

## Onde está
- `fiscal-engine.js`: `ST_MODES`, `stModeInfo`, `calculateIcmsSt` (passos e status), `totalCheck`, `checkProductTotal`, `checkNfseTotals`.
- `app.js`: `buildIcmsST`, `buildTotalChecks`, `buildNfseTotalChecks`, `readNfseTotals`, `validateAnalysis`, `renderTotals`, `renderIcmsStMemory`/`renderStSteps` e relatório.
- Testes: `tests/conferencia-totais.test.js` e `tests/st-modalidade.test.js`, com todos os critérios de aceite das melhorias 02 e 03.

## Como aceitar
1. `npm test` → 20 testes, 0 falhas, em Node 20 e 22.
2. Abrir uma NF-e com um item `indTot=0`: a aba Totais mostra OK em vProd e informa o item fora da soma.
3. Abrir uma NF-e com `modBCST=5`: a memória ST mostra "Base declarada" e o imposto conferido, sem MVA.

## Próximo passo
Passo 1: extrair o core sem DOM (parse, modelo canônico e validações) com ocorrências estruturadas (`ruleId`, `severity`, `item`, `xmlPath`) e aritmética única pelo `Decimal`.
