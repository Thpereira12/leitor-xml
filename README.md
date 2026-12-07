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

Abra `index.html` no navegador e selecione ou cole o XML da NF-e ou NFS-e.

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

## Testes

O projeto nao tem dependencias. Com Node 20 ou superior instalado:

```bash
npm test
```

O runner (`node --test tests`) descobre todos os arquivos `tests/*.test.js`.
Os mesmos testes rodam no GitHub Actions a cada push e pull request.
