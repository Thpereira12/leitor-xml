# Contexto fiscal e de schema do Leitor XML

## 1. Objetivo deste documento

Este documento consolida a inteligência fiscal, estrutural e matemática atualmente implementada no Leitor XML. Ele deve servir como especificação de domínio para um futuro framework, independentemente de interface, navegador ou linguagem.

O sistema atual analisa localmente XML de NF-e/NFC-e e diferentes variantes de NFS-e. Ele não executa validação formal contra XSD, não consulta o ambiente autorizador e não substitui SEFAZ, prefeitura ou provedor. Portanto, o futuro framework deve distinguir claramente:

- validação sintática de XML;
- validação formal de schema/XSD;
- validação estrutural local;
- regra fiscal determinística;
- conferência matemática;
- heurística ou inferência;
- regra temporal ou regional versionada;
- aviso informativo.

## 2. Pipeline conceitual

1. Receber o XML bruto, preservando seu texto original.
2. Validar caracteres XML 1.0 e entidades não escapadas.
3. Fazer o parse XML e interromper a análise semântica se houver erro.
4. Detectar o tipo documental por nomes locais, ignorando namespace.
5. Extrair um modelo canônico de documento, partes, itens, tributos e totais.
6. Executar regras comuns e regras específicas do tipo documental.
7. Executar conferências matemáticas e reconstruções fiscais.
8. Produzir ocorrências estruturadas com severidade, código, contexto e evidências.

Tipos detectados:

- `nfe`: existe `NFe/infNFe`;
- `nfse`: presença de alguma raiz/grupo conhecido, como `Nfse`, `NFSe`, `NfseProc`, `CompNfse`, `InfNfse`, `infNFSe`, `ListaNfse`, `DeclaracaoPrestacaoServico`, `InfDeclaracaoPrestacaoServico`, `DPS` ou `infDPS`;
- estrutura desconhecida: segue pelo fluxo NF-e e falha se não encontrar `NFe/infNFe/ICMSTot`.

Toda busca XML usa `localName`, de modo a tolerar prefixos e namespaces diferentes. Isso é especialmente importante para NFS-e.

## 3. Modelo canônico recomendado

### Documento

- tipo (`nfe` ou `nfse`), versão do schema, raiz e namespace;
- número, série, chave/identificador, modelo e data de emissão;
- natureza e tipo da operação, finalidade, protocolo, status e motivo de autorização;
- emitente/prestador e destinatário/tomador: CNPJ, CPF ou identificador estrangeiro, nome, IE/IM, CRT, indicador de IE e UF.

### Item

- número, código, descrição, NCM, CEST, cBenef e CFOP/código de serviço;
- quantidade, unidade, valor unitário, `indTot` e valor do produto/serviço;
- desconto, frete, seguro e outras despesas;
- tributos normalizados e dados de importação.

### Tributo

- nome, grupo XML, CST/CSOSN, origem e fonte da classificação;
- indicação de CST ausente versus tag vazia;
- base, alíquota, valor e respectivos textos originais;
- campos específicos de ICMS, ST, FCP, desoneração, DIFAL, IPI, II e retenções.

### Ocorrência

O framework deve emitir, no mínimo: `ruleId`, `severity`, `title`, `detail`, `documentType`, `item`, `xmlPath`, `actual`, `expected`, `difference`, `source`, `ruleVersion` e `effectiveDate`. As severidades atuais são `error`, `warn` e `info`.

## 4. Validações de XML e texto

### XML bruto

- Rejeitar caracteres fora do conjunto permitido pelo XML 1.0: TAB, LF, CR, U+0020–U+D7FF, U+E000–U+FFFD e U+10000–U+10FFFF.
- Detectar `&` que não inicie `amp`, `lt`, `gt`, `quot`, `apos`, entidade decimal ou hexadecimal.
- Se o parser gerar `parsererror`, classificar o XML como inválido e não continuar a validação fiscal.

### Campos textuais monitorados

`natOp`, `xNome`, `xFant`, `xLgr`, `xCpl`, `xEnder`, `xBairro`, `xMun`, `xPais`, `xProd`, `uCom`, `uTrib`, `esp`, `infAdProd`, `infCpl`, `xContato`, `email`, `Discriminacao`, `RazaoSocial`, `NomeFantasia`, `Endereco` e `Bairro`.

Regras:

- sinalizar sequências típicas de mojibake: `Ãx`, `Âx`, `âx` e U+FFFD;
- sinalizar caracteres fora do perfil alfanumérico latino adotado localmente;
- informar espaços nas extremidades, espaços duplicados, tabs ou quebras de linha;
- deduplicar alertas pelo par tag/valor e informar caminho XML resumido.

Esses perfis são heurísticos. No framework, limites de tamanho e padrões de caracteres devem vir do XSD ou de metadados de schema, e não de uma expressão regular global.

## 5. Estrutura e identificação de NF-e/NFC-e

Estrutura mínima atualmente exigida para análise: `NFe`, `infNFe`, `ide` e `ICMSTot`. A versão é lida de `infNFe@versao` ou `NFe@versao`.

Regras:

- erro se `NFe` não existir;
- alerta se a versão não existir;
- chave obtida de `infNFe@Id` sem o prefixo `NFe`, com fallback para `infProt/chNFe`;
- chave deve ter exatamente 44 dígitos;
- dígito verificador: módulo 11 sobre os 43 primeiros dígitos, da direita para a esquerda, pesos cíclicos 2 a 9; restos 0 ou 1 geram DV 0, nos demais casos DV = 11 − resto;
- modelos aceitos localmente: 55 e 65; outro modelo gera alerta;
- se o texto contém `nfeProc`, mas não há `nProt`, gerar alerta;
- erro se documento do emitente estiver ausente;
- alerta se documento do destinatário estiver ausente.

Mapeamentos:

- `tpNF=0`: Entrada; `tpNF=1`: Saída;
- `finNFe=1`: Normal; 2: Complementar; 3: Ajuste; 4: Devolução.

## 6. Extração e validação de itens da NF-e

Por `det`, são lidos `prod`, `imposto`, ICMS, IPI, PIS, COFINS e II.

Regras por item:

- `vProd` deve coincidir com `qCom × vUnCom`, arredondado em duas casas; tolerância R$ 0,01;
- alertar ICMS não identificado;
- alertar NCM ausente; quando presente, exigir 8 dígitos;
- alertar CFOP ausente; quando presente, exigir 4 dígitos;
- em entrada, CFOP deve iniciar por 1, 2 ou 3;
- em saída, CFOP deve iniciar por 5, 6 ou 7;
- alertar CEST ausente quando existir ICMS-ST ou CST/CSOSN 10, 30, 60, 70, 201, 202, 203 ou 500. A regra apenas indica possível obrigatoriedade; a decisão real depende de NCM, segmento, operação, UF e vigência.

## 7. CST e CSOSN

O leitor distingue tag ausente, tag vazia, valor explícito e fallback inferido pelo nome do grupo ICMS.

Domínios locais:

- ICMS/CSOSN: 00, 10, 20, 30, 40, 41, 50, 51, 60, 70, 90, 101, 102, 103, 201, 202, 203, 300, 400, 500, 900;
- IPI: 00–05, 49–55 e 99;
- PIS/COFINS: 00–09, 49–56, 60–67, 70–75, 98 e 99.

Regras:

- alertar CST/CSOSN obrigatório ausente ou em branco;
- alertar código fora do domínio local conhecido;
- informar base ou valor existente sem alíquota, exceto II.

No framework, esses domínios devem ser tabelas versionadas por documento, grupo tributário, regime e versão de leiaute.

## 8. Totais da NF-e

Campos extraídos de `ICMSTot`: `vProd`, `vNF`, `vBC`, `vICMS`, `vBCST`, `vST`, `vIPI`, `vPIS`, `vCOFINS`, `vFrete`, `vSeg`, `vDesc`, `vOutro`, `vII`, `vICMSDeson`, `vFCPST` e `vIPIDevol`.

Conferências entre total e soma dos itens:

- `vProd` versus soma de `det/prod/vProd`;
- `vFrete` versus soma dos fretes;
- `vDesc` versus soma dos descontos;
- `vIPI` versus soma dos valores de IPI;
- `vII` versus soma dos valores de II.

Fórmula local de `vNF`:

```text
vNF = vProd - vDesc - vICMSDeson + vST + vFCPST
    + vFrete + vSeg + vOutro + vII + vIPI + vIPIDevol
```

Cada componente e o resultado são arredondados/conferidos em duas casas, com tolerância absoluta de R$ 0,01. Divergências geram alerta com informado, calculado e diferença.

## 9. ICMS próprio e ICMS-ST

### Campos lidos

Do grupo ICMS: `orig`, CST/CSOSN, `vBC`, `pICMS`, `vICMS`, `pRedBC`, `vICMSDeson`, `vICMSUFDest`, `vFCP`, `modBCST`, `vBCST`, `pICMSST`, `vICMSST`, `pMVAST`, `pRedBCST`, `vBCFCPST`, `pFCPST` e `vFCPST`.

Modalidades ST conhecidas: 0 preço tabelado/máximo; 1 lista negativa; 2 lista positiva; 3 lista neutra; 4 MVA; 5 pauta; 6 valor da operação. A reconstrução com MVA só deve ser apresentada como tal para modalidade 4; outras modalidades preservam o critério do XML.

### Aritmética

A engine usa decimal fixo com 12 casas internas e `BigInt`, evitando ponto flutuante. A divisão usa arredondamento half-up. Valores monetários finais são arredondados para duas casas.

Classificação de diferenças:

- `exact`: diferença absoluta até R$ 0,01;
- `rounding`: acima de R$ 0,01 e até R$ 0,05;
- `divergent`: acima de R$ 0,05.

### Inferência da composição da base

A engine testa todas as combinações não nulas de mercadoria, desconto (sinal negativo), frete, seguro, outras despesas e IPI. Ordena pela menor diferença para a base informada e usa como desempate a composição padrão: desconto, frete, seguro e outras despesas incluídos; IPI não incluído.

Confiança:

- alta: resultado exato e único;
- média: resultado exato empatado ou diferença compatível com arredondamento;
- baixa: divergente.

Essa busca é uma inferência explicável, não prova da regra fiscal aplicada pelo emissor.

### Fórmulas

```text
ICMS próprio = arredondar(base própria × pICMS / 100, 2)

Base após MVA = base antes da MVA × (1 + MVA / 100)
Base ST = arredondar(base após MVA × (1 - pRedBCST / 100), 2)
ICMS presumido = arredondar(base ST × pICMSST / 100, 2)
ICMS-ST = arredondar(ICMS presumido - ICMS próprio dedutível, 2)
```

A dedução prioriza `vICMS` do XML; se ausente, usa o ICMS próprio reconstruído.

MVA inferida, quando ausente e matematicamente possível:

```text
MVA = ((vBCST / (1 - redução/100)) / base antes da MVA - 1) × 100
```

MVA ajustada, quando os três parâmetros forem fornecidos:

```text
MVA ajustada = ((1 + MVA original/100)
               × (1 - alíquota interestadual/100)
               / (1 - alíquota interna/100) - 1) × 100
```

Validação reversa:

```text
ICMS próprio implícito = arredondar(vBCST × pICMSST/100, 2) - vICMSST
```

Status final: sucesso quando base e valor são exatos; arredondamento quando alguma diferença é pequena; base não identificada quando a composição tem baixa confiança; divergente nos demais casos. A explicação nunca deve inventar justificativa para uma divergência.

## 10. cBenef de São Paulo

Regra local declarada na versão `20260626`, com data efetiva relevante em 01/07/2026.

- UF do emitente vem do endereço; fallback: chave iniciada por código 35; último fallback: `emit/UF`.
- Para emitente SP, alertar cBenef ausente nos CST 20, 30, 40, 41, 50, 51 e 70.
- CST 90/CSOSN 900 exige atenção quando houver redução, desoneração ou redução de ST.
- Alertar uso de cBenef com CST 00.
- Padrão local aceito para SP: `SP` + 6 dígitos.
- `SEM CBENEF` é considerado desativado a partir de 01/07/2026 e gera erro.

Esta é uma regra regional e temporal. Ela deve residir em pacote de regras versionado, com fonte normativa e período de vigência, nunca fixa no núcleo do framework.

## 11. Importação e II

O leitor associa grupos `DI` e adições ao item, lendo também `nDUIMP` como alternativa, fabricante, origem e valores. O II contém base, `vDespAdu`, `vII` e `vIOF`. Se houver II sem DI, ainda é criada uma ocorrência de importação sem identificadores para preservar a evidência tributária.

## 12. NFS-e: estratégia de compatibilidade

Como os layouts municipais/provedores variam, a extração usa listas de nomes equivalentes, não um schema único. A versão vem de `InfNfse@versao`, raiz `@versao` ou padrão `vN_N` do namespace.

Mapeamentos principais:

- número: `Numero`, `NumeroNfse`, `NumeroNota`;
- emissão/competência: `DataEmissao`, `DataEmissaoNfse`, `Competencia`;
- identificador: código de verificação, protocolo, `Id`, chave ou número;
- serviço: `Servico`, `Valores` ou raiz;
- valor: `ValorServicos`, `ValorServico`, `ValorTotalServicos`;
- líquido: `ValorLiquidoNfse`, `ValorLiquido`, `ValorTotal`;
- base: `BaseCalculo`, `BaseCalculoIss`, `ValorBaseCalculo`;
- descontos: condicionado + incondicionado;
- ISS: `ValorIss`, `ValorISS`, `ValorIssRetido`;
- outras retenções: `OutrasRetencoes`, INSS, IR e CSLL;
- descrição/código: discriminação, descrição, item de lista ou código municipal.

Regras estruturais:

- alertar número ausente;
- alertar grupo `Servico` ausente;
- alertar ausência simultânea de valor de serviços e valor líquido;
- informar raiz, versão e namespace detectados;
- informar quando a raiz for declaração/RPS, pois pode não haver número final ou código de verificação;
- identificar namespace GISS.

Totais locais:

- valor de serviços versus base;
- líquido esperado = serviços − descontos, tolerando retenções agregadas em `vOutro`;
- ISS = base/serviços × alíquota inferida, quando os dados existirem;
- tolerância R$ 0,01.

Tributos de serviço normalizados: ISS, PIS, COFINS, INSS, IR, CSLL e IBS/CBS. Para IBS/CBS são lidos, quando presentes, `vBC`, `pRedutor`, `vIBS`, `vCBS`/`vIBSCBS`, `CST` e `cClassTrib`.

## 13. NFS-e nacional: PIS/COFINS e retenções

No grupo `piscofins`:

- CST é obrigatório quando o grupo existe; código fora do domínio de PIS gera alerta;
- `tpRetPisCofins` aceita 0 a 9;
- se houver `vRetCSLL` sem grupo `piscofins`, gerar erro;
- se houver retenção mas faltar `tpRetPisCofins`, gerar erro;
- código 0 com `vRetCSLL > 0` é inconsistente;
- códigos que indicam alguma retenção (1, 3, 4, 5, 6, 7, 8, 9) sem `vRetCSLL > 0` geram alerta;
- códigos transitórios 1 e 2 com `IBSCBS` geram alerta de transição associado à NT 007;
- PIS e COFINS são conferidos por `base × alíquota / 100`, com tolerância R$ 0,01.

Significados locais de `tpRetPisCofins`:

- 0: PIS/COFINS/CSLL não retidos;
- 1: PIS/COFINS retidos;
- 2: PIS/COFINS não retidos;
- 3: PIS/COFINS/CSLL retidos;
- 4: PIS/COFINS retidos, CSLL não retido;
- 5: PIS retido, COFINS/CSLL não retidos;
- 6: COFINS retido, PIS/CSLL não retidos;
- 7: PIS não retido, COFINS/CSLL retidos;
- 8: PIS/COFINS não retidos, CSLL retido;
- 9: COFINS não retido, PIS/CSLL retidos.

## 14. Princípios para o framework futuro

1. Núcleo canônico independente de DOM e interface.
2. Adaptadores por família e versão de documento.
3. Catálogo de schemas com XSD, namespace, versão, checksum e vigência.
4. Engine de regras declarativas com escopo, pré-condição, severidade, fonte e vigência.
5. Aritmética decimal única; nunca `Number` para cálculo fiscal.
6. Resultado com rastreabilidade até tag/caminho e valor original.
7. Separação entre valor ausente, vazio, inválido e zero.
8. Separação entre erro de schema, rejeição fiscal, divergência matemática e heurística.
9. Tolerâncias configuráveis por regra, sem constantes globais implícitas.
10. Pacotes regionais/temporais, como cBenef-SP, externos ao núcleo.
11. Heurísticas devem retornar alternativas, confiança e explicação.
12. Testes de regressão com XMLs anonimizados, casos oficiais e fronteiras de arredondamento.

## 15. Limitações atuais que não devem ser herdadas

- Não há validação real por XSD nem assinatura digital XMLDSig.
- Não há validação de CNPJ/CPF, IE, protocolo, status de autorização ou consulta online.
- Não há catálogo completo de rejeições SEFAZ, regras de validação por versão ou Notas Técnicas.
- NFS-e usa equivalência por nomes e pode capturar a primeira tag homônima fora do contexto correto.
- Parte da aplicação usa `Number`; somente a engine de ICMS-ST usa decimal fixo.
- O cálculo de `vNF` não considera aqui todas as particularidades possíveis de versões futuras e novos tributos.
- CEST é apenas um alerta indicativo, sem tabela NCM/CEST/segmento/vigência.
- Domínios CST/CSOSN são listas locais e não estão vinculados ao grupo XML e versão.
- Regras temporais usam a data do computador e não a data de emissão do documento; o framework deve avaliar vigência pela data fiscal aplicável.
- Mensagens não possuem identificadores estáveis de regra nem fonte normativa estruturada.

## 16. Casos mínimos de teste já representados

- ICMS-ST padrão reproduzindo base e valor;
- IPI compondo a base própria;
- preservação de MVA com alta precisão;
- inferência de MVA ausente;
- frete compondo a base;
- desconto reduzindo a base;
- redução da base de ST;
- divergência sem justificativa inventada.

O futuro framework deve ampliar a matriz para CST/CSOSN, modalidades de base, Simples Nacional, DIFAL/FCP, desoneração, monofásico, devolução, importação, eventos, NFS-e por provedor e Reforma Tributária.
