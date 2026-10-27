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
npm run check
npm run dev
```

- `typecheck`: comprova codi, scripts, proves i preview amb TypeScript estricte.
- `test`: proves de renderitzat en memòria amb mides explícites i neteja.
- `build`: transforma Solid TSX i genera `dist/tui.js`, amb els paquets del host
  externs. No duplica el runtime d’OpenTUI ni Solid dins del bundle.
- `check`: executa comprovació de tipus, proves i build.
- `dev`: obre una preview independent; sortir amb Ctrl+C. No connecta al servidor
  d’OpenCode, no envia prompts i no modifica cap sessió.

## Estructura inicial

```text
.agents/skills/opentui/   Skill oficial i referències de la versió estable
src/tui.tsx              Entrada del plugin TUI
src/components/          Components de presentació
scripts/build.ts         Build Solid amb Bun
test/                    Proves en memòria
dev/preview.tsx          Preview independent
dist/                    Resultat generat, ignorat
```

La base només mostra «Context Inspector / En desenvolupament». No implementa
encara descoberta de recursos, classificació de procedència ni mètriques.

### Verificació de l’entorn inicial

- `npm run check`: tipus correctes, 2 proves de renderitzat superades (24 i 44
  columnes) i build generat.
- Reinstal·lació amb `--frozen-lockfile`: completada sense canvis.
- `npm pack --dry-run --json`: només inclou README, manifest i artefactes de
  `dist/`; no empaqueta dependències, skills ni configuració privada.
- Bundle inspeccionat: manté els imports del host externs; no incorpora un altre
  runtime de renderitzat.
- No s’ha fet encara la prova interactiva de la preview ni la prova dins del host.

## Prova dins d’OpenCode: encara pendent

No s’ha editat `cli.json` ni `opencode.json(c)` per carregar aquest plugin.
La preview i les proves de renderitzat **no** equivalen a provar-lo dins del host.
Quan s’autoritzi, comprovar la càrrega del paquet local amb la versió 2.2.0,
recàrrega/desactivació, eliminació del slot i convivència amb altres plugins.
La part TUI s’exporta a `./tui`; no hi ha part servidor artificial.

Referències:

- https://opencode.ai/v2/docs/build/plugins
- https://opencode.ai/v2/docs/build/plugins/cli
- https://opencode.ai/v2/docs/cli/plugins
- https://opentui.com/docs/bindings/solid
- https://opentui.com/docs/core-concepts/testing
- https://opentui.com/docs/getting-started/runtime-support
