# Extensao Leitor XML Fiscal para Firefox

Esta pasta contem a variante do Firefox. A pasta `extension` continua sendo a variante para Chrome, Brave e outros navegadores Chromium.

## Testar temporariamente

1. Abra `about:debugging` no Firefox.
2. Clique em `Este Firefox`.
3. Clique em `Carregar extensao temporaria`.
4. Selecione o arquivo `manifest.json` desta pasta.

A instalacao temporaria e removida quando o Firefox e fechado.

## Gerar o pacote XPI

O pacote `leitor-xml-firefox.xpi` nao e versionado: ele e gerado a partir desta pasta quando necessario.

No PowerShell, na raiz do projeto:

```powershell
Compress-Archive -Path extension-firefox\* -DestinationPath leitor-xml-firefox.zip -Force; Move-Item leitor-xml-firefox.zip leitor-xml-firefox.xpi -Force
```

O importante e que `manifest.json` fique na raiz do pacote, e nao dentro de uma subpasta.

## Instalar permanentemente

O Firefox estavel exige que extensoes sejam assinadas pela Mozilla.

1. Gere o pacote `leitor-xml-firefox.xpi` conforme a secao anterior.
2. Envie o pacote ao portal addons.mozilla.org.
3. Escolha distribuicao publica ou distribuicao propria.
4. Baixe o arquivo XPI assinado pela Mozilla.
5. Abra o XPI assinado no Firefox e confirme a instalacao.

## Privacidade

O XML e lido localmente e inserido na pagina do Leitor XML aberta no navegador. O codigo desta extensao nao possui telemetria, armazenamento ou chamadas de rede proprias.

O site utilizado e:

```text
https://leitor-xml-seven.vercel.app/
```

Se o dominio mudar, atualize `LEITOR_URL` em `background.js` e `host_permissions` em `manifest.json`.
