# Conferência de totais da NF-e e da NFS-e

## Contexto

Na NF-e, `buildTotalChecks` soma `vProd` de todos os itens, embora o leitor já capture `indTot`. Em um exemplo com um item de R$ 100 com `indTot=1` e outro de R$ 30 com `indTot=0`, o leitor acusou divergência porque esperava R$ 130. A regra W07-10 restringe a soma aos itens com `indTot=1`. [Cálculo atual](../../app.js#L629) · [Portal Nacional da NF-e, regra W07-10](https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=8H1QDj2ADhQ%3D)

Na NFS-e, qualquer valor positivo em `vOutro` faz a conferência do líquido retornar **OK**. Em um XML sintético, R$ 100 de serviços, R$ 1 de outras retenções e R$ 10 de líquido resultaram em **OK** mesmo com uma diferença de R$ 90 exibida na linha. O cálculo do ISS ainda deduz a alíquota a partir do próprio ISS informado, então essa conferência pode reproduzir um valor incorreto. [Extração da NFS-e](../../app.js#L294) · [Conferências atuais](../../app.js#L642)

## Comportamento proposto

- Na NF-e, usar `indTot=1` na soma de `vProd`. Continuar exibindo os itens com `indTot=0` na nota e sinalizar a conferência como **Não conferido** quando um indicador necessário estiver ausente ou for inválido. Aplicar o critério à soma de `vProd`; outros totalizadores seguem suas próprias regras.
- Na NFS-e, validar o líquido e o ISS apenas nos leiautes para os quais o leitor tenha os campos e as regras necessários. Identificar o leiaute por estrutura, namespace e versão quando disponíveis. Ler base, alíquota, descontos e retenções no grupo correto, conforme o leiaute, e preservar a diferença entre campo ausente e zero declarado. [Documentação de produção da NFS-e Nacional](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual)
- Quando a documentação ou os valores forem insuficientes, apresentar **Não conferido** e indicar o motivo. Manter o status coerente entre a aba **Totais**, o resumo, as validações e o relatório exportado.

O ajuste de `vProd` é pontual. Para NFS-e, vale começar pelo leiaute com documentação e exemplos disponíveis. A classificação **Não conferido** já elimina o falso OK nos outros casos, sem exigir uma fórmula única para provedores diferentes.

## Como aceitar a mudança

1. Na NF-e de R$ 100 e R$ 30, a soma considerada deve ser R$ 100 e os dois itens devem aparecer. Ao informar `vProd` total de R$ 120 com os mesmos itens, a conferência deve apontar R$ 20 de divergência.
2. Na NFS-e de R$ 100 de serviços, R$ 1 de outras retenções e R$ 10 de líquido, esperar **Divergência** se o leiaute e os dados permitirem o cálculo completo, ou **Não conferido** com o motivo.
3. Para um leiaute em que a documentação determine o cálculo de ISS por base e alíquota, testar R$ 100 de base e 2% de alíquota declarada. O esperado deve ser R$ 2,00, mesmo quando o XML informar R$ 9,00. Se faltar a alíquota, a interface deve indicar **Não conferido**. Repetir com alíquota zero expressamente declarada em um caso compatível com o leiaute.

## Prompt para colar

```text
Corrija as conferências de totais do Leitor XML. Na NF-e, some em vProd apenas os itens com indTot=1, conforme a regra W07-10, e mantenha todos os itens visíveis. Trate indTot ausente ou inválido explicitamente.

Na NFS-e, elimine o OK automático por retenção positiva e a conferência de ISS baseada em alíquota inferida do próprio valor informado. Use valores declarados, grupos XML e fórmulas compatíveis com o leiaute que você conseguir comprovar pela documentação e pelos exemplos. Preserve campo ausente e zero como situações distintas. Mostre Não conferido com o motivo quando os dados forem insuficientes e mantenha a mesma conclusão na aba Totais e no relatório. Valide o caso de R$ 100 + R$ 30 com indTot=0, o líquido de R$ 10 com R$ 100 de serviços e R$ 1 retido, e o ISS informado de R$ 9 com base de R$ 100 e alíquota declarada de 2% em um leiaute aplicável.
```
