# 06 — Aba IBS/CBS (Reforma Tributária do Consumo)

Status: **implementado**. O levantamento abaixo foi validado e virou código em `ibs-cbs-engine.js`, na aba IBS/CBS do `index.html` e nos leitores de `app.js`.

Objetivo: criar uma aba própria para IBS/CBS/IS ao lado de "Impostos", mais um bloco
dedicado no relatório final, cobrindo o que a NF-e/NFC-e e a NFS-e passam a exigir
na emissão a partir de 2027 (e já aceitam/exigem no período de teste 2026).

## 1. Fontes do levantamento

| Fonte | O que foi extraído |
| --- | --- |
| NT 2025.002-RTC **v1.51** (jul/2026) — NF-e/NFC-e | Leiaute completo dos grupos UB (item), VB, VC e W03 (totais) e as regras de validação |
| NT SE/CGNFS-e nº **005** (layout RTC) — NFS-e nacional | Grupo `IBSCBS` na DPS e os grupos calculados em `infNFSe/IBSCBS` |
| Informe Técnico 2025.002 — Tabelas de CST e cClassTrib | Lista de CST do IBS/CBS e indicadores (`ind_g*`) |

Atenção: a NT da NF-e está em v1.51, mas o Informe Técnico das tabelas já circula em
v1.71. **A tabela de CST/cClassTrib muda com frequência** — a conclusão do levantamento é
que ela não deve ser "chumbada" no código como as tabelas de ICMS; ver item 6.

## 2. O que muda no eixo temporal (define o que a ferramenta precisa conferir)

| Período | IBS | CBS | Observações |
| --- | --- | --- | --- |
| 2026 | 0,1% na UF, 0% no município | 0,9% | Ano de teste; valores compensáveis. `pCBS = 0,9` é regra de rejeição (UB56-10) |
| 2027–2028 | 0,05% UF + 0,05% Mun | alíquota de referência cheia | PIS/COFINS extintos; IS entra em vigor; IBS ainda simbólico |
| 2029–2032 | transição crescente | cheia | ICMS/ISS decrescentes — a nota carrega **os dois sistemas** |
| 2033+ | cheia | cheia | ICMS/ISS/IPI extintos |

Consequência prática para o leitor: **de 2027 a 2032 o XML tem ICMS e IBS/CBS ao mesmo
tempo**, e os dois totais convivem (`ICMSTot/vNF` x `total/vNFTot`). A aba nova não
substitui a aba Impostos; ela roda em paralelo.

## 3. Grupos novos na NF-e / NFC-e (NT 2025.002 v1.51)

### 3.1 Cabeçalho — `ide` (grupo B) e novos grupos BB/BC

| Tag | Caminho | Por que importa na leitura |
| --- | --- | --- |
| `cMunFGIBS` | `ide` | Município de **consumo** (fato gerador do IBS), diferente de `cMunFG` do ICMS |
| `finNFe` = 5 / 6 | `ide` | Nota de crédito / nota de débito (novas finalidades) |
| `tpNFDebito` / `tpNFCredito` | `ide` | Motivo do ajuste (8 e 6 opções) |
| `indFinal`, `indPres`, `indIntermed` | `ide` | Já existiam, mas passam a ser obrigatórios/decisivos para o IBS |
| `cIndOp` | `ide` | Código indicador do local da operação de fornecimento (6 posições) |
| `gCompraGov` → `tpEnteGov`, `pRedutor`, `tpOperGov`, `refDFeAnt` | `ide` (grupo BB) | Compra governamental: `pRedutor` reduz a alíquota efetiva |
| `gPagAntecipado` → `refNFe` | `ide` (grupo BC) | Notas de antecipação de pagamento abatidas |
| `ISUFEmit` | `emit` | Inscrição Suframa do emitente (alíquota zero CBS, ZFM/ALC) |
| `tpCredPresIBSZFM`, `indBemMovelUsado` | `prod` | Classificação ZFM e bem móvel usado |

### 3.2 Item — grupo UB, dentro de `det/imposto`

```
det/imposto/
├── IS                         (UB01)  Imposto Seletivo
│   ├── CSTIS                  (UB02)  3 dig
│   ├── cClassTribIS           (UB03)  6 dig
│   ├── vBCIS                  (UB05)
│   ├── pIS                    (UB06)  alíquota ad valorem
│   ├── adRemIS                (UB07)  alíquota específica por unidade
│   ├── uTrib / qTrib          (UB09/UB10)
│   └── vIS                    (UB11)
└── IBSCBS                     (UB12)
    ├── CST                    (UB13)  3 dig — tabela CST IBS/CBS
    ├── cClassTrib             (UB14)  6 dig — tabela cClassTrib
    ├── indDoacao              (UB14a) "1" quando doação
    ├── gIBSCBS                (UB15)  ──┐ escolha
    │   ├── vBC                (UB17)    │  base única de IBS e CBS
    │   ├── gIBSUF             (UB18)    │
    │   │   ├── pIBSUF         (UB18)
    │   │   ├── gDif      → pDif, vDif                 (UB21-23)
    │   │   ├── gDevTrib  → pDevTrib, vDevTrib         (UB24-25)  "cashback"
    │   │   ├── gRed      → pRedAliq, pAliqEfet        (UB26-28)
    │   │   └── vIBSUF         (UB36)
    │   ├── gIBSMun            (UB37)  mesma estrutura → vIBSMun (UB54a)
    │   ├── vIBS                       soma vIBSUF + vIBSMun
    │   ├── gCBS               (UB55)
    │   │   ├── pCBS           (UB56)
    │   │   ├── gDif / gDevTrib / gRed (UB59-66)
    │   │   ├── gALCZFMCBS → tpALCZFMCBS, nProcSuframa,
    │   │   │                pAliqEfetRegCBS, vTribRegCBS (UB66a-e)
    │   │   └── vCBS           (UB68)
    │   ├── gTribRegular       (UB68/69)  "quanto seria sem o benefício"
    │   │   ├── CSTReg, cClassTribReg                  (UB69-70)
    │   │   ├── pAliqEfetRegIBSUF, vTribRegIBSUF       (UB71-72)
    │   │   ├── pAliqEfetRegIBSMun, vTribRegIBSMun     (UB72a-b)
    │   │   └── pAliqEfetRegCBS, vTribRegCBS           (UB72c-d)
    │   └── gTribCompraGov     (UB82a)
    │       └── pAliqIBSUF, vTribIBSUF, pAliqIBSMun,
    │           vTribIBSMun, pAliqCBS, vTribCBS        (UB82b-g)
    ├── gIBSCBSMono            (UB84)  ──┘ alternativa a gIBSCBS (CST 620)
    │   ├── gIBSMonoAdRem   → gMonoPadrao (qBCMono, adRemIBS, vIBSMono),
    │   │                     gMonoReten, gMonoRet, gpBioDiferenca
    │   ├── gIBSMonoAdValorem → gMonoPadrao (vBCMono, pAliqMonoUF,
    │   │                     vIBSMonoUF, pAliqMonoMun, vIBSMonoMun, vIBSMono), ...
    │   ├── gCBSMonoAdRem / gCBSMonoAdValorem (espelho da CBS)
    │   └── vTotIBSMonoItem, vTotCBSMonoItem           (UB104/105b)
    ├── gTransfCred      → vIBS, vCBS                  (UB106-108)
    ├── gAjusteCompet    → competApur, vIBS, vCBS      (UB112-115)
    ├── gEstornoCred     → vIBSEstCred, vCBSEstCred    (UB116-118)
    └── gCredPresOper          (UB119)
        ├── vBCCredPres, cCredPres                     (UB121-122)
        ├── gIBSCredPres → pCredPres, vCredPres,
        │                  vCredPresCondSus            (UB123-126)
        ├── gCBSCredPres → pCredPres, vCredPres,
        │                  vCredPresCondSus            (UB127-130)
        └── gCredPresIBSZFM → competApur,
                 tpCredPresIBSZFM, vCredPresIBSZFM     (UB131-134)
```

Observação importante: o leiaute prevê **duas redações do grupo monofásico** na mesma NT
(uma com `adRem*` direto sob `gIBSCBSMono` e outra com `gIBSMonoAdRem`/`gIBSMonoAdValorem`).
O parser deve ser tolerante e procurar por `localName`, como já faz hoje.

### 3.3 Item — grupos VB e VC, dentro de `det`

| Tag | Caminho | Significado |
| --- | --- | --- |
| `vItem` | `det/vItem` (VB01) | Valor total do item **já com IBS/CBS/IS por fora** |
| `DFeReferenciado` → `chaveAcesso`, `nItem` | `det` (VC01-03) | Referência item a item de outro DF-e |

### 3.4 Totais — grupo W03, dentro de `total`

```
total/
├── ISTot          (W31) → vIS                                   (W33)
├── IBSCBSTot      (W34)
│   ├── vBCIBSCBS  (W35)
│   ├── gIBS       (W36)
│   │   ├── gIBSUF  (W37) → vDif (W38), vDevTrib (W39), vIBSUF (W41)
│   │   ├── gIBSMun (W42) → vDif (W43), vDevTrib (W44), vIBSMun (W46)
│   │   ├── vIBS            (W47)
│   │   ├── vCredPres       (W48)
│   │   └── vCredPresCondSus(W49)
│   ├── gCBS       (W50) → vDif (W53), vDevTrib (W54), vCBS (W56),
│   │                      vCredPres (W56a), vCredPresCondSus (W56b)
│   ├── gMono      (W57) → vIBSMono, vCBSMono, vIBSMonoReten,
│   │                      vCBSMonoReten, vIBSMonoRet, vCBSMonoRet
│   └── gEstornoCred (W59e) → vIBSEstCred, vCBSEstCred
└── vNFTot         (W60)  total geral do DF-e com IBS/CBS/IS
```

## 4. NFS-e nacional (NT SE/CGNFS-e nº 005)

Estrutura diferente da NF-e — vale a pena registrar porque o leitor já trata NFS-e.

**Declarado pelo emitente, na DPS** — `NFSe/infNFSe/DPS/infDPS/IBSCBS/`:

- cabeçalho do grupo: `finNFSe`, `indFinal`, `cIndOp`, `tpOper`, `tpEnteGov`,
  `indDoacao`, `indDest`, `gRefNFSe/refNFSe`;
- `dest/…` (CNPJ/CPF/NIF/`cNaoNIF`, `xNome`, `end/endNac|endExt`) e `imovel/…`
  (`inscImobFisc`, `cCIB`) — o destinatário do IBS pode ser diferente do tomador;
- deduções: `valores/gDedRedIBSCBS/` → `tpDedRedIBSCBS`, `xTpDedRedIBSCBS`, `vlrDedRedIBSCBS`;
- tributação: `valores/trib/gIBSCBS/` → `CST`, `cClassTrib`, `cCredPres`,
  `gTribRegular/{CSTReg, cClassTribReg}`, `gDif/{pDifUF, pDifMun, pDifCBS}`,
  `gEstornoCred/{vIBSEstCred, vCBSEstCred}`, `gPagAntecipado/refNFSe`.

**Calculado pela Sefin Nacional, fora da DPS** — `NFSe/infNFSe/IBSCBS/`:

- `valores/` → `vBC`, `vCalcReeRepRes`, `vCalcDedRedIBSCBS`,
  `uf/{pIBSUF, pRedAliqUF, pAliqEfetUF}`, `mun/{pIBSMun, pRedAliqMun, pAliqEfetMun}`,
  `fed/{pCBS, pRedAliqCBS, pAliqEfetCBS}`;
- `totCIBS/` → `vTotNF`, `gTribRegular/{pAliqEfeRegIBSUF, vTribRegIBSUF, …}`,
  `gTribCompraGov/{pIBSUF, vIBSUF, pIBSMun, vIBSMun, pCBS, vCBS}`,
  `gIBS/{vIBSTot, gIBSCredPres/{pCredPresIBS, vCredPresIBS},
  gIBSUFTot/{vDifUF, vIBSUF}, gIBSMunTot/{vDifMun, vIBSMun}}`,
  `gCBS/{gCBSCredPres/{pCredPresCBS, vCredPresCBS}, vDifCBS, vCBS}`.

Fórmulas declaradas na NT da NFS-e:

```
vBC = vServ - descIncond - vCalcReeRepRes - vCalcDedRedIBSCBS - vISSQN - vPIS - vCOFINS   (até 2026)
vBC = vServ - descIncond - vCalcReeRepRes - vCalcDedRedIBSCBS - vISSQN                    (até 2032)
pAliqEfetUF = pIBSUF x (1 - pRedAliqUF) x (1 - pRedutor)
vIBSTot = vIBSUF + vIBSMun
vTotNF  = vLiq                              (2026)
vTotNF  = vLiq + vCBS + vIBSTot             (a partir de 2027)
```

## 5. Conferências matemáticas que a ferramenta passa a fazer

Todas vêm literalmente das regras de validação da NT 2025.002 — são conferências
determinísticas, no mesmo espírito do que o app já faz em "Totais".

| # | Regra (RV) | Conferência |
| --- | --- | --- |
| 1 | UB28-10 | `pAliqEfet = pIBSUF x (1 - pRedAliq/100)`, e `x (1 - pRedutor/100)` em compra governamental; 4 casas |
| 2 | UB36-10 | `vIBSUF = vBC x pIBSUF/100 - vDif - vDevTrib` (usa `pAliqEfet` quando há `gRed`) |
| 3 | UB47/UB54a-10 | idem para o município; `vIBS = vIBSUF + vIBSMun`, menos `vCredPres` quando `indDeduzCredPres = 1` |
| 4 | UB68-… | `vCBS = vBC x pCBS/100 - vDif - vDevTrib` |
| 5 | UB18-10 | `pIBSUF` = 0,05% em 2027/2028 e 0,1% (total) em 2025/2026 — exceto `ind_gTribRegular = 1`, onde é zero |
| 6 | UB56-10 | `pCBS` = 0,9% em 2025/2026 |
| 7 | W35-10 | `vBCIBSCBS` = soma dos `gIBSCBS/vBC` dos itens |
| 8 | W41/W46/W47-10 | totais de `vIBSUF`, `vIBSMun` e `vIBS` = soma dos itens |
| 9 | W56-10 | `vCBS` total = soma dos itens |
| 10 | W33-10 | `vIS` total = soma de `det/imposto/IS/vIS` |
| 11 | W34-10/20 | `IBSCBSTot` presente ⇔ pelo menos um item com `IBSCBS` |
| 12 | W31-10/20 | `ISTot` presente ⇔ pelo menos um item com `IS` |
| 13 | W60-10 | `vNFTot` = soma dos `det/vItem` |
| 14 | UB68-10/11 | `gTribRegular` obrigatório ou vedado conforme `ind_gTribRegular` do cClassTrib |
| 15 | UB13/UB14 | par CST x cClassTrib precisa existir e estar vigente (`dIniVig`/`dFimVig`) |

Severidades sugeridas, seguindo o padrão já adotado no app:

- **erro**: grupo obrigatório ausente, par CST/cClassTrib inexistente, total divergente da
  soma dos itens (são rejeições da SEFAZ);
- **alerta**: divergência de até 1 centavo por item (arredondamento), alíquota fora da
  tabela de vigência, `gTribRegular` faltando quando o indicador exige;
- **informativo**: benefício identificado (CST ≠ 000) com o valor que seria devido na
  tributação regular — comparação `vIBS+vCBS` x `vTribReg*`, que é exatamente a informação
  que o fiscal e o contador querem ver.

## 6. Decisão sobre a tabela CST / cClassTrib

Os CST do IBS/CBS são 3 dígitos; o `cClassTrib` é 6 dígitos cujos 3 primeiros repetem o CST.
A lista de CST é estável e pequena, mas o `cClassTrib` já passou de 15 versões em 18 meses
e as fontes públicas divergem entre si (a mesma classificação aparece sob CST 220 em uma e
sob 221 em outra).

Proposta:

1. embutir no app **só a tabela de CST (3 dígitos)** com a descrição e o grupo esperado;
2. tratar `cClassTrib` como código livre de 6 dígitos, validando apenas formato e a
   coerência dos 3 primeiros dígitos com o CST — sem afirmar que o código "não existe";
3. deixar os indicadores (`ind_gDif`, `ind_gRed`, `ind_gTribRegular`, `ind_gCredPresOper`,
   `ind_gEstornoCred`, `indDeduzCredPres`, `ind_gIBSCBSMono`, `ind_gTribCompraGov`,
   `ind_gCredPresIBSZFM`) em um arquivo de tabela versionado e datado — igual ao que já foi
   feito para a vigência do cBenef de SP (ver `04-vigencia-cbenef-sp.md`);
4. quando a tabela local for mais antiga que a emissão da nota, emitir **informativo**, não erro.

CST do IBS/CBS (3 dígitos) consolidados das fontes:

| CST | Descrição | Grupo esperado |
| --- | --- | --- |
| 000 | Tributação integral | `gIBSCBS` |
| 010 | Tributação com alíquotas uniformes | `gIBSCBS` |
| 011 | Tributação com alíquotas uniformes reduzidas | `gIBSCBS` + `gRed` |
| 200 | Alíquota zero ou reduzida | `gIBSCBS` + `gRed` |
| 210 | Alíquota reduzida com redutor de base de cálculo | `gIBSCBS` + `gRed` |
| 220 | Alíquota fixa | `gIBSCBS` |
| 221 | Alíquota fixa proporcional | `gIBSCBS` |
| 222 | Redução de base de cálculo | `gIBSCBS` |
| 400 | Isenção | `gIBSCBS` (valores zerados) |
| 410 | Imunidade e não incidência | `gIBSCBS` (valores zerados) |
| 510 | Diferimento | `gIBSCBS` + `gDif` |
| 515 | Diferimento com redução de alíquota | `gIBSCBS` + `gDif` + `gRed` |
| 550 | Suspensão | `gIBSCBS` |
| 620 | Tributação monofásica | `gIBSCBSMono` |
| 800 | Transferência de crédito | `gTransfCred` |
| 810 | Ajustes / crédito presumido de IBS na ZFM | `gCredPresIBSZFM` |
| 811 | Ajustes | `gAjusteCompet` / `gEstornoCred` |
| 820 | Tributação em declaração de regime específico | `gIBSCBS` |
| 830 | Exclusão de base de cálculo | `gIBSCBS` |

Os CST 210, 222, 515, 811 e 830 aparecem em parte das fontes apenas — **conferir contra o
Informe Técnico vigente no Portal Nacional da NF-e antes de implementar**.

## 7. Interface proposta

### 7.1 Nova aba "IBS/CBS", entre "Impostos" e "Itens"

Quatro blocos, na ordem:

1. **Painel de regime** — ano-base da emissão, alíquotas aplicadas (`pIBSUF`, `pIBSMun`,
   `pCBS`), `cMunFGIBS`, `indFinal`/`indPres`/`cIndOp`, `finNFe` quando é nota de crédito
   ou débito, e um aviso quando a nota é de um ano em que ICMS e IBS/CBS coexistem.
2. **Cards de totais** — `vBCIBSCBS`, `vIBSUF`, `vIBSMun`, `vIBS`, `vCBS`, `vIS`,
   `vCredPres`, `vNFTot`, cada um com informado x calculado x diferença (reaproveita o
   componente `metrics-grid`/`check-list` que já existe).
3. **Tabela por CST/cClassTrib** — agrupamento igual ao da aba Impostos, com colunas
   CST, cClassTrib, alíquota efetiva, base, vIBS, vCBS, itens. Linhas com benefício
   recebem o par "tributação regular" ao lado, para leitura imediata do valor renunciado.
4. **Memória de cálculo por item** — no mesmo formato da memória de ICMS-ST que já existe
   (`fiscal-memory`), mostrando: base, alíquota nominal, redução, alíquota efetiva,
   diferimento, devolução, valor apurado, e o status da reprodução do cálculo
   (reproduzido / arredondamento / divergente).

### 7.2 Itens (aba existente)

Acrescentar nos pills do item: `CST-IBS`, `cClassTrib`, e `IS` quando houver. Na área
técnica, `vBC`, `pAliqEfet`, `vIBS`, `vCBS`, `vItem`.

### 7.3 Totais (aba existente)

Acrescentar `vNFTot` e a conferência `vNFTot = Σ vItem`, separando visualmente o total
do sistema antigo (`ICMSTot/vNF`) do total novo.

### 7.4 Filtros

- novo valor no filtro de imposto: `IBS`, `CBS`, `IS`;
- novos status no filtro de inconsistência: "Com IBS/CBS", "Com benefício",
  "Com monofasia", "Com crédito presumido".

### 7.5 Relatório final

Novo bloco, depois de "Impostos":

```
IBS / CBS / IS:
- Regime: emissao 2027 | pIBSUF 0,0500% | pIBSMun 0,0500% | pCBS 8,8000%
- Base IBS/CBS: R$ 1.940,00
- IBS UF: R$ 0,82 | IBS Mun: R$ 0,82 | IBS total: R$ 1,64
- CBS: R$ 144,32 | IS: R$ 40,00
- Credito presumido: R$ 0,00 | Em condicao suspensiva: R$ 0,00
- Total do DF-e com IBS/CBS/IS (vNFTot): R$ 2.085,96

Conferencias IBS/CBS:
- vBCIBSCBS: OK | informado R$ 1.940,00 | calculado R$ 1.940,00 | dif R$ 0,00
- ...

Por CST:
- CST 000 / 000001: base R$ 1.000,00 | IBS R$ 1,00 | CBS R$ 88,00 | 1 item
- CST 200 / 200034: base R$ 500,00 | IBS R$ 0,20 | CBS R$ 17,60 | 1 item
  (tributacao regular: IBS R$ 0,50 | CBS R$ 44,00 | renuncia R$ 26,70)
```

## 8. Onde isto virou código

| Arquivo | Papel |
| --- | --- |
| `ibs-cbs-engine.js` | Tabela de CST, alíquotas por ano, memória de cálculo, agrupamento, conferências do grupo W03 e ocorrências. Sem DOM: recebe valores já extraídos, como texto, para preservar a precisão informada |
| `app.js` | Leitura dos grupos UB, VB e W03 (NF-e) e do grupo `IBSCBS` da DPS e de `infNFSe/IBSCBS` (NFS-e), renderização da aba e bloco do relatório |
| `index.html` / `styles.css` | Aba "IBS/CBS" entre Impostos e Itens, com os quatro blocos do item 7.1 |
| `tests/ibs-cbs-engine.test.js` | 25 testes do motor |
| `docs/exemplos/nfe-55-ibs-cbs-2027.xml` | NF-e de exemplo usada para validar o desenho e conferida à mão |

## 9. Decisões tomadas na implementação

1. **Alíquota de referência da CBS** — não há constante no código. Para 2025/2026 o
   motor confere `pCBS = 0,9%` e `pIBSUF = 0,1%` / `pIBSMun = 0%`; para 2027/2028,
   `0,05%` em cada esfera do IBS, e a CBS fica sem conferência de percentual porque a
   alíquota de referência não está publicada. De 2029 em diante o motor não afirma nada
   sobre os percentuais e apenas reproduz o cálculo com o que o XML informa.
2. **Tabela cClassTrib** — só o formato (6 dígitos) e a coerência dos 3 primeiros dígitos
   com o CST. Um código desconhecido nunca é tratado como inexistente.
3. **NFS-e** — implementada junto, mapeando a DPS e `infNFSe/IBSCBS` para o mesmo modelo
   da NF-e. Como a NT ainda está em produção restrita, a leitura é tolerante e não emite
   erro por grupo ausente.
4. **Monofasia (CST 620)** — as duas redações do grupo são lidas. Na monofasia o leitor
   soma o que o XML declara e não tenta recompor o cálculo, porque o tributo vem por
   unidade de medida.

## 10. O que ficou de fora

- Conferência do par CST x cClassTrib contra a tabela oficial (item 6: decisão de projeto).
- Os indicadores `ind_g*` do cClassTrib, que decidem obrigatoriedade de `gDif`, `gRed`,
  `gTribRegular`, `gCredPresOper` e `gEstornoCred`. Sem eles o leitor sinaliza o que
  consegue inferir (por exemplo, `gTribRegular` com alíquotas não zeradas) e não
  afirma obrigatoriedade.
- Recomposição do cálculo monofásico e dos grupos `gTransfCred`, `gAjusteCompet` e
  `gCredPresIBSZFM`: são lidos e exibidos, mas não reconferidos.
