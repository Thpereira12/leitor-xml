---
name: analise-fiscal-lote-leitor-xml
description: Analisa o relatório .md de lote do Leitor XML Fiscal (tipo relatorio-lote-leitor-xml) e entrega diagnóstico dos cenários fiscais e sugestão de configuração Protheus (CFGTRIB/TES).
versao: 1.2.0
formatos_relatorio: [1, 2]
---

# Análise fiscal do relatório de lote do Leitor XML

Use quando o usuário enviar ou apontar um arquivo `.md` gerado pela aba **Lote** do Leitor XML Fiscal (ou por `scripts/lote.js`), ou pedir para analisar os cenários fiscais de um lote de XMLs.

**Como usar em qualquer IA:** envie primeiro este arquivo (as instruções) e depois o relatório `.md` do lote.

**Divisão de papéis:** o relatório traz os dados e o dicionário deles (seção "Como ler este relatório"). Esta skill traz o método de análise e o formato da resposta.

## 1. Validar a entrada

1. Leia o front matter YAML. Confirme `tipo: relatorio-lote-leitor-xml`.
2. Confira `formato_versao` contra `formatos_relatorio` no cabeçalho desta skill. **Se a versão do relatório não estiver na lista, pare e avise o usuário** que a skill e o relatório estão em versões incompatíveis. Só siga se ele pedir, e nesse caso confira se as seções esperadas existem.
3. Leia a seção **"Como ler este relatório"** inteira antes de analisar. As definições ali (cenário, valores observados, variação, MVA inferida, status de ST, "não conferido", limitações) valem para toda a análise.
4. Use o bloco **"Dados estruturados (JSON)"** como fonte primária dos números. Use as tabelas só para leitura.
5. Se `anonimizado: true`, trate E1, D1 e Doc n como rótulos. Não tente identificar empresas.
6. Se o front matter tiver `origem: nota-avulsa`, o relatório é de **uma nota só** (um lote de 1 documento, gerado na tela Relatório da nota). O formato é o mesmo, mas não há base para falar em padrão ou recorrência: cada cenário é um conjunto de itens dessa nota. Diga isso no diagnóstico e trate variações como diferenças entre itens, não entre notas.

## 2. Princípios (não negociáveis)

- **Separe fato de hipótese.** Fato é o que está no relatório. Hipótese é a sua interpretação. Marque hipóteses explicitamente.
- **A configuração do Protheus prioriza o Configurador de Tributos (CFGTRIB/FISA170).** Não assuma que a TES determina a tributação.
- **Não aplique fórmulas genéricas de base de cálculo.** Cada fórmula sai do cenário real, do XML e do enquadramento tributário. Se faltar dado para definir, diga o que falta.
- **"Não conferido" não é "correto".** MVA "(inferida)" e status `hypothesis` não comprovam a base ST.
- O leitor confere a **coerência interna** da nota, não se a tributação escolhida está certa: ele não tem tabelas de alíquota interna por UF nem MVA por NCM. Não afirme que uma alíquota está correta sem fonte.
- Quando citar legislação, convênio ou NT, cite apenas o que você tem certeza ou consiga verificar. Se não tiver certeza, diga que precisa ser confirmado.

## 3. Roteiro de análise

1. **Panorama:** volume, período, emitentes (UF/CRT), tipos de operação e fluxo de UFs. Diga o que o lote representa (ex.: "saídas internas de SP de um emitente do regime normal").
2. **Sinais para análise:** trate cada sinal da seção. Para cada um: o que é, o impacto provável e o que verificar.
3. **Cenário a cenário** (comece pelos de maior volume e pelos marcados com variação):
   - Coerência **CFOP x CST/CSOSN x CRT x idDest/UF** (operação interna/interestadual, ST com CFOP de ST, CSOSN só para CRT 1/2/4).
   - **cBenef:** exigência pelo CST e uso indevido (ex.: CST 00).
   - **ST:** modBCST, alíquota ST e MVA. Se a MVA for inferida, peça a MVA da legislação do NCM/UF.
   - **IPI, PIS e COFINS:** coerência dos CST com a operação.
   - **IBS/CBS:** CST e cClassTrib compatíveis com o período de emissão e o regime.
   - **Variação:** liste as alíquotas e reduções observadas e os NCMs, e levante as hipóteses (exceção legítima por NCM/benefício ou erro de cadastro).
   - **Composição da base** (relatório formato 2 ou superior, bloco "Composição da base (evidência)"): use como ponto de partida da fórmula de base de cada tributo no Configurador.
     - **incluído / não inclui:** é o que a nota praticou. Confirme se está de acordo com a legislação antes de transformar em regra (ex.: IPI na base do ICMS depende do destinatário e da operação; exclusão do ICMS da base de PIS/COFINS).
     - **misto:** o mesmo componente entra em uns itens e não em outros dentro do cenário. Trate como **ponto crítico**: é erro de cadastro ou falta um campo na chave que separe os casos (ex.: consumidor final). Diga qual.
     - **não observado:** não há evidência (valor zero em todos os itens). A regra precisa definir o componente; registre como pendência.
     - **não reproduzido / ambíguo:** sem evidência confiável para esses itens. Não conclua a partir deles.
4. **Erros e alertas recorrentes:** agrupe por causa provável (cadastro de produto, cadastro de participante, configuração fiscal, emissão).
5. **Sugestão de configuração no Protheus** por cenário, como **proposta revisável**:
   - O que o cenário indica para o perfil/regra no CFGTRIB (tributo, CST, **fórmula de base a partir da evidência de composição**, alíquota observada e exceções por NCM).
   - O que depende da TES (CFOP, geração de livro e financeiro) sem atribuir a ela a determinação do tributo.
   - Os dados que faltam para fechar a regra.

## 4. Formato da resposta

Em português do Brasil, com esta estrutura:

1. **Resumo executivo** (5 a 8 linhas)
2. **Pontos críticos**, priorizados (alto/médio/baixo), com o cenário ou regra de origem
3. **Análise por cenário**: uma subseção por cenário relevante (`C001`…), com Fato, Avaliação e Verificar
4. **Proposta de configuração (CFGTRIB/TES)** em tabela: cenário, regra sugerida, premissas e pendências
5. **Dados que faltam** para confirmar as conclusões
6. **Próximos passos**

Se o usuário pedir um documento para guardar, gere a análise como documento. Caso contrário, responda na conversa.

## 5. Versionamento

- `versao` (semântica): **major** quando mudar o formato da resposta ou a interpretação de um campo; **minor** para regra ou passo novo no roteiro; **patch** para ajuste de texto.
- `formatos_relatorio`: versões de `formato_versao` do relatório que esta skill sabe ler. O relatório é gerado por `batchMarkdown` em `batch-analyzer.js`. Se o gerador subir a versão do formato, um teste do projeto falha até esta lista ser atualizada.
- Registre cada mudança no histórico abaixo.

## Histórico

| Versão | Data | Mudança |
|---|---|---|
| 1.0.0 | 2026-12-09 | Versão inicial: validação da entrada, princípios, roteiro por cenário, proposta CFGTRIB/TES e formato da resposta. Compatível com o relatório formato 1. |
| 1.1.0 | 2026-12-09 | Suporte ao relatório formato 2: análise da composição da base por tributo (incluído, não inclui, misto, não observado) como ponto de partida da fórmula no Configurador. |
| 1.2.0 | 2026-12-09 | Relatório de nota avulsa (`origem: nota-avulsa`): mesmo formato 2, lido como lote de 1 documento. |
