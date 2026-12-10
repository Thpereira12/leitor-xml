# Leitor de XML Fiscal

Aplicacao estatica para analisar XML de NF-e e NFS-e direto no navegador.

## Funcionalidades

- Leitura de arquivo `.xml` ou XML colado manualmente.
- Formatacao automatica do XML ao analisar, deixando o conteudo indentado.
- Totalizadores principais: `vProd`, `vNF`, `vFrete`, `vDesc`, `vIPI`, `vICMS` e `vII`.
- Conferencia entre `vNF` informado e calculo esperado.
- Diferenca direta entre total de produtos e total da nota (`vNF - vProd`).
- Topico de validacoes SEFAZ/schema com alertas estruturais, chave de acesso, campos essenciais, itens e consistencia de totais.
- Destaque de numero da NF, serie, natureza da operacao, emitente e destinatario.
- Identificacao de despesas acessorias.
- Somatoria de bases, aliquotas e valores por imposto e CST/CSOSN.
- Alertas para CST/CSOSN ausente ou em branco nos grupos tributarios de NF-e.
- Leitura basica de NFS-e com mapeamento de servico, ISS, retencoes e alertas de schema municipal.
- Conferencia de importacao com DI e valores de II.
- Listagem dos itens da nota.
- Aba dedicada ao IBS, a CBS e ao Imposto Seletivo (Reforma Tributaria do Consumo), com painel de regime por ano de emissao, totais do grupo `IBSCBSTot`, agrupamento por CST/cClassTrib, memoria de calculo por item e bloco proprio no relatorio.

## Uso

Abra `index.html` no navegador e cole o XML da NF-e ou NFS-e (ou escolha/arraste os arquivos). Um `Ctrl+V` com o XML copiado, fora de qualquer campo, ja abre a analise. Cada nota abre numa aba; a tela comeca pela **Visao geral** (situacao, pendencias e se os totais fecham) e os detalhes ficam nas telas do menu: itens x tributos, totais, tributos, ST e MVA, importacao, partes, XML e relatorio. `Ctrl+K` busca item, NCM, CFOP, cenario ou regra.

A interface anterior continua em `classico.html` (link no rodape do menu).

Para analisar varias notas, use o modo **Lote**: selecione varios XMLs ou uma pasta. O leitor agrupa os itens em cenarios fiscais (CFOP, CST, cBenef, UF, IBS/CBS...), soma valores, mostra as aliquotas observadas, a composicao da base de ICMS/IPI/PIS/COFINS praticada nas notas (frete, desconto, IPI, exclusao do ICMS...) e agrega as ocorrencias por regra. Tudo roda no navegador; os resultados podem ser exportados em CSV para o Excel ou num relatorio `.md` estruturado para analise por IA (anonimizado por padrao). Pelo terminal: `node scripts/lote.js <pasta-com-xmls>`.

## Formula de conferencia

O calculo esperado usa os campos do grupo `ICMSTot`:

```text
vNF = vProd - vDesc - vICMSDeson + vST + vFCPST + vFrete + vSeg + vOutro + vII + vIPI + vIPIDevol
```

Diferencas residuais de ate R$ 0,01 sao tratadas como aceitaveis na interface.

## IBS / CBS / Imposto Seletivo

A leitura dos grupos da Reforma Tributaria segue a NT 2025.002-RTC v1.51 (grupos UB, VB e W03 da NF-e/NFC-e) e a NT SE/CGNFS-e n. 005 para a NFS-e nacional. As conferencias reproduzem as proprias regras de validacao da NT:

```text
pAliqEfet = pNominal x (1 - pRedAliq/100) x (1 - pRedutor/100)
vIBSUF    = vBC x pAliqEfet/100 - vDif - vDevTrib
vIBS      = vIBSUF + vIBSMun [- vCredPres quando indDeduzCredPres = 1]
vNFTot    = soma dos vItem dos itens
```

O leitor embute apenas a tabela de CST do IBS/CBS (3 digitos). O `cClassTrib` e validado por formato e coerencia com o CST, sem afirmar existencia: a tabela oficial muda com frequencia e as fontes publicas divergem entre si. O detalhamento do levantamento esta em `docs/melhorias/06-aba-ibs-cbs.md`, e `docs/exemplos/nfe-55-ibs-cbs-2027.xml` traz uma NF-e de exemplo.

## Validacoes SEFAZ/schema

A aplicacao executa validacoes locais inspiradas nas regras da NF-e, mas nao substitui a validacao oficial contra os arquivos XSD nem as regras do ambiente autorizador da SEFAZ. Quando houver duvida de schema, confira os XSD e as Notas Tecnicas vigentes do Portal Nacional da NF-e.

Entre os alertas locais estao caracteres invalidos para XML 1.0, entidades XML nao escapadas, possivel texto com codificacao corrompida e caracteres fora do perfil esperado do campo. A checagem separa erro de XML, alerta de codificacao, alerta de tamanho e alerta de simbolos em campos como natureza da operacao, emitente, destinatario, produto, transporte e informacoes complementares.

## Arquitetura

| Arquivo | Papel |
|---|---|
| `fiscal-data.js` + `data/*.js` | Tabelas versionadas (vigencia, UF e fonte): cBenef SP, aliquotas e CST do IBS/CBS, dominios de CST, tpRetPisCofins |
| `fiscal-engine.js` | Aritmetica decimal exata, ICMS/ICMS-ST e conferencias de totais |
| `ibs-cbs-engine.js` | Regras do IBS, da CBS e do Imposto Seletivo |
| `xml-analyzer.js` | Nucleo sem interface: parse, modelo da nota, validacoes, ocorrencias e relatorio |
| `batch-analyzer.js` | Analise em lote: cenarios fiscais por item, ocorrencias por regra, duplicatas e CSV |
| `ui/adaptador.js` | Unica ponte entre o nucleo e as telas: transforma a analise no modelo que a interface desenha (colunas, celulas, ocorrencias com acao sugerida, linhas marcadas do XML) |
| `ui/core.js`, `ui/nota.js`, `ui/lote.js`, `ui/entrada.js` | Interface (`index.html`): navegacao, telas da nota, telas do lote, abas e entrada de XML |
| `app.js` / `batch-ui.js` | Interface classica (`classico.html`) |
| `scripts/lote.js` | Analise em lote pelo terminal (opcional, requer Node) |
| `.claude/skills/analise-fiscal-lote-leitor-xml/` | Skill versionada com o metodo de analise do relatorio `.md` do lote (envie a skill e depois o relatorio para a IA) |

O nucleo roda no navegador (`DOMParser` nativo) e no Node (`@xmldom/xmldom`):

```js
const { analyzeXml } = require("./xml-analyzer.js");
const result = analyzeXml(xmlText);
// { ok: true, analysis } ou { ok: false, kind: "empty" | "malformed" | "unsupported", message }
```

Regras que dependem de data ou UF ficam em `data/`, sempre consultadas pela data de emissao escrita no XML. Para incluir uma tabela nova, veja `docs/melhorias/09-passo-2-tabelas-versionadas.md`.

Cada ocorrencia em `analysis.validations` segue o formato
`{ ruleId, severity, title, detail, item, xmlPath, actual, expected }`.

## Testes

A aplicacao nao tem dependencias em producao. Para os testes, com Node 20 ou superior:

```bash
npm install
npm test
```

O runner (`node --test tests/*.test.js`) executa todos os arquivos `tests/*.test.js`.
Os XMLs de `tests/fixtures` tem relatorios de referencia em `tests/fixtures/esperado`; para atualiza-los de proposito, rode `UPDATE_GOLDEN=1 npm test` e revise o diff.
Os mesmos testes rodam no GitHub Actions (Node 20 e 22) a cada push e pull request.
