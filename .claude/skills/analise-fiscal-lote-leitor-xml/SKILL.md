---
name: analise-fiscal-lote-leitor-xml
description: Analisa o relatório .md de lote do Leitor XML Fiscal (tipo relatorio-lote-leitor-xml) e entrega diagnóstico dos cenários fiscais e sugestão de configuração Protheus (CFGTRIB/TES).
---

# Análise fiscal do relatório de lote do Leitor XML

Use quando o usuário enviar ou apontar um arquivo `.md` gerado pela aba **Lote** do Leitor XML Fiscal (ou por `scripts/lote.js`), ou pedir para analisar os cenários fiscais de um lote de XMLs.

## 1. Validar a entrada

1. Leia o front matter YAML. Confirme `tipo: relatorio-lote-leitor-xml`.
2. Confira `formato_versao`. Esta skill foi escrita para a versão `1`. Se for outra, avise o usuário e siga com cuidado, conferindo se as seções esperadas existem.
3. Leia a seção **"Como ler este relatório"** inteira antes de analisar. As definições ali (cenário, valores observados, variação, MVA inferida, status de ST, "não conferido", limitações) valem para toda a análise.
4. Use o bloco **"Dados estruturados (JSON)"** como fonte primária dos números. Use as tabelas só para leitura.
5. Se `anonimizado: true`, trate E1, D1 e Doc n como rótulos. Não tente identificar empresas.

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
4. **Erros e alertas recorrentes:** agrupe por causa provável (cadastro de produto, cadastro de participante, configuração fiscal, emissão).
5. **Sugestão de configuração no Protheus** por cenário, como **proposta revisável**:
   - O que o cenário indica para o perfil/regra no CFGTRIB (tributo, CST, base, alíquota observada e exceções por NCM).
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

## 5. Manutenção

Esta skill depende do formato gerado por `batchMarkdown` em `batch-analyzer.js` (`formato_versao: 1`). Se o relatório mudar de estrutura, atualize a versão do formato no gerador e as seções 1 e 3 desta skill juntas.
