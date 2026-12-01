# Exportação segura do XML e do relatório

## Contexto

Com a nota 101 analisada, um XML malformado mudou o aviso para “XML inválido”, mas o relatório baixado ainda era o da nota 101. Com uma entrada bem formada de tipo não suportado, o botão de XML também baixou a nota anterior. O fluxo de erro atualiza apenas parte da interface. O relatório usa o texto já exibido, enquanto a exportação de XML pode reutilizar `currentAnalysis`. [Fluxo em `app.js`](../../app.js#L128)

Hoje, o download usa o XML formatado para exibição. Em um exemplo com `infCpl` em várias linhas, a formatação alterou o conteúdo do campo. Alterações no conteúdo assinado podem invalidar a assinatura. A diferença importa para quem pretende arquivar o XML ou enviar o arquivo a outro sistema. [Formatação e exportação](../../app.js#L1415) · [Validação da assinatura XML, W3C](https://www.w3.org/TR/xmldsig-core/#sec-CoreValidation)

## Comportamento proposto

- Habilitar cópia e download apenas quando o resultado corresponder à entrada atual. Ao editar, limpar, abrir outro arquivo ou encontrar erro, invalidar o resultado anterior e preservar o texto atual para correção. Durante a leitura de um arquivo, considerar apenas a seleção mais recente.
- Gerar o relatório e os downloads a partir do mesmo resultado da análise. Manter o texto original e a prévia formatada vinculados a esse resultado.
- Para arquivo carregado, oferecer **Baixar XML original** usando os bytes do `File` associado à análise. Para XML colado ou editado, oferecer **Copiar texto analisado** e identificar como tal qualquer download gerado a partir desse texto. Usar **XML formatado** como rótulo da prévia e de qualquer ação sobre essa versão.

A prioridade é impedir a troca de documentos e preservar o arquivo recebido. A interface pode continuar usando o fluxo atual de colar, arrastar, selecionar e analisar. A extensão preenche o mesmo campo e aciona o mesmo botão. [Fluxo da extensão](../../extension/background.js#L60)

## Como aceitar a mudança

1. Analisar A, editar a entrada e conferir se todas as ações de cópia e download ficam desabilitadas até uma nova análise bem-sucedida.
2. Analisar A e tentar B malformado, de tipo não suportado ou vazio. Conferir se a interface descreve B e se os dados de A ficam indisponíveis para exportação. Repetir ao usar **Limpar**.
3. Carregar um arquivo com quebras de linha e espaços internos. Comparar os bytes ou o hash do original e do download. Repetir após arrastar o arquivo e confirmar que editar o texto desvincula aquele original.
4. Simular duas escolhas seguidas com leituras concluídas em ordem inversa. Apenas o arquivo escolhido por último deve aparecer no resultado. Conferir novamente com XML colado e com o fluxo da extensão.

## Prompt para colar

```text
Implemente a exportação segura no Leitor XML. Reproduza o caso de uma nota A seguida de um XML B inválido, vazio ou de tipo não suportado. Vincule a prévia, o relatório e todas as ações de cópia e download à entrada que foi analisada com sucesso. Invalide os resultados anteriores ao editar, limpar ou carregar outra entrada e mantenha o XML atual disponível para correção. Garanta que leituras de arquivos fora de ordem respeitem a seleção mais recente.

Para um arquivo carregado, ofereça Baixar XML original com os mesmos bytes do File associado ao resultado. Para conteúdo colado ou editado, identifique a ação como texto analisado. Identifique a prévia e qualquer cópia formatada como XML formatado. Verifique os fluxos de seleção, arraste, colagem e extensão. Demonstre que o relatório antigo fica indisponível após falha e que o download original é idêntico ao arquivo recebido.
```
