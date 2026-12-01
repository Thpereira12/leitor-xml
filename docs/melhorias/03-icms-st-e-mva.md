# ICMS-ST e MVA com indicação da origem do cálculo

## Contexto

O resultado geral de `calculateIcmsSt` entra na categoria de arredondamento quando uma das duas comparações cai nessa faixa. Com base calculada de R$ 140,00, base informada de R$ 140,03, imposto calculado de R$ 13,21 e informado de R$ 50,00, a diferença de R$ 0,03 na base prevaleceu sobre a divergência de R$ 36,79 no imposto. [Classificação atual](../../fiscal-engine.js#L183)

O leitor identifica `modBCST`, mas a modalidade fica fora dos dados passados ao motor. Em um item com `modBCST=5` (pauta), mercadoria de R$ 100 e base ST de R$ 175, o motor inferiu MVA de 75% a partir da base informada. A interface exibiu “Cálculo reproduzido com sucesso”. Como a base serviu de insumo para obter a MVA, a coincidência é uma reconstrução matemática. [Integração com o motor](../../app.js#L578) · [Inferência](../../fiscal-engine.js#L166) · [Exibição](../../app.js#L1032)

## Comportamento proposto

- Informar separadamente o resultado da conferência da base ST e o resultado da conferência do imposto. Uma divergência fora da faixa de arredondamento prevalece sobre a diferença pequena no resumo. Informar quais parâmetros vieram do XML em cada etapa.
- Usar `modBCST` para decidir quando a reconstrução por MVA se aplica. Em uma modalidade como pauta, mostrar a modalidade e a base declarada. Se houver base, alíquota e dedução suficientes, continuar a conferir a aritmética do imposto sobre essa base.
- Quando a modalidade comportar MVA e o percentual precisar ser deduzido da base informada, exibir **MVA inferida** como hipótese. Diferenciar essa situação de uma base conferida a partir de parâmetros declarados. Quando faltar algum dado obrigatório para a etapa, mostrar **Não conferido** e indicar o dado que falta.

O ganho vem de aproveitar a aritmética decimal já implementada e corrigir o significado do resultado entregue ao usuário. As tolerâncias atuais podem ser mantidas para comparar a classificação antes e depois da mudança.

## Como aceitar a mudança

1. No caso da base com R$ 0,03 de diferença e do imposto com R$ 36,79 de diferença, mostrar os dois valores e classificar o resultado geral como divergente.
2. Com `modBCST=5`, base de R$ 175, alíquota de 18%, ICMS próprio declarado de R$ 12,00 e ST de R$ 19,50, mostrar a modalidade pauta e a conferência aritmética do imposto baseada nos valores declarados. A reconstrução por MVA fica indisponível.
3. Com `modBCST=4` e MVA ausente, mostrar a origem inferida e deixar explícito que a base informada foi usada para estimá-la. Com MVA declarada e valores consistentes, conferir a base e o imposto pelos critérios existentes.

Exercitar o motor com `node --test tests/fiscal-engine.test.js` e testar XMLs de pauta e de MVA para verificar como o resultado aparece na interface.

## Prompt para colar

```text
Corrija o diagnóstico de ICMS-ST do Leitor XML. Propague modBCST ao motor e use a modalidade para habilitar a reconstrução por MVA. Em pauta, exiba a base declarada e confira a aritmética do imposto sobre ela quando os dados necessários estiverem disponíveis. Em modalidade MVA, identifique se o percentual veio do XML ou foi inferido a partir da base. Marque como hipótese quando a própria base informada tiver sido usada para inferir a MVA.

Mostre as diferenças da base e do imposto separadamente. A divergência material deve prevalecer no status geral. Mantenha o motor decimal e as tolerâncias existentes. Verifique o caso da base de R$ 140,03 contra R$ 140,00 e do ICMS-ST de R$ 50,00 contra R$ 13,21. Teste também pauta com cálculo aritmético consistente, MVA informada e MVA inferida na modalidade aplicável.
```
