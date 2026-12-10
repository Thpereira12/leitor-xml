# Protótipos de interface

Estudos da nova interface do Leitor Fiscal. **São protótipos com dados fictícios**: não leem XML de verdade (exceto o cabeçalho do XML colado no conceito 3 completo) e não substituem o `index.html`.

| Arquivo | Ideia |
|---|---|
| `conceito-1-triagem.html` | Veredito primeiro e fila de atenção com gaveta de detalhe |
| `conceito-2-raio-x.html` | Matriz itens × tributos com inspetor |
| `conceito-3-central-de-lote.html` | Mapa de cenários e ficha com a composição da base |
| **`conceito-3-completo.html`** | **Direção escolhida**: as 14 telas (nota e lote) no visual do conceito 3 |

## Conceito 3 completo

- **Menu lateral** que recolhe ao rolar para baixo e volta ao subir. Pode ser fechado no botão `☰` (barra de contexto) ou `‹` (topo do menu), e fixado com o alfinete. No celular, vira uma barra no topo.
- **Várias notas em abas**, com ponto de situação por aba.
- **Abrir XML**: painel para colar ou escolher arquivos. Um `Ctrl+V` com o XML copiado em qualquer lugar abre uma nova aba.
- **Busca rápida** `Ctrl+K` em telas, itens, NCM, CFOP, cenários e regras.
- **Relatório da nota** no mesmo formato do relatório de lote (um lote de 1 documento), para usar a mesma skill de análise.
- O endereço funciona como link direto: `conceito-3-completo.html#nota-xml`, `#lote-cenarios` etc.

Na Vercel: `https://leitor-xml-seven.vercel.app/docs/prototipos/conceito-3-completo.html`

## Editar o conceito 3 completo

As partes ficam em `fonte/` (estrutura, estilos, telas da nota, telas do lote, abas e dados de exemplo). Depois de editar, gere o arquivo único:

```bash
python docs/prototipos/fonte/build-app.py
```

## Próximo passo

Ligar esta interface ao `xml-analyzer.js` e ao `batch-analyzer.js`, em etapas com PR: estrutura e telas da nota, depois matriz e XML, depois lote.
