<div align="center">

# agy-powerline

[English](../../README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [Français](README.fr.md) | **Español** | [한국어](README.ko.md) | [Deutsch](README.de.md)

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#privacidad-y-seguridad)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Nota:** esta traducción puede no estar actualizada. En caso de discrepancia, la [versión en inglés](../../README.md) prevalece. La documentación detallada ([`docs/`](../)) solo está disponible en inglés.

**Una barra de estado rápida y configurable para la CLI de Google Antigravity (`agy`).**

<p align="center">
  <img src="../../assets/screenshots/hero-dark.png" alt="La barra Classic de tres filas de agy-powerline con el tema dark-neon bajo el prompt de agy: modelo, contexto y aciertos de caché, rama de git; cuotas de Gemini 5h y 7d con marcadores de ritmo, coste, tiempo de sesión, RAM y versión; cuotas de Anthropic 5h y 7d agotadas, con los medidores llenos y terminando en rojo" width="900">
</p>

<details>
<summary>Tema claro (light-sky)</summary>

<p align="center">
  <img src="../../assets/screenshots/hero-light.png" alt="La misma barra con el tema light-sky, en una ventana clara" width="900">
</p>

</details>

Consulta de un vistazo tu modelo, las cuotas de Google Gemini (Helium, Hydrogen, Neon, Carbon) y Anthropic (Claude, Sonnet) con marcadores de ritmo y previsión de agotamiento, la ventana de contexto, los tokens y el coste, el estado del agente, la rama de Git y mucho más. Elige widgets, temas, diseño y ajustes de la barra desde un editor interactivo. Un solo comando para instalar, sin dependencias.

</div>

## ¿Por qué agy-powerline?

| Característica               | Qué obtienes                                                                                                                                                                                                                                 | Más información                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Ritmo y previsiones          | Los marcadores de ritmo muestran si tu cuota de 5h o 7d durará hasta su reinicio, y `forecast` añade cuándo se agotará a tu ritmo actual                                                                                                     | [Guía de cuotas](../guides/antigravity-quota.md) · [Calculadora](https://agy-powerline.com/quota-calculator/) |
| Cuotas de varios proveedores | Las cuotas de 5h y 7d de Google Gemini (Helium, Hydrogen, Neon, Carbon) y Anthropic (Claude, Sonnet) lado a lado, como restante o como usado                                                                                                 | [Referencia del payload](../payload.md#quota-buckets)                                                         |
| Contexto, tokens y coste     | La ventana de contexto usada, o medida frente a su límite de compactación, los tokens y la caché de la sesión, los tokens de hoy, de 7 o de 30 días, y el gasto estimado, con alertas de presupuesto                                         | [Widgets](../configuration.md#widgets) · [Uso y coste](../guides/antigravity-usage-and-cost.md)               |
| Estado del agente            | Qué hace el agente (incluida una herramienta que espera tu aprobación), subagentes y tareas en segundo plano, mensajes en cola, modo de aprobación y sandbox                                                                                 | [Referencia del payload](../payload.md)                                                                       |
| Git, con enlaces             | Rama, cambios, adelanto/retraso, worktree y stash, con enlaces en los que se puede hacer clic a la carpeta, la rama y el commit, y rutas abreviadas al estilo de fish                                                                        | [Opciones de widgets](../configuration.md#widget-options)                                                     |
| Temas y diseños              | 24 temas con contraste WCAG AA (oscuros, claros y aptos para daltonismo) en `pills`, `lines` y `classic`, con degradados y 9 estilos de medidor                                                                                              | [Galería de temas](https://agy-powerline.com/themes/)                                                         |
| Editor y ajustes             | `npx agy-powerline` abre un editor de panel dividido con vista previa en vivo, ratón, deshacer, escenarios de ejemplo, anchos de terminal, pestaña Usage de solo lectura y 19 ajustes para toda la barra. Los mismos ajustes en tu navegador | [Ajustes](https://agy-powerline.com/settings/) · [Configurador web](https://agy-powerline.com/configure/)     |
| Seguridad y privacidad       | Cero dependencias en tiempo de ejecución, sin red ni telemetría, copias de seguridad de `settings.json`                                                                                                                                      | [Seguridad](../../SECURITY.md)                                                                                |
| Multiplataforma              | Funciona en Windows, macOS, Linux y WSL con diagnósticos integrados (`doctor`)                                                                                                                                                               | [Instalación](../install.md) · [Solución de problemas](../troubleshooting.md)                                 |

## Instalación

Necesitas [Node.js](https://nodejs.org/) 20 o superior y la [CLI de Antigravity](https://antigravity.google/docs/cli/overview). Funciona en Windows, macOS, Linux y WSL ([notas sobre WSL](../install.md#wsl)).

```bash
npx agy-powerline             # instala la barra de estado y abre el editor
agy                           # inicia Antigravity
```

En un terminal, `npx agy-powerline` instala los scripts (o actualiza los antiguos conservando tu configuración), configura `settings.json` (tras crear una copia de seguridad y preguntar antes de reemplazar un `statusLine` existente) y abre el editor con vista previa en vivo. Reinicia `agy` una vez después. Para instalaciones automatizadas, usa `npx agy-powerline init --yes`. Detalles: [cómo funciona la instalación](../install.md).

<details>
<summary>Captura de pantalla: la barra en una sesión real de agy (Windows Terminal)</summary>

<p align="center">
  <img src="../../assets/screenshots/windows.png" alt="agy-powerline debajo del cuadro de entrada de agy en Windows Terminal: una conversación breve arriba, la barra Pills de tres filas abajo" width="850">
</p>

</details>

### Instalar desde el interior de agy

agy-powerline también es un plugin de agy con seis habilidades. Añádelo y luego ejecuta su habilidad de configuración en una sesión de `agy`; ejecutará `init` y `doctor` por ti:

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

Reinicia `agy` una vez después. Detalles: [la opción como plugin](../install.md#install-from-inside-agy-plugin).

#### Habilidades del plugin

Instala el plugin una vez con `agy plugin install https://github.com/wassim-azi/agy-powerline` e invoca cualquier habilidad dentro de una sesión de `agy` mediante su comando con barra (p. ej. `/agy-powerline-setup`) o en lenguaje natural:

| Habilidad                                                                        | Propósito                                                                                                                    | Cuándo usarla                                                         | Ejemplos de peticiones                                                                              |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [`agy-powerline-setup`](../../skills/agy-powerline-setup/SKILL.md)               | Instalar o actualizar la barra de estado y configurar `settings.json`                                                        | Primera instalación, actualizaciones o activar el modo ASCII          | `/agy-powerline-setup`, "Configura agy-powerline como mi barra de estado."                          |
| [`agy-powerline-customize`](../../skills/agy-powerline-customize/SKILL.md)       | Cambiar temas, preajustes, diseños, extremos de píldoras, degradados o exportar/importar configuraciones                     | Cambios visuales, alternar widgets o compartir configuraciones        | `/agy-powerline-customize`, "Cambia a un tema claro.", "Usa el preajuste compact."                  |
| [`agy-powerline-troubleshoot`](../../skills/agy-powerline-troubleshoot/SKILL.md) | Diagnosticar y corregir barras ausentes, configuraciones inválidas, errores de Node/npm, glifos Nerd Font y fallos de SO/WSL | Cuando la barra deja de mostrarse, dibuja recuadros o da errores      | `/agy-powerline-troubleshoot`, "Mi barra de estado dejó de funcionar.", "Arregla mi configuración." |
| [`agy-powerline-usage`](../../skills/agy-powerline-usage/SKILL.md)               | Resumir el consumo de tokens (hoy, 7d, 30d, 90d), tasa de aciertos en caché, reparto por modelo y costes API estimados       | Historial de tokens e informes de coste API estimado (Node.js 22.13+) | `/agy-powerline-usage`, "¿Cuántos tokens usé hoy?", "¿Qué modelo me cuesta más?"                    |
| [`agy-powerline-quota`](../../skills/agy-powerline-quota/SKILL.md)               | Consultar cuotas de 5 h y semanales de Gemini y terceros, reinicios, marcadores de ritmo, previsiones y widgets de cuota     | Cuota restante en vivo, previsiones de agotamiento y widgets de cuota | `/agy-powerline-quota`, "¿Cuánta cuota me queda?", "¿Me durará la cuota hasta el reinicio?"         |
| [`agy-powerline-diagnostics`](../../skills/agy-powerline-diagnostics/SKILL.md)   | Ejecutar una comprobación estructurada de solo lectura sobre Node, archivos, configuración, `settings.json` y el lanzador    | Verificación completa de la instalación o informes de diagnóstico     | `/agy-powerline-diagnostics`, "Haz una revisión de estado.", "Prepara un informe de diagnóstico."   |

O pega esto en una sesión de `agy`:

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

`--yes` omite las preguntas interactivas, que agy no puede responder, y reemplaza cualquier `statusLine` existente tras respaldar `settings.json`.

Para un terminal sin fuentes Nerd Font, activa el modo ASCII al instalar, con `npx agy-powerline init --yes --ascii`, o más tarde (`Settings` con `i` en `npx agy-powerline`).

<p align="center">
  <img src="../../assets/demo.gif" alt="editor interactivo de agy-powerline: añade el coste de la sesión escribiendo cost, explora preajustes y filtra temas con /, compara los diseños Pills, Lines y Classic con vista previa en vivo, revisa los estilos de medidor en Settings y recorre el panel de uso de la pestaña Usage de 7 a 90 días" width="850">
</p>

## Personalización

`npx agy-powerline` abre un editor con una vista previa en tiempo real de tu barra. Usa `←` `→` para alternar entre Widgets, Presets, Themes, Layout, Powerline, Settings y Usage, `↑` `↓` para desplazarte, Enter para seleccionar y `q` para guardar y salir. Las teclas de cada pantalla se muestran en la parte inferior; la lista completa se encuentra en [Configuración](../configuration.md#configurator-keys).

¿Prefieres el navegador? [Construye tu barra en el navegador](https://agy-powerline.com/configure/) con vistas previas en tiempo real, y luego descárgala o impórtala. Comparte tu barra con `npx agy-powerline export --link`.

Los cambios se aplican a una sesión en ejecución de `agy` en su siguiente refresco.

### Panel de uso

`npx agy-powerline usage` (o la pestaña Usage del editor, `u`) muestra tu consumo de tokens y el gasto estimado de tus conversaciones locales de agy: hoy, 7 y 30 días, por modelo, un desglose de 7, 14, 30 o 90 días, un mapa de calor de actividad de 155 días y los presupuestos de tus widgets de uso. El comando también muestra tus cuotas actuales de 5h y 7d, que pide a tu agy instalado (`agy usage --json`; `--no-quota` lo omite). agy-powerline no abre ninguna conexión por sí mismo.

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="Panel de uso de agy-powerline: tarjetas Today, Last 7d y Last 30d con tokens, coste estimado y tasa de aciertos de caché; una tarjeta Quotas con las cuotas actuales de 5h y 7d de Gemini y de modelos de terceros y el gasto de este ciclo; una tarjeta Models junto a un desglose de 90 días; un mapa de calor de actividad al estilo de GitHub junto a una tarjeta Highlights con presupuestos y ritmo" width="850">
</p>

### Preajustes

Comienza desde un preajuste y luego ajústalo:

| Preajuste | Muestra                                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `default` | Modelo, contexto, git; cuotas de 5h y 7d con reinicios en una segunda fila                                                          |
| `compact` | Una sola línea: modelo abreviado, cuota más ajustada, % de contexto, git                                                            |
| `minimal` | Una sola línea: modelo abreviado y git; % de contexto y cuota aparecen solo al alcanzar sus umbrales                                |
| `agent`   | Estado del agente, subagentes, título, modo, sandbox; modelo, % de contexto, artefactos, cuota más ajustada                         |
| `git`     | Proyecto, rama, worktree, stash; recuento de archivos, cambios de líneas, commit                                                    |
| `tokens`  | Tokens de contexto, tokens de sesión de entrada/salida, aciertos de caché (`Cache hit`); tokens de hoy y durante los últimos 7 días |
| `quotas`  | Plan y modelo; cuotas de 5h y 7d lado a lado; modelos de terceros debajo                                                            |
| `full`    | Todo: sesión, proyecto y git; contexto, tokens y caché; ambas cuotas                                                                |

También puedes partir de una de las [configuraciones listas para usar](../guides/statusline-configs.md): ocho barras completas para formas de trabajo habituales, cada una con un enlace al configurador y un comando de importación de una línea.

### Temas

| Fondo del terminal   | Temas                                                                                                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Oscuro               | `dark-aurora` (predeterminado), `dark-ocean`, `dark-ember`, `dark-forest`, `dark-neon`, `dark-mono`, `dark-dracula`, `dark-onyx`, `dark-tokyo-night`, `dark-catppuccin-macchiato`, `dark-catppuccin-frappe`, `dark-catppuccin-mocha`, `dark-nord`, `dark-rose-pine`, `dark-gruvbox`, `dark-everforest` |
| Claro                | `light-paper`, `light-sky`, `light-sunset`, `light-cream`, `light-gruvbox`, `light-tokyo-night`                                                                                                                                                                                                        |
| Apto para daltonismo | `colorblind-dark`, `colorblind-light`                                                                                                                                                                                                                                                                  |
| Tus propios colores  | `custom` ([cómo hacerlo](../configuration.md#custom-theme))                                                                                                                                                                                                                                            |

Previsualízalos todos en la [galería de temas](https://agy-powerline.com/themes/) o con `npx agy-powerline theme --gallery`. Para un degradado de color continuo en cada fila, añade un degradado: `npx agy-powerline gradient <name>` con `aurora`, `sunset`, `ocean`, `forest`, `neon`, `candy`, `rainbow`, `mono` o tus propios colores ([cómo hacerlo](../configuration.md#gradients)).

### Diseños

**Pills** (predeterminado): cápsulas de estilo powerline. Elige formas redondeadas, anguladas, inclinadas o planas, y opcionalmente una línea en blanco entre filas.

<p align="center">
  <img src="../../assets/screenshots/pills-dark.png" alt="Diseño Pills de agy-powerline con el tema dark-aurora: modelo, contexto y aciertos de caché, rama de git; cuota de Gemini de 5h con marcador de ritmo y reinicio, coste de hoy, tiempo de sesión y cuota de Anthropic (Claude/Sonnet) de 5h; cuota de Gemini de 7d y reinicio, RAM, versión y cuota de Anthropic (Claude/Sonnet) de 7d" width="850">
</p>

<details>
<summary>En un terminal claro</summary>

<p align="center">
  <img src="../../assets/screenshots/pills-light.png" alt="Diseño Pills de agy-powerline con el tema light-paper en un terminal claro" width="850">
</p>

</details>

**Lines**: la misma información en texto coloreado plano.

<p align="center">
  <img src="../../assets/screenshots/lines-dark.png" alt="Diseño Lines de agy-powerline con el tema dark-aurora en un terminal oscuro" width="850">
</p>

<details>
<summary>En un terminal claro</summary>

<p align="center">
  <img src="../../assets/screenshots/lines-light.png" alt="Diseño Lines de agy-powerline con el tema light-paper en un terminal claro" width="850">
</p>

</details>

**Classic**: texto coloreado plano con separadores `|` y medidores de bloques, como `███░│░░░░░`.

<p align="center">
  <img src="../../assets/screenshots/classic-dark.png" alt="Diseño Classic de agy-powerline con el tema dark-aurora en un terminal oscuro, con medidores de estilo ramp" width="850">
</p>

<details>
<summary>En un terminal claro</summary>

<p align="center">
  <img src="../../assets/screenshots/classic-light.png" alt="Diseño Classic de agy-powerline con el tema light-paper en un terminal claro" width="850">
</p>

</details>

### Idioma de la barra

Las palabras propias de la barra (`Modelo`, `Reinicio`, `rest.`, `entrada`/`salida`) pueden mostrarse en español:

```sh
npx agy-powerline init --language es
```

o `"language": "es"` en `statusline.config.json` (`Settings` con `i` en el editor interactivo). El nombre del modelo, la rama y todo lo que envía agy quedan tal cual; los comandos y el editor interactivo siguen en inglés. Detalles en la [documentación de configuración](../configuration.md#language).

## Widgets

| Widget                                                           | Muestra                                                                                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `model`                                                          | El modelo en uso                                                                                                                      |
| `clock`                                                          | La hora local actual (formato de 12/24 horas configurado bajo `clock`)                                                                |
| `fiveHourBar`, `weeklyBar`                                       | Cuota restante de 5h / 7d en formato de medidor, con un [marcador de ritmo](../configuration.md#quota-pace-marker)                    |
| `fiveHourPct`, `weeklyPct`                                       | Cuota restante de 5h / 7d como porcentaje                                                                                             |
| `fiveHourReset`, `weeklyReset`                                   | Tiempo hasta que se reinicia la cuota, o la hora de reinicio                                                                          |
| `quota`                                                          | La cuota más próxima a agotarse, junto con su reinicio                                                                                |
| `thirdPartyFiveHour`, `thirdPartyWeekly`                         | Cuotas de modelos de terceros                                                                                                         |
| `context`, `contextPct`, `contextTokens`                         | Ventana de contexto utilizada: medidor, porcentaje o recuento de tokens                                                               |
| `git`                                                            | Rama, cambios no confirmados y commits por delante o por detrás (ahead/behind)                                                        |
| `gitChanges`, `gitFiles`, `gitSha`, `gitStash`, `gitWorktree`    | Líneas añadidas y eliminadas, archivos preparados/modificados/sin seguimiento/en conflicto, ID de commit, stashes, worktree vinculado |
| `project`, `cwd`                                                 | Directorio del proyecto, directorio actual                                                                                            |
| `agent`, `agentState`, `plan`, `sandbox`, `artifacts`, `version` | Agente activo, estado del agente (con indicador de confirmación), plan, sandbox, artefactos, versión de la CLI                        |
| `tasks`, `queue`                                                 | Subagentes en ejecución, tareas en segundo plano y mensajes en cola                                                                   |
| `mode`                                                           | Modo de aprobación (p. ej., accept-edits) y modo Vim                                                                                  |
| `title`                                                          | El título de la conversación                                                                                                          |
| `sessionId`                                                      | ID de la sesión actual (primeros 8 caracteres por defecto; ID completo con `"full": true`)                                            |
| `sessionTime`                                                    | Tiempo desde que comenzó la conversación activa                                                                                       |
| `totalTokens`, `cost`, `cacheHit`, `cacheRead`, `cacheCreate`    | Tokens de sesión, coste estimado (USD) y uso de caché de prompts                                                                      |
| `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`        | Tokens usados hoy, en los últimos 7 días móviles, en el ciclo de cuota activo y en los últimos 30 días (Node 22.13+)                  |
| `costToday`, `costWeek`, `costCycle`, `costMonth`                | Gasto estimado en USD hoy, en los últimos 7 días móviles, en el ciclo de cuota activo y en los últimos 30 días (Node 22.13+)          |
| `ram`                                                            | Memoria utilizada en tu equipo                                                                                                        |
| `os`                                                             | Sistema en el que se ejecuta agy: Windows, macOS, Linux o WSL                                                                         |
| `host`                                                           | Usuario actual y nombre de host corto del sistema operativo (`alex@devbox`)                                                           |
| `customText`, `env`, `exec`                                      | Tu propio texto, una variable de entorno o la salida de un [comando de shell](../configuration.md#shell-command-widget-exec)          |

Un widget sin nada que mostrar se oculta automáticamente. Los widgets se pueden recolorear, renombrar, asignar otro icono, dejar sin etiqueta o configurar con sus propios umbrales de alerta: consulta [Configuración](../configuration.md).

## Comandos

| Comando                                            | Qué hace                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npx agy-powerline`                                | Instala (si hace falta), actualiza scripts y abre el editor                                                        |
| `npx agy-powerline init [--yes]`                   | Instala o actualiza la barra de estado (admite `--preset`, `--yes`, …)                                             |
| `npx agy-powerline preset <name>`                  | Aplica un preajuste (`--list` para verlos)                                                                         |
| `npx agy-powerline theme <name>`                   | Cambia el tema (`--list`, `--gallery`)                                                                             |
| `npx agy-powerline gradient <name>`                | Colorea cada fila con un degradado (`--list`, `off`)                                                               |
| `npx agy-powerline layout <pills\|lines\|classic>` | Cambia el diseño                                                                                                   |
| `npx agy-powerline caps <style>`                   | Cambia la forma de las cápsulas: `round`, `angled`, `slanted`, `flat`                                              |
| `npx agy-powerline export [file\|--link]`          | Guarda tu configuración en un archivo o genera un enlace compartible (`--link`)                                    |
| `npx agy-powerline import <file\|link>`            | Carga una configuración desde un archivo o enlace, mostrando previamente los cambios (`--merge`)                   |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | Muestra el panel local de tokens y gasto estimado: hoy, 7d, 30d, por modelo, desglose, mapa de calor, presupuestos |
| `npx agy-powerline doctor`                         | Comprueba la instalación y explica posibles problemas                                                              |
| `npx agy-powerline report`                         | Genera un informe de errores seguro para la privacidad                                                             |
| `npx agy-powerline uninstall [--delete]`           | Desinstala la barra de agy (`--delete` también elimina sus archivos)                                               |
| `npx agy-powerline render --demo`                  | Imprime la barra con datos de ejemplo                                                                              |

Ejecuta cualquier comando con `--help` para ver sus opciones. Para la integración programática en Node.js y los esquemas JSON (`require("agy-powerline")`), consulta [Programmatic API](../api.md).

## Servidor MCP

Para consultar en modo de solo lectura mediante Model Context Protocol (MCP) la configuración de tu barra de estado, los catálogos de widgets y temas, el historial local de uso y un diagnóstico sin lanzar procesos, tienes el paquete opcional de servidor stdio [`agy-powerline-mcp`](../../mcp/README.md). En [How to add an MCP server to Antigravity CLI](../guides/antigravity-cli-mcp-servers.md) se explica paso a paso cómo añadirlo a agy. Está registrado en el MCP Registry oficial como `io.github.wassim-azi/agy-powerline-mcp` y en [Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline).

## Actualización

```bash
npx agy-powerline init --yes   # instala los scripts de la nueva versión
npx agy-powerline doctor       # comprueba que todo esté actualizado
```

Tu configuración se conserva. Reinicia `agy` después.

## Solución de problemas

Ejecuta primero `npx agy-powerline doctor`: comprueba la instalación y te indica cómo solucionar lo que encuentre. Problemas comunes y cómo reportar un error: [Solución de problemas](../troubleshooting.md).

## Privacidad y seguridad

- **Sin llamadas de red ni telemetría.** Todo proviene de los datos que agy envía a la barra, de `.git` y de tu sistema operativo. El único enlace saliente es la tecla `g` en el editor interactivo, que abre la página de GitHub en tu navegador. Una prueba en CI comprueba en cada cambio que la barra no carga ningún módulo de red, no usa ninguna función de red y solo ejecuta git con `protocol.allow=never`.
- **Tu configuración está a salvo.** `init` y `uninstall` crean una copia de seguridad de `settings.json` y se niegan a editar un archivo que no puedan analizar.
- **Nada se ejecuta a menos que tú lo añadas.** Aparte de llamadas rápidas a `git` para recuentos de ahead/behind y para el número de archivos y líneas de los widgets de git que añadas, los únicos comandos que la barra ejecuta son los widgets `exec` que configures tú mismo.
- **Cero dependencias en tiempo de ejecución**, publicado desde CI con [procedencia de npm](https://docs.npmjs.com/generating-provenance-statements).

Todos los detalles: [SECURITY.md](../../SECURITY.md).

## Contribuir

Las contribuciones son bienvenidas. Comienza con [CONTRIBUTING.md](../../.github/CONTRIBUTING.md) (configuración, arquitectura, añadir un widget o tema) y el [Código de conducta](../../.github/CODE_OF_CONDUCT.md). Abre solicitudes de extracción (pull requests) contra `main`. Informa de errores en los [problemas de GitHub (issues)](https://github.com/wassim-azi/agy-powerline/issues) o comparte ideas y comentarios en [Discusiones](https://github.com/wassim-azi/agy-powerline/discussions).

Gracias a todas las personas que han contribuido:

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yatharth2soni"><img src="https://avatars.githubusercontent.com/u/238868599?v=4&s=128" width="64" height="64" alt="Yatharth Soni"/><br /><sub><b>Yatharth&nbsp;Soni</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dannyward630"><img src="https://avatars.githubusercontent.com/u/71604164?v=4&s=128" width="64" height="64" alt="Danny Ward"/><br /><sub><b>Danny&nbsp;Ward</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yoreva-01"><img src="https://avatars.githubusercontent.com/u/195282707?v=4&s=128" width="64" height="64" alt="Yusuf Orçan"/><br /><sub><b>Yusuf&nbsp;Orçan</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yuefdev"><img src="https://avatars.githubusercontent.com/u/120668197?v=4&s=128" width="64" height="64" alt="Yusuf Efe"/><br /><sub><b>Yusuf&nbsp;Efe</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/hiyouwhatsapp"><img src="https://avatars.githubusercontent.com/u/89997383?v=4&s=128" width="64" height="64" alt="hiyouwhatsapp"/><br /><sub><b>hiyouwhatsapp</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dharamdan01"><img src="https://avatars.githubusercontent.com/u/188893946?v=4&s=128" width="64" height="64" alt="dharamdan01"/><br /><sub><b>dharamdan01</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Ashuge11"><img src="https://avatars.githubusercontent.com/u/210247942?v=4&s=128" width="64" height="64" alt="Ashvini Sundge"/><br /><sub><b>Ashvini&nbsp;Sundge</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://www.unkletayo.dev/"><img src="https://avatars.githubusercontent.com/u/48031746?v=4&s=128" width="64" height="64" alt="Adetayo Akinsanya"/><br /><sub><b>Adetayo&nbsp;Akinsanya</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/rahul05ranjan"><img src="https://avatars.githubusercontent.com/u/11793455?v=4&s=128" width="64" height="64" alt="Rahul"/><br /><sub><b>Rahul</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Logic769"><img src="https://avatars.githubusercontent.com/u/78853392?v=4&s=128" width="64" height="64" alt="Logic769"/><br /><sub><b>Logic769</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Cat441"><img src="https://avatars.githubusercontent.com/u/173510439?v=4&s=128" width="64" height="64" alt="Cat441"/><br /><sub><b>Cat441</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Echokovo"><img src="https://avatars.githubusercontent.com/u/147175121?v=4&s=128" width="64" height="64" alt="Echokovo"/><br /><sub><b>Echokovo</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/panda361"><img src="https://avatars.githubusercontent.com/u/35888512?v=4&s=128" width="64" height="64" alt="panda361"/><br /><sub><b>panda361</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/ezherulutas"><img src="https://avatars.githubusercontent.com/u/113838177?v=4&s=128" width="64" height="64" alt="ezherulutas"/><br /><sub><b>ezherulutas</b></sub></a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

Si agy-powerline te resulta útil, una ⭐ ayuda a que otros usuarios de agy lo encuentren.

## Comunidad

- [LINUX DO](https://linux.do) — Comunidad de código abierto y desarrolladores

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## Licencia

[MIT](../../LICENSE) © Wassim AZI
