# OpenCode Context Inspector

Plugin TUI per inspeccionar els recursos, les instruccions i la reutilització de caché d’OpenCode V2.

Primera versió funcional **0.1.0**, per a OpenCode **2.2.0**. Aquest document conserva també el disseny i les ampliacions previstes.

**Entorn i comandes:** [docs/development.md](docs/development.md). Skills oficials, versions fixades, preview independent, comprovació de tipus, tests i build.

## Ús de la versió inicial

- Barra lateral amb **MCPs, skills, plugins i instruccions**, seccions plegables i procedència global/projecte/altres. Els recursos exclusivament integrats a OpenCode s’oculten de totes les llistes.
- Clic en un recurs per veure’n estat, fonts i previsualització de lectura quan sigui accessible. «Més…» obre la llista completa amb cerca.
- **`/inspector`** obre l’inspector també quan no hi ha espai per a la barra lateral.
- **Caché**: percentatge reutilitzat i tokens recuperats de l’últim torn visible, amb desglossament de lectura/escriptura i historial de fins a deu torns al clic.
- Actualització amb esdeveniments d’OpenCode, botó manual, cancel·lació de peticions antigues i neteja de listeners en descarregar el plugin.

### Presentació integrada amb OpenCode

- Una fila per recurs, com al panell MCP natiu: punt de color segons estat, nom en negreta i estat alineat a la dreta.
- Procedència compacta: `[G]` global, `[P]` projecte, `[I]` integrat, `[S]` sistema, `[H]` heretat, `[E]` extern i `[?]` desconegut. `[G/P]` indica aportacions de dues procedències i `[+]` més de dues. El detall sempre conserva totes les fonts.
- Tots els recursos `[I]`, siguin skills, plugins, MCPs o instruccions, s’oculten tant al resum com als selectors de `/inspector`, també si estan carregats o tenen errors. No es desactiven ni es modifiquen al registre d’OpenCode.
- L’estat de les skills detectades a la conversa es diu **«Carregada»**; si només són al catàleg es diuen **«Disponible»**.
- El bloc es diu únicament **«Caché»**. No mostra ocupació de context, límit, increment, sortida, raonament ni cost, tampoc al diàleg de caché.
- Les capçaleres només mostren fletxa de plegat quan hi ha més de dos recursos. Els apartats buits no ocupen espai.

```sh
npm run check       # Tipus, tests, build i càrrega del bundle amb loader oficial
npm run dev         # Preview de terminal amb dades sintètiques; Ctrl+C per sortir
npm run smoke       # Diagnòstic de lectura d’un servei local 2.2.0 ja existent
```

**No està activat globalment.** Per provar-lo en un procés nou, després del build i des de la carpeta del projecte:

```sh
OPENCODE_CLI_CONFIG_CONTENT="{\"plugins\":[\"file://$PWD\"]}" opencode
```

Aquesta configuració és temporal i només afecta aquest procés. Substitueix la llista explícita de plugins de `cli.json` per a la prova; no modifica el fitxer. Obrir una sessió per veure la barra lateral o executar `/inspector`. No cal enviar cap prompt per utilitzar-lo.

### Límits importants de la primera versió

- **Detectada/configurada no vol dir carregada.** Les instruccions s’inventarien com a fonts configurades o fitxers `AGENTS.md` detectats, sense afirmar que s’han injectat.
- La descoberta d’instruccions és parcial: no recorre tots els subdirectoris ni expandeix globs/URL. Els documents no accessibles no es llegeixen des del client com a alternativa.
- «Carregada» significa càrrega o adjunt detectat a la vista de context del host; no garanteix que tot el cos continuï al prompt després d’una compactació. Aquest aclariment es conserva als detalls.
- Els torns es reconstrueixen de la vista de context disponible, no d’una auditoria completa: poden faltar segments anteriors, reintents interns, títols i subagents. Els segments parcials s’indiquen als detalls de caché.
- Caché **N/D** quan el SDK no permet distingir zeros reportats de camps absents. Els percentatges agreguen tokens, no mitjanes de percentatges.
- L’estat de plugins del servidor no confirma independentment cada part TUI. Les declaracions de `cli.json` local s’etiqueten separadament; només la nostra part TUI es pot confirmar directament com a activa.
- Les fonts XDG no estàndard del servidor es poden declarar amb l’opció `globalDirectories`, una llista de rutes absolutes. No s’infereix el HOME del servidor a partir del client.
- Els panells natius de context/MCP no es desactiven automàticament; aquesta versió hi conviu.
- No s’ha modificat cap configuració global, ni es gestionen instal·lacions o permisos des del panell.

## 1. Objectiu

Les seccions de disseny següents conserven la proposta inicial i possibles ampliacions. La presentació actual descrita més amunt la simplifica: oculta integrats i mostra només caché, no el bloc de context/consum previst inicialment.

Ampliar la barra lateral del terminal d’OpenCode amb una visió clara de:

- Quins MCPs, skills i plugins hi ha disponibles o carregats.
- Quines instruccions s’han incorporat a la sessió.
- Quins recursos són globals, quins provenen del projecte i quins són integrats a OpenCode.
- Quant context utilitzem, què consumeix cada torn i fins a quin punt es reutilitza la caché.

La distinció **global / projecte** és el principal motiu per crear un plugin propi en lloc d’adoptar una extensió existent.

## 2. Què construïm i on viu

- Un **plugin d’OpenCode V2**, inicialment per a la interfície de terminal (TUI).
- Projecte independent de CxF+ i de qualsevol altre projecte inspeccionat.
- Codi font en aquest directori: `~/Projectes/opencode-context-inspector/`.
- Nom de treball: `opencode-context-inspector`; es pot revisar abans de publicar.
- Instal·lació global per utilitzar-lo en diferents projectes, mostrant sempre les dades de la ubicació i la sessió corresponents.
- No cal publicar a npm: OpenCode pot carregar un paquet local.
- No cal modificar el codi d’OpenCode ni crear un fork.

Una instal·lació global del plugin no implica que els recursos que mostra siguin globals.

### Arquitectura

- TypeScript, API oficial de plugins i components Solid/OpenTUI.
- Part TUI exportada com a `./tui`, amb contribucions al slot `sidebar.content`.
- Si el paquet només té part TUI, càrrega des de `~/.config/opencode/cli.json`.
- Si cal afegir una part de servidor, el mateix paquet pot exposar-la i comunicar-se amb la TUI mitjançant RPC; la càrrega del paquet multipart es configuraria a `opencode.json(c)`.
- **No afegir backend per defecte.** Primer comprovar si les API existents, les rutes i els fitxers de configuració són suficients.
- La versió 0.1.0 és només TUI i consulta el servidor existent amb `@opencode/client`; no necessita una part de servidor pròpia.
- Si s’utilitza un servidor remot, no confondre el sistema de fitxers del client amb el del servidor. Mostrar explícitament les limitacions.

## 3. Principis de disseny

1. Seccions plegables i informació compacta; detalls sota demanda.
2. Mostrar sempre la procedència quan es pugui determinar.
3. Separar **configurat**, **disponible** i **carregat**: no són equivalents.
4. Separar **dades reportades**, **estimacions** i **dades no disponibles**.
5. No presentar desconeguts com a zeros ni inventar un estat de càrrega.
6. Prioritzar consulta i transparència abans que controls que alterin la configuració.
7. No exposar credencials, variables sensibles, capçaleres d’autenticació ni secrets.
8. Fer servir les dades d’OpenCode abans de reimplementar-ne la descoberta i les regles de precedència.

## 4. Procedència global / projecte

Per a les ubicacions estàndard, la ruta del fitxer permet classificar l’origen:

| Exemple de font | Etiqueta |
| --- | --- |
| `~/.config/opencode/skills/...` | Global |
| `<projecte>/.opencode/skills/...` | Projecte |
| `~/.config/opencode/AGENTS.md` | Global |
| `<projecte>/AGENTS.md` | Projecte |
| Recurs incorporat al programa | Integrat |

També cal contemplar les ubicacions compatibles de skills (`.agents/skills`, `.claude/skills`), les fonts de sistema i els subdirectoris del projecte.

Per a MCPs i plugins declarats en configuració, l’origen és el **fitxer que els configura**, no la ubicació de l’executable ni el fet que un servidor sigui local o remot.

Casos especials:

- Una skill del projecte pot substituir una de global amb el mateix ID. Mostrar la definició efectiva i, als detalls, les substituïdes si tenim aquesta informació.
- Les configuracions poden combinar aportacions globals i del projecte. No atribuir tot un recurs a una sola font si és una mescla.
- Les instruccions es combinen; no assumir que un `AGENTS.md` local substitueix el global.
- Una skill pot venir d’una carpeta externa o d’un catàleg HTTP. Mostrar la font i, quan sigui conegut, la configuració que l’incorpora. La ubicació de la caché de descàrrega no defineix l’origen.
- Fitxers heretats de directoris superiors, fonts de sistema o procedències desconegudes no s’han de forçar artificialment a «global» o «projecte». Donar-los una etiqueta explícita i la ruta als detalls.

## 5. Seccions de recursos

### MCPs

- Nom, estat de connexió i procedència.
- Estats com connectat, desconnectat, error o pendent d’autenticació, segons les dades disponibles.
- Detalls de font de configuració i eines disponibles, si l’API els exposa.
- Evitar duplicar innecessàriament el panell MCP natiu: estudiar-ne la substitució o la convivència.

### Skills

- Llistat de skills disponibles, amb procedència global/projecte/integrada/altres.
- Distingir disponibilitat de càrrega efectiva a la conversa.
- Una skill disponible aporta habitualment ID, nom i descripció; el cos s’incorpora quan es carrega.
- Obrir descripció, ruta i previsualització de `SKILL.md` en un panell de lectura.
- No carregar una skill a la conversa només perquè l’usuari en previsualitzi el fitxer.
- Tractar explícitament compactacions i reversions: haver-se carregat abans no garanteix que tot el text continuï present al context actual.

### Plugins

- Nom i procedència; versió si està disponible.
- Ruta o declaració de configuració als detalls.
- Distingir parts TUI i servidor quan es pugui saber.
- OpenCode documenta `context.client.plugin.list({ location })` per consultar els plugins del servidor; cal comprovar el contracte de la versió instal·lada.
- Els plugins exclusivament TUI configurats a `cli.json` poden requerir una font addicional. La llista del servidor no és necessàriament l’inventari complet.
- No etiquetar com a carregat un plugin que només hem trobat declarat.

### Instruccions

- `AGENTS.md` global, del projecte i de subdirectoris.
- Altres fitxers o URL incorporats mitjançant `instructions`.
- Identificar quines fonts s’han carregat, si OpenCode en dona informació; separar-les dels fitxers simplement trobats al disc.
- Acció «Veure contingut», amb ruta i previsualització en lectura.
- Comprovar les restriccions de l’API: el client pot rebre informació sobre fonts canviades sense rebre el contingut privilegiat.
- El fitxer actual al disc pot diferir del text carregat anteriorment; no presentar la previsualització com una còpia exacta del context sense verificar-ho.

## 6. Context, consum i caché

L’usuari vol entendre què afegeix cada input, el pes de les eines i si la caché està funcionant. Cal evitar una única mètrica ambigua.

### Tres mesures diferents

1. **Context ocupat:** mida efectiva de l’entrada d’una petició al model i percentatge del límit disponible.
2. **Creixement net:** diferència entre instantànies comparables del context. No és el total de tokens processats ni una atribució exclusiva al text de l’usuari.
3. **Consum del torn:** suma del treball de les peticions generades arran d’un missatge de l’usuari, amb els seus costos.

Un torn pot incloure moltes peticions al model i múltiples crides a eines. No sumar-ne els tokens per representar la mida actual del context.

### Panell compacte proposat

Exemple il·lustratiu, no dades reals:

```text
Context       42k / 200k · 21%
Últim canvi   +3,2k

Últim torn
  Peticions   4
  Eines       7 crides
  Caché       89% reutilitzat
  Cost        …

[Veure desglossament]
```

### Mètriques inicials

- Entrada efectiva de l’última petició, quan estigui disponible; en cas contrari, estimació identificada com a tal.
- Límit del model i percentatge ocupat, amb atenció al marge de sortida i al llindar de compactació.
- Creixement entre peticions comparables i marques de compactació o canvi de model.
- Nombre de peticions al model i crides a eines per torn.
- Tokens d’entrada no recuperats de caché, lectura de caché, escriptura de caché, sortida i raonament, segons disponibilitat.
- Cost reportat o estimat, distingint-los.
- Detall de l’última petició i resum acumulat del torn com a vistes diferents.
- Les mètriques reportades normalment arriben després de la petició; qualsevol previsió abans d’enviar s’ha d’identificar com a estimació.

### Caché

- Mostrar quant de l’entrada s’ha reutilitzat i la tendència dels darrers torns.
- Calcular percentatges sobre camps normalitzats sense comptar dues vegades tokens ja inclosos en altres totals.
- En agregar un torn, calcular la proporció sobre la suma de tokens; no fer la mitjana simple dels percentatges de les peticions.
- Els tokens recuperats de caché **continuen ocupant context**. La caché pot reduir cost i latència, no l’espai que ocupa el prompt.
- Un percentatge baix no prova un error: primer torn, caducitat, canvis del prefix, canvi de model o compactació poden explicar-lo.
- Mostrar «No disponible» quan el proveïdor no reporti prou dades, en lloc de «0%».
- No prometre diagnòstic automàtic ni estalvi econòmic exacte sense tarifes i dades suficients.

### Desglossament estimat per font: segona fase

Explorar l’atribució del pes a:

- Instruccions i `AGENTS.md`.
- Definicions d’eines disponibles i orientacions de descoberta.
- Fitxes de skills disponibles i cossos de skills carregades.
- Missatges, fitxers, adjunts i resultats d’eines.

El nombre d’eines o MCPs no és una mesura suficient del pes. Amb descoberta diferida o Code Mode, no totes les definicions han de ser presents simultàniament. Un plugin tampoc afegeix tokens pel simple fet d’estar instal·lat.

Una atribució precisa requereix conèixer el payload real i la tokenització del model; pot requerir instrumentació addicional. No prometre exactitud a partir dels fitxers al disc o una regla de caràcters per token.

## 7. Abast inicial proposat

### Primera versió

- MCPs, skills, plugins i instruccions en seccions plegables.
- Procedència visible i ruta/font als detalls.
- Previsualització de contingut quan sigui accessible de manera segura.
- Context, consum per torn i caché basats primer en dades reportades.
- Estats desconeguts i limitacions explícits.
- Només consulta: no alterar recursos ni permisos.

### Ampliacions possibles

- Atribució estimada de tokens per tipus de contingut.
- Històric visual de context i caché.
- Fitxers de configuració aplicats i valors efectius amb procedència.
- Agents, comandes, referències, permisos, LSP i formatadors.
- Accions de gestió només si s’acorden més endavant.

### Fora d’abast inicial

- Instal·lar, actualitzar, activar o desactivar altres plugins, skills o MCPs.
- Editar instruccions o configuracions des del panell.
- Modificar OpenCode o substituir-ne el mecanisme de compactació.
- Interfície desktop/web; l’objectiu inicial és el terminal.

## 8. Extensions revisades

Ja existeixen solucions parcials; revisar-les pot estalviar feina, però cal respectar-ne les llicències si es reutilitza codi.

| Projecte | Què aporta | Diferència respecte al nostre objectiu |
| --- | --- | --- |
| [opencode-skills-tui](https://github.com/aihaipeng/opencode-skills-tui) | Skills disponibles/carregades, preview, mencions i estimacions de tokens | El component lateral revisat no mostra etiquetes global/projecte; no cobreix tot l’inspector |
| [opencode-tui-extras](https://github.com/kuops/opencode-tui-extras) | Panells de context, skills i MCPs; gestió de skills per projecte | No documenta les etiquetes de procedència ni visor d’instruccions; inclou accions que alteren disponibilitat |
| [HO OpenCode Explorer](https://github.com/HugoOliveiraThor/ho-opencode-explorer) | Skills globals/locals per font, agents, comandes, MCPs i preview d’instruccions | És de VS Code i inspecciona fitxers, no necessàriament l’estat carregat de la sessió |
| [opencode-better-sidebar](https://github.com/streetturtle/opencode-better-sidebar) | Exemples de plugins laterals petits i enfocats | No cobreix l’inventari amb procedència que volem |

## 9. Passos següents

1. Completar una prova manual dins de la TUI d’OpenCode amb configuració temporal i comprovar llegibilitat i diàlegs en terminals habituals.
2. Acordar l’activació global quan l’usuari vulgui utilitzar el plugin habitualment.
3. Valorar una font més completa d’instruccions efectivament carregades, descobriment de fonts externes i atribució de tokens, mantenint els límits explícits.
4. Ampliar verificacions de recàrrega i connexió a servidors remots amb versions compatibles.

## 10. Fonts tècniques

Referències V2 consultades durant el disseny; tornar-les a verificar quan s’implementi perquè les API poden evolucionar:

- [Plugins: arquitectura i parts](https://opencode.ai/v2/docs/build/plugins)
- [Plugins TUI: dades, slots i interfície](https://opencode.ai/v2/docs/build/plugins/cli)
- [Configuració](https://opencode.ai/v2/docs/config)
- [Skills: fonts, precedència i càrrega](https://opencode.ai/v2/docs/skills)
- [Instruccions i AGENTS.md](https://opencode.ai/v2/docs/instructions)
- [Models i prompt caching](https://opencode.ai/v2/docs/models)
- [Compactació](https://opencode.ai/v2/docs/compaction)

La documentació i el codi V2 consultats diferencien `contextTokens` (entrada efectiva de l’última iteració, quan es reporta) dels totals acumulats. Els camps normalitzats inclouen entrada no-cache, `cache.read`, `cache.write`, sortida visible i raonament. Cal verificar com s’exposen a l’API de la versió instal·lada abans d’escollir fórmules.

## 11. Estat de lliurament

- Creat aquest document com a traspàs de la conversa de disseny.
- Implementat el MVP 0.1.0, amb dependències locals i skill oficial OpenTUI. Els tests cobreixen procedència, inventari, mètriques, errors API, renderitzat, ratolí, canvi de sessió i cleanup.
- La preview ha renderitzat en una PTY i ha sortit amb Ctrl+C; el diagnòstic de lectura ha recuperat recursos i mètriques del servei real 2.2.0.
- La prova automatitzada de la TUI real dins d’una PTY no ha estat concloent (timeout); no es presenta com a prova manual completada ni com a activació permanent.
- No s’ha modificat la configuració global d’OpenCode ni activat el plugin permanentment.
- El codi i la documentació es versionen amb Git, amb branca principal `main`. El repositori remot es manté privat durant el desenvolupament inicial.
