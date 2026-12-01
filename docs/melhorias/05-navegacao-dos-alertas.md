# Navegação do alerta até o item ou a tag

## Contexto

Na aba **Validações**, o usuário consegue ver a descrição do problema, mas precisa localizar manualmente o item na aba **Itens** ou procurar a tag no XML. As ocorrências guardam severidade, título e detalhe. O número do item está no texto de alguns alertas, e os filtros podem ocultar o cartão procurado. [Ocorrências e apresentação](../../app.js#L1242) · [Filtros dos itens](../../app.js#L1122)

## Comportamento proposto

- Começar pelos alertas que já conhecem o destino ao serem gerados. Uma divergência em `qCom × vUnCom` ou um alerta de NCM pode apontar para a ocorrência exata do item. Usar o identificador da ocorrência no documento para distinguir itens, mesmo se o XML trouxer números repetidos.
- Exibir **Ir para item** quando houver destino conhecido. Abrir a aba **Itens**, tornar o cartão visível se filtros o esconderem, expandi-lo e levar o foco ao cabeçalho. Manter o alerta legível mesmo quando o destino estiver indisponível.
- Oferecer **Ver no XML** para alertas cuja origem seja uma tag identificável. Usar o caminho do elemento e, se for o caso, o item ao qual pertence. Para totais, um primeiro destino pode ser a linha correspondente na aba **Totais**. A localização exata deve funcionar mesmo quando o mesmo nome de tag aparece várias vezes.

O primeiro incremento pode atender apenas aos alertas de item. Isso permite avaliar se a navegação reduz a troca de abas e a busca manual antes de estender a ação a todas as ocorrências. Dar prioridade a este tópico depois de corrigir os diagnósticos que alimentam os alertas.

## Como aceitar a mudança

1. Abrir uma nota com dois itens semelhantes e um alerta no segundo. A ação deve abrir e focar o segundo cartão, inclusive se outro item tiver a mesma descrição ou um `nItem` repetido no XML.
2. Com um filtro ativo que esconde o destino, acionar o alerta e confirmar que o item fica visível e expandido. Repetir usando teclado para chegar ao alerta e acionar a navegação.
3. Se a versão entregue incluir navegação para XML, usar um documento com a mesma tag em dois itens e conferir se o destaque vai para a ocorrência correta. Alertas sem destino conhecido devem aparecer somente com texto.

## Prompt para colar

```text
Implemente navegação da aba Validações para a origem do alerta no Leitor XML. Comece pelos alertas de item que já conhecem o elemento de origem, como inconsistência em qCom × vUnCom e NCM ausente. Associe uma referência explícita ao item ao criar a ocorrência. Mostre Ir para item quando houver referência e, ao acionar, abra a aba Itens, revele o cartão mesmo sob filtros, expanda-o e mova o foco para o alvo.

Se a estrutura da página permitir resolver o nó exato com baixo esforço, estenda a ação para Ver no XML com caminho e ocorrência da tag. Mostre apenas o texto quando o alerta não tiver destino. Teste dois itens parecidos, número de item repetido, filtro escondendo o destino, navegação por teclado e tags repetidas caso a navegação no XML faça parte da entrega. Preserve os diagnósticos fiscais existentes nesta mudança.
```
