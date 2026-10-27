# Entorn de desenvolupament

## Skills oficials verificades

### OpenCode

La skill integrada `opencode`, ja disponible en aquesta sessió, guia l’ús de les
API V2 i apunta a la documentació oficial de plugins. No l’hem duplicat en local.

Al repositori oficial també hi ha
[`opencode-dev`](https://github.com/anomalyco/opencode/blob/dev/.opencode/skills/opencode-dev/SKILL.md)
i [`tui-tests`](https://github.com/anomalyco/opencode/blob/dev/.opencode/skills/tui-tests/SKILL.md).
Estan orientades al desenvolupament del monorepo d’OpenCode i fan referència a
fixtures i carpetes internes que aquí no existeixen. Les hem revisat, però no
instal·lat com si fossin instruccions d’aquest projecte.

### OpenTUI

La skill **oficial** d’OpenTUI està anunciada al
[repositori d’Anomaly](https://github.com/anomalyco/opentui#ai-agent-skill) i a la
[documentació](https://opentui.com/docs#give-an-agent-the-docs).

Instal·lada només en aquest projecte amb:

```sh
npx --yes skills@1.7.4 add https://opentui.com --skill opentui --agent opencode --yes --copy
```

Fitxers a `.agents/skills/opentui/`, reconeguts per OpenCode, i procedència/digest
a `skills-lock.json`. Inclou les referències de la versió estable **0.7.0**.
És la skill oficial del projecte, no la col·lecció comunitària `msmps/opentui-skill`.

Revisar l’actualització abans d’executar-la: la font estable pot avançar de versió.
No modificar manualment els documents descarregats com si fossin codi propi.

## Versions de referència

Verificades el 27 d’octubre de 2026:

| Component | Versió | Àmbit |
| --- | --- | --- |
| OpenCode | 2.2.0 | Instal·lació existent, sense modificar |
| Node.js | 22.22.0 | Existent; bootstrap amb npm |
| Bun | 1.4.4 | Dependència local de desenvolupament |
| `@opencode/plugin` i `@opencode/theme` | 2.2.0 | SDK/types locals compatibles amb el host |
| `@opentui/core` i `@opentui/solid` | 0.7.0 | Coincideixen amb els peers del SDK |
| `solid-js` | 1.9.12 | Versió exacta requerida per la documentació OpenTUI |
| TypeScript | 7.0.2 | Comprovació estàtica local |

OpenTUI 0.7.0 requereix Bun >=1.3.14 o Node >=26.4 amb FFI. No executem el
renderer amb el Node 22 existent ni el substituïm: utilitzem Bun local.
No cal instal·lar Zig, perquè utilitzem els paquets natius precompilats.

## Instal·lació reproduïble

Després de clonar o copiar el projecte, des de l’arrel:

```sh
npm exec --yes --package=bun@1.4.4 -- bun install --frozen-lockfile
```

El binari queda a `node_modules/.bin/bun`. Els scripts npm el troben sense afegir
res al PATH global. `package.json` fixa les dependències directes i `bun.lock`
fixa les transitives. Només es confia explícitament en l’script d’instal·lació de
`bun`; revisar qualsevol nou script de dependència abans d’autoritzar-lo.

## Comandes

```sh
npm run typecheck
npm test
npm run build
npm run verify:build
npm run check
npm run dev
npm run smoke
```

- `typecheck`: comprova codi, scripts, proves i preview amb TypeScript estricte.
- `test`: proves pures, adaptadors amb HTTP simulat i renderitzat natiu en memòria amb mides explícites i neteja. Sense accés a configuració real ni xarxa.
- `build`: transforma Solid TSX i genera `dist/tui.js`, amb els paquets del host
  externs. No duplica el runtime d’OpenTUI ni Solid dins del bundle.
- `verify:build`: resol i importa el bundle amb el loader oficial d’OpenCode, verifica registre del slot/comanda i cleanup amb un host simulat; no fa peticions.
- `check`: executa comprovació de tipus, proves, build i `verify:build`.
- `dev`: obre una preview independent; sortir amb Ctrl+C. No connecta al servidor
  d’OpenCode, no envia prompts i no modifica cap sessió.
- `smoke`: prova explícita de lectura amb el servei local 2.2.0 existent. Usa `Service.discover`, no `ensure`: no inicia ni reinicia serveis. Mostra només comptadors i avisos, no cossos de configuració o missatges. `npm run smoke -- <sessionID>` afegeix mètriques de la sessió indicada. No forma part de tests/check.

**Important:** `bunfig.toml` configura el preload de Solid tant globalment com a
`[test]`. Sense el segon, els tests estàtics poden passar però `For`/`Show` resolen
el runtime servidor de Solid i fallen o no reaccionen correctament.

## Estructura

```text
.agents/skills/opentui/   Skill oficial i referències de la versió estable
src/tui.tsx              Entrada del plugin TUI
src/host.tsx             Recursos reactius, diàlegs i adaptació al host
src/data.ts              Lectures SDK/CLI, cancel·lació i previsualització
src/inventory.ts         Projecció de recursos sense exposar configuració privada
src/provenance.ts        Classificació per fonts i rutes
src/metrics.ts           Consum per torn, context estimat i caché
src/model.ts             Model de dades i filtratge de presentació
src/components/          Components de presentació
scripts/build.ts         Build Solid amb Bun
scripts/verify-build.ts  Comprovació del paquet amb el loader oficial
scripts/smoke.ts         Diagnòstic explícit de lectura contra servei existent
test/                    Proves pures, adaptadors, lifecycle i renderitzat
dev/preview.tsx          Preview independent
dist/                    Resultat generat, ignorat
```

El plugin implementa l’inventari i les mètriques descrites a la secció d’ús del
README. La preview utilitza únicament fixtures sintètiques identificades com a demo.

### Verificació

- `npm run check`: tipus, proves pures/de dades/de renderitzat i build. Les proves
  cobreixen 24 i 44 columnes, clics, plegat, files limitades amb accés a la llista, comptadors
  de caché, compactació, fonts mixtes i cancel·lació/cleanup en canviar sessió.
- Verificació de la versió 0.1.0 simplificada: **56 tests** superats; `--rerun-each 3` també
  supera **168 execucions**. `verify:build` confirma resolució de `./tui`, registre
  del slot/comanda i cleanup del bundle amb el loader oficial.
- Reinstal·lació amb `--frozen-lockfile`: completada sense canvis.
- `npm pack --dry-run --json`: només inclou README, manifest i artefactes de
  `dist/`; no empaqueta dependències, skills ni configuració privada.
- Bundle inspeccionat: manté els imports del host externs; no incorpora un altre
  runtime de renderitzat.
- Preview executada en PTY: renderitzat de l’inspector amb dades demo i sortida amb Ctrl+C verificats.
- La demo inclou 2 MCPs, 6 skills, 92 plugins i 2 instruccions com a dades d’entrada. Els integrats es filtren de totes les seccions i selectors, de manera que no són visibles ni ocupen comptadors. Les proves verifiquen una fila per recurs, estat a la dreta, negreta, punts de color, etiqueta «Carregada» i ocultació d’integrats (també carregats o amb error).
- El resum i el diàleg de mètriques ara són exclusivament de caché. `loadSession` ja no consulta l’API de models per obtenir límits de context que no es mostren.
- Diagnòstic SDK contra el servei real: inventari amb fonts globals/projecte/integrades i mètriques de sessió recuperats correctament.

## Prova visual dins d’OpenCode: encara pendent de completar

No s’ha editat `cli.json` ni `opencode.json(c)` per carregar aquest plugin.
La preview i les proves de renderitzat **no** equivalen a provar-lo dins del host.
Una prova automatitzada en PTY amb configuració inline temporal ha excedit el
temps límit i no confirma el renderitzat dins del host. El loader oficial i el
lifecycle del bundle sí es comproven separadament amb un context simulat.
Cal completar manualment la prova temporal descrita al README: versió 2.2.0,
recàrrega/desactivació, diàlegs, barra lateral i convivència amb altres plugins.
La part TUI s’exporta a `./tui`; no hi ha part servidor artificial.

Referències:

- https://opencode.ai/v2/docs/build/plugins
- https://opencode.ai/v2/docs/build/plugins/cli
- https://opencode.ai/v2/docs/cli/plugins
- https://opentui.com/docs/bindings/solid
- https://opentui.com/docs/core-concepts/testing
- https://opentui.com/docs/getting-started/runtime-support
