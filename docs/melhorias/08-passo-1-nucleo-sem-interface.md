# 08 — Passo 1: núcleo de análise sem interface

## Contexto

Antes deste passo, o `app.js` (126 KB) misturava a leitura do XML, o modelo da nota, as validações, o relatório e a interface. Por isso só os motores de cálculo tinham teste, a leitura em si não tinha nenhum, e não havia como analisar vários XMLs fora do navegador. Também havia três obstáculos para um motor:

- ocorrências como texto solto, sem identificador de regra nem item;
- dois tipos de aritmética convivendo: `Decimal` nos motores e `float` com `round2` nos totais;
- uso de APIs que só existem no navegador (`children`, `parentElement`, `Node.ELEMENT_NODE`, `querySelector`).

## O que mudou

### D1 — `xml-analyzer.js`
- Novo módulo UMD, no mesmo padrão dos engines, com tudo o que não toca na interface: 109 funções e constantes.
- A separação foi feita por análise de dependências (parser JS). Entrou no núcleo exatamente o que é alcançável a partir da análise, e nada dele acessa `document`, `fields` ou o estado da tela.
- Entrada pública: `analyzeXml(xmlText)`, que devolve `{ ok, analysis }` ou `{ ok: false, kind, message, rawIssues }`.
- O `app.js` caiu de 126 KB para cerca de 50 KB e ficou só com a interface, que chama `XmlAnalyzer.analyzeXml`.

### D2 — parser no Node
- `@xmldom/xmldom` entra como **devDependency**. O site continua sem dependências em produção.
- `parseXml` normaliza o erro de XML malformado entre o navegador (`<parsererror>`) e o xmldom.
- A navegação no DOM passou a usar `elementChildren` e `parentElementOf`, que funcionam nos dois ambientes.

### D3 — ocorrências estruturadas
Toda validação segue o mesmo formato:

```text
{ ruleId, severity, title, detail, item, xmlPath, actual, expected }
```

- São 56 regras com `ruleId` explícito e estável, como `CBENEF.SEM_CBENEF_DESATIVADO`, `ITEM.CFOP_SAIDA`, `TOTAL.ISS_CALCULADO` e `TEXTO.CODIFICACAO`.
- Alertas de item trazem `item`, alertas de texto trazem `xmlPath`, e conferências trazem `actual`/`expected`.
- Os alertas por item (`item.issues`) deixaram de ser strings e viraram objetos.
- As ocorrências do motor IBS/CBS recebem `ruleId` com o prefixo `IBSCBS.`.

Isso destrava a melhoria 05 (navegação até o item ou a tag) e a agregação em lote.

### D6 — uma só aritmética
- `sum`, `sumNested`, `sumValues`, `round2` e `round4` passaram a usar o `Decimal` do `fiscal-engine`.
- A fórmula do `vNF`, a conferência `qCom × vUnCom` e a conferência de tributos federais são feitas em decimal exato, com tolerância comparada sem `float`.
- `Decimal.from(number)` deixou de cair em notação exponencial.
- **Pendência:** alguns somatórios de IBS/CBS ainda somam em `float` antes do arredondamento decimal. Com valores em centavos, o erro fica abaixo de 1e-12 e não altera nenhum resultado, mas eles vão migrar no passo do lote.

## Garantia de equivalência

A interface antiga (passo 0), a nova e o núcleo puro no Node com xmldom foram executados sobre os mesmos 5 XMLs: NF-e com pauta e `indTot=0`, NF-e IBS/CBS 2027, NFS-e ABRASF com retenção, NFS-e Nacional e XML malformado. **Relatórios e validações saíram idênticos** nos três caminhos. Esses relatórios viraram referência em `tests/fixtures/esperado/`, e qualquer mudança futura neles aparece como teste falhando.

## Como aceitar
1. `npm install` e `npm test` → 34 testes, 0 falhas.
2. Abrir `index.html` e analisar os XMLs de `tests/fixtures/`: o comportamento é o mesmo de antes.
3. No Node: `node -e "console.log(require('./xml-analyzer.js').analyzeXml(require('fs').readFileSync('tests/fixtures/nfe-pauta-indtot.xml','utf8')).analysis.validations)"`.

## Achados para os próximos passos
Na NFS-e Nacional, o leitor ainda procura número, emitente e item pelas tags do ABRASF. O resultado são alertas falsos de "Número ausente", "Emitente ausente" e "NCM inválido" (este último porque um serviço não tem NCM). Isso já existia antes e agora está visível no relatório de referência. Vale uma melhoria própria.

## Próximo passo
Passo 2 (D7): pasta `data/` com tabelas versionadas (vigência, UF, fonte), começando pela regra do cBenef de SP que hoje está fixa no código.
