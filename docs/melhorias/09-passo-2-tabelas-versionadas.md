# 09 — Passo 2: tabelas versionadas (vigência, UF e fonte)

## Contexto

Regras que dependem de data, UF ou versão de tabela estavam fixas no código:

| Regra | Onde estava |
|---|---|
| Desativação do `SEM CBENEF` em 01/07/2026 | `fiscal-engine.js` (`new Date("2026-07-01…")`) |
| Versão da tabela cBenef SP, CST que exigem cBenef, formato `SP` + 6 dígitos | `xml-analyzer.js` |
| Alíquotas de IBS/CBS por ano (2026, 2027–28, 2029+) | `ibs-cbs-engine.js` (`if`s por ano) |
| CST do IBS/CBS | `ibs-cbs-engine.js` |
| Domínios de CST/CSOSN (ICMS, IPI, PIS, COFINS) | `xml-analyzer.js` |
| Códigos `tpRetPisCofins` da NFS-e Nacional | `xml-analyzer.js` |

Para virar um motor de **determinação** (o que a nota deveria ter), o leitor vai precisar de muitas tabelas desse tipo: alíquota interna por UF, FCP, MVA por NCM, benefícios por estado. Sem um lugar próprio para elas, cada uma viraria mais um `if` com data dentro do código.

## Decisões

- **D7.1 — Arquivos `.js` de dados, não `.json`.** O `index.html` pode ser aberto direto do disco, e nesse modo o navegador bloqueia a leitura de `.json`. Cada `data/*.js` contém só a tabela (um objeto literal) e se registra em `FiscalData`. No Node, `fiscal-data.js` carrega os mesmos arquivos. Não há etapa de build.
- **D7.2 — Esquema único para toda tabela:**
  ```text
  { id, titulo, fonte: { orgao, documento, url, versao }, atualizadoEm, chave,
    registros: [ { vigenciaInicio, vigenciaFim, uf, ...campos } ] }
  ```
  Vigências são datas civis `AAAA-MM-DD`, inclusivas nas duas pontas, e `null` significa sem limite. `uf: null` vale para todas as UFs.
- **D7.3 — A referência é sempre a data de emissão escrita no XML.** O fuso do emitente não desloca a fronteira. Sem data válida, uma regra com vigência limitada fica **não verificada** e nunca vira erro.
- **D7.4 — Só migrar o que já existia.** O comportamento é idêntico ao anterior, e os relatórios de referência não mudaram.
- **D7.5 — Integridade automatizada.** Todo registro precisa de fonte, datas válidas e nenhuma vigência sobreposta para a mesma chave. Além disso, o `index.html` precisa carregar exatamente as tabelas registradas, na ordem certa.

## O que mudou

- **`fiscal-data.js`**: `register`, `tabela`, `consultar`, `vigente`, `civilDate`, `validarTabela` e `todas`. A lista oficial de arquivos fica em `DATA_FILES`.
- **`data/`**:
  - `cbenef-sp.js`: 7 CST que exigem cBenef, `SEM CBENEF` vigente até 30/06/2026 e o formato `^SP\d{6}$`, com versão `20260626`.
  - `ibs-cbs-aliquotas.js`: 3 faixas de vigência, com fundamento legal em cada registro.
  - `ibs-cbs-cst.js`: 19 CST.
  - `cst-dominios.js`: ICMS/CSOSN, IPI, PIS e COFINS.
  - `nfse-tpretpiscofins.js`: códigos 0 a 9, indicando quais exigem valor retido e quais são transitórios.
- Os motores e o analisador consultam as tabelas. As APIs públicas continuam as mesmas (`isSemCbenefDeactivatedAt`, `SP_CBENEF_DEACTIVATION_DATE`, `rateRulesForYear` e `CST_TABLE`).
- **Correção de borda:** a checagem do `SEM CBENEF` no analisador recebia a data já convertida para instante. Uma nota do Amazonas emitida em 30/06 às 23h30 (-04:00) seria tratada como 01/07. Agora vale a data civil escrita na nota.

## Garantia de equivalência

Comparei a interface do `main` com a desta branch (status, relatório, validações, totais, ST e itens) em 8 cenários: os 5 XMLs de referência mais `SEM CBENEF` em 30/06, em 01/07 e com formato inválido. Os resultados foram **idênticos**. São 46 testes passando, em UTC e no horário de Brasília.

## Como adicionar uma tabela nova

1. Criar `data/<id>.js` no mesmo formato, com a fonte oficial preenchida (órgão, documento, URL e versão).
2. Incluir o arquivo em `DATA_FILES` (`fiscal-data.js`) e no `index.html`, na mesma ordem. O teste acusa se faltar.
3. Consultar com `FiscalData.vigente("<id>", { data: invoice.issuedAt, uf, ...filtros })`.
4. Quando uma regra mudar, **não editar o registro antigo**: fechar a `vigenciaFim` dele e criar um registro novo. As notas antigas continuam sendo avaliadas pela regra da época.

## Próximo passo

O passo 3 é a análise em lote com cenários fiscais. As tabelas novas (alíquota interna por UF, FCP, MVA por NCM) entram uma a uma, em PRs próprios, cada uma com a fonte oficial conferida.
