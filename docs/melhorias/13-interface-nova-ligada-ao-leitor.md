# 13 — Interface nova ligada ao leitor real

## Contexto

O protótipo do conceito 3 (`docs/prototipos/`) foi aprovado com 14 telas, menu que some na rolagem, abas de notas e caixa de colar. Ele rodava sobre dados fictícios. Este passo liga todas as telas ao núcleo (`xml-analyzer.js`) e ao lote (`batch-analyzer.js`) e troca a tela publicada.

## Decisões

- **D13.1 — Backup da tela anterior.** A interface antiga continua inteira em `classico.html`, com `app.js`, `batch-ui.js` e `styles.css` sem alteração. O menu tem o link "Interface clássica". Um teste confere que `classico.html` carrega o mesmo núcleo.
- **D13.2 — `index.html` passa a ser a interface nova**, com o código em `ui/`.
- **D13.3 — Um adaptador como única ponte.** `ui/adaptador.js` (UMD, testado no Node) transforma a análise no modelo que as telas desenham. As telas não leem XML nem conhecem a estrutura interna da análise. O adaptador entrega:
  - colunas da matriz pelos tributos presentes, na ordem ICMS, ST, IPI, PIS, COFINS, ISS, II, IS, IBS/CBS, cBenef (NF-e sempre com ICMS e cBenef; NFS-e só com o que vier);
  - célula `[situação, texto, valor]`, elevada para a pior ocorrência do item naquele tributo;
  - passos do cálculo a partir de `analyzeBaseComposition` e dos valores calculados da ST;
  - ocorrências com gravidade, item, tributo e **ação sugerida**;
  - linhas do XML indentado marcadas no bloco `<det>` do item certo.
- **D13.4 — Ação sugerida por tabela `ruleId → texto`.** O motor não gera esse texto. Regra sem entrada aparece **sem sugestão**, nunca com palpite.
- **D13.5 — Conferência de ST vira ocorrência.** Status `hypothesis` gera `ST.HIPOTESE` e `divergent`/`unidentified-base` gera `ST.DIVERGENTE`, para entrarem na fila "O que precisa de você". Antes só apareciam dentro do item.
- **D13.6 — A nota também passa pelo lote, como lote de 1 documento.** Assim a tela Tributos mostra a mesma evidência de base do lote, e o relatório `.md` da nota sai no **mesmo formato 2** do lote, com `origem: nota-avulsa` no front matter. A skill foi para **1.2.0** e trata esse caso (sem falar em padrão ou recorrência numa nota só).
- **D13.7 — Contrato da extensão mantido.** Os IDs `xmlText`, `analyzeBtn` e `validationBadge` continuam existindo. A extensão preenche a caixa e clica em analisar; o selo sai de "Sem XML" ao terminar ("Validado", "n alerta(s)", "n erro(s)" ou "XML invalido").
- **D13.8 — XML original intocado.** "Baixar original" usa os bytes do arquivo quando a nota veio de arquivo, para não invalidar a assinatura. O `encoding` declarado no XML é respeitado na leitura (ISO-8859-1 é comum em NFS-e).
- **D13.9 — Entrega por branch, PR e prévia da Vercel**, porque troca a tela publicada.

## Como funciona

| Parte | Papel |
|---|---|
| `ui/core.js` | Estado (abas, nota atual, lote), navegação por hash, menu que recolhe na rolagem, gaveta, inspetor, busca `Ctrl+K`, avisos |
| `ui/nota.js` | As 9 telas da nota |
| `ui/lote.js` | As 5 telas do lote, carga com progresso, exportações reais (CSV e `.md`) |
| `ui/entrada.js` | Abas, colar, arquivos, pasta, `Ctrl+V` global, arrastar para a janela, início |

- **Abas:** cada arquivo vira uma aba. A mesma chave de acesso não abre duas vezes. Com mais de 10 arquivos de uma vez, a seleção vai para o Lote.
- **Do lote para a nota:** documentos, exemplos de cenário e exemplos de regra abrem a nota em aba, com o texto guardado na carga.
- **Abas como lote:** a tela Relatório leva as abas abertas para o modo Lote.
- **Operação no lote:** o "Valor por tipo de operação" agrupa pelo primeiro dígito do CFOP (5 saída interna, 6 interestadual, 7 exportação, 1/2/3 entradas; NFS-e como "Serviço").
- **Soma da matriz:** cada coluna é comparada com o total do XML (vICMS, vST, vIPI, vPIS, vCOFINS, vII; ISS na NFS-e; IBS+CBS e IS do `IBSCBSTot`).

## Testes

- `tests/adaptador.test.js`: colunas por tipo de nota, células, ocorrências com ação, marcação do XML, peças da base e regra sem sugestão.
- `tests/fiscal-data.test.js`: ordem dos scripts em `index.html` e em `classico.html`.
- Teste manual no Chrome com as fixtures: fluxo da extensão, as 14 telas, abas, NFS-e, lote por arquivos, abrir nota a partir do lote, downloads, `Ctrl+V`, menu na rolagem e celular.

## Limites conhecidos

- A ação sugerida cobre as regras mais frequentes. Regra nova aparece sem sugestão até entrar na tabela de `ui/adaptador.js`.
- Ocorrências do lote não são ligadas a cenários (o `batch-analyzer` agrega por regra e por documento). A tela de ocorrências mostra as notas de exemplo.
- A lista de documentos mostra até 500 linhas; acima disso, busca ou CSV.
