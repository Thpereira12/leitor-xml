# Vigência do cBenef de São Paulo pela data da nota

## Contexto

O leitor usa `new Date()` para decidir se `SEM CBENEF` está desativado. Ao testar duas notas paulistas, uma emitida em 30/06/2026 e outra em 01/07/2026, ambas receberam o mesmo erro. Assim, reanalisar a mesma nota em dias diferentes pode mudar o diagnóstico. A SEFAZ-SP registra a desativação em 01/07/2026 no histórico da versão `20260626`. [Validação atual](../../app.js#L694) · [Histórico oficial da SEFAZ-SP](https://portal.fazenda.sp.gov.br/servicos/nfe/Paginas/cBenef.aspx)

## Comportamento proposto

- Usar a data civil de emissão declarada em `ide/dhEmi`, com o fallback existente para `ide/dEmi`. Validar a data antes da comparação e preservar a data escrita no documento quando houver horário e fuso. O leitor já extrai esses campos em `invoice.issuedAt`. [Leitura da NF-e](../../app.js#L225)
- Aplicar a desativação a emitentes de SP a partir de 01/07/2026, inclusive. A condição temporal hoje está fora do teste de UF. Usar a identificação de UF existente e registrar a versão que introduziu a regra, a data de corte e a fonte.
- Se a data estiver ausente ou inválida em uma nota paulista com `SEM CBENEF`, informar **Vigência não verificada** e apontar `dhEmi` ou `dEmi` como a informação necessária.
- Rotular o teste de formato `SP` seguido de seis dígitos como conferência de formato. A confirmação de existência, enquadramento e vigência de cada código exigiria a tabela completa e seus históricos, o que é uma decisão separada desta correção.

O benefício é tornar a análise de documentos históricos reproduzível. Para resolver o caso observado, basta consolidar a regra temporal em um ponto e usar os campos de emissão que já estão disponíveis.

## Como aceitar a mudança

1. Para emitente de SP e `SEM CBENEF`, 30/06/2026 deve ficar livre do erro de desativação. Em 01/07/2026 e depois, o erro deve indicar a data de corte. O caso anterior ao corte cobre apenas essa regra.
2. Repetir com `dEmi` sem horário e com `dhEmi=2026-06-30T23:30:00-03:00`. Ambos devem usar 30/06, ainda que o segundo instante corresponda a 01/07 em UTC.
3. Com data ausente ou impossível, mostrar **Vigência não verificada** para o caso aplicável. Com emitente de outra UF, deixar de aplicar a desativação paulista.
4. Executar as mesmas verificações com datas diferentes no ambiente de teste. O resultado de cada XML deve ser idêntico.

## Prompt para colar

```text
Corrija a regra de desativação de SEM CBENEF no Leitor XML. Use a data civil de emissão do documento, com dhEmi e, quando ausente, dEmi. Preserve a data escrita no XML, inclusive perto da meia-noite com fuso. Aplique a desativação apenas a emitentes de SP, com corte inclusivo em 01/07/2026, conforme o histórico da tabela SEFAZ-SP versão 20260626. Mostre Vigência não verificada quando a data estiver ausente ou inválida e identifique a regra, a data de corte e a fonte na mensagem aplicável. Harmonize os pontos do código que consultam a vigência e apresente a checagem de formato como tal.

Valide nota paulista em 30/06 e 01/07, data sem horário, horário perto da meia-noite, data ausente ou inválida e emitente de outra UF. Confira que a análise do mesmo XML produz o mesmo resultado quando muda a data do computador.
```
