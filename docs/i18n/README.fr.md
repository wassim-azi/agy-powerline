<div align="center">

# agy-powerline

[English](../../README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | **Français** | [Español](README.es.md) | [한국어](README.ko.md) | [Deutsch](README.de.md)

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#confidentialité-et-sécurité)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Remarque :** cette traduction peut ne pas être à jour. En cas de divergence, la [version anglaise](../../README.md) fait foi. La documentation détaillée ([`docs/`](../)) n’existe qu’en anglais.

**Une barre d’état rapide et configurable pour la CLI de Google Antigravity (`agy`).**

<p align="center">
  <img src="../../assets/screenshots/hero-dark.png" alt="La barre Classic d’agy-powerline sur trois lignes, thème dark-neon, sous l’invite d’agy : modèle, contexte et taux de cache, branche git ; quotas Gemini 5h et 7j avec repères de rythme, coût, durée de session, RAM et version ; quotas Anthropic 5h et 7j épuisés, jauges pleines finissant en rouge" width="900">
</p>

<details>
<summary>Thème clair (light-sky)</summary>

<p align="center">
  <img src="../../assets/screenshots/hero-light.png" alt="La même barre dans le thème light-sky, dans une fenêtre claire" width="900">
</p>

</details>

Consultez d’un coup d’œil le modèle utilisé, les quotas Google Gemini (Helium, Hydrogen, Neon, Carbon) et Anthropic (Claude, Sonnet) avec repères de rythme et prévisions d’épuisement, la fenêtre de contexte, les tokens et le coût, l’état de l’agent, la branche Git et bien plus encore. Choisissez les widgets, les thèmes, la disposition et les réglages de la barre dans un éditeur interactif. Une seule commande suffit pour l’installation, sans aucune dépendance.

</div>

## Pourquoi agy-powerline ?

| Fonctionnalité            | Ce que vous obtenez                                                                                                                                                                                                                                  | En savoir plus                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Rythme et prévisions      | Des repères de rythme indiquent si votre quota 5h ou 7j tiendra jusqu’à sa réinitialisation, et `forecast` ajoute quand il s’épuisera à votre rythme actuel                                                                                          | [Guide des quotas](../guides/antigravity-quota.md) · [Calculateur](https://agy-powerline.com/quota-calculator/) |
| Quotas multi-fournisseurs | Les quotas sur 5h et 7j de Google Gemini (Helium, Hydrogen, Neon, Carbon) et Anthropic (Claude, Sonnet) côte à côte, affichés en pourcentage restant ou utilisé                                                                                      | [Référence du payload](../payload.md#quota-buckets)                                                             |
| Contexte, tokens et coût  | La fenêtre de contexte utilisée, ou mesurée face à sa limite de compaction, les tokens et le cache de la session, les tokens du jour, sur 7 ou 30 jours, et la dépense estimée, avec alertes de budget                                               | [Widgets](../configuration.md#widgets) · [Utilisation et coût](../guides/antigravity-usage-and-cost.md)         |
| Suivi de l’agent          | Ce que fait l’agent (y compris un outil qui attend votre approbation), sous-agents et tâches de fond, messages en file d’attente, mode d’approbation et sandbox                                                                                      | [Référence du payload](../payload.md)                                                                           |
| Git, avec liens           | Branche, modifications, avance/retard, worktree et stash, avec des liens cliquables vers le dossier, la branche et le commit, et des chemins raccourcis à la manière de fish                                                                         | [Options des widgets](../configuration.md#widget-options)                                                       |
| Thèmes et dispositions    | 24 thèmes conformes WCAG AA (sombres, clairs et adaptés au daltonisme) pour `pills`, `lines` et `classic`, avec dégradés et 9 styles de jauge                                                                                                        | [Galerie de thèmes](https://agy-powerline.com/themes/)                                                          |
| Éditeur et réglages       | `npx agy-powerline` ouvre un éditeur à double volet avec aperçu en direct, souris, annulation, scénarios d’exemple, largeurs de terminal, onglet Usage en lecture seule et 19 réglages pour toute la barre. Les mêmes réglages dans votre navigateur | [Réglages](https://agy-powerline.com/settings/) · [Configurateur web](https://agy-powerline.com/configure/)     |
| Sécurité et vie privée    | Aucune dépendance à l’exécution, aucun appel réseau, aucune télémétrie, sauvegarde de `settings.json`                                                                                                                                                | [Sécurité](../../SECURITY.md)                                                                                   |
| Multiplateforme           | Fonctionne sous Windows, macOS, Linux et WSL avec diagnostic intégré (`doctor`)                                                                                                                                                                      | [Installation](../install.md) · [Dépannage](../troubleshooting.md)                                              |

## Installation

Vous avez besoin de [Node.js](https://nodejs.org/) 20 ou d’une version ultérieure, ainsi que de l’[interface en ligne de commande Antigravity](https://antigravity.google/docs/cli/overview). Compatible avec Windows, macOS, Linux et WSL ([remarques sur WSL](../install.md#wsl)).

```bash
npx agy-powerline             # installe la barre d’état et ouvre l’éditeur
agy                           # démarre Antigravity
```

Dans un terminal, `npx agy-powerline` installe les scripts (ou met à jour ceux qui ne sont plus à jour tout en conservant votre configuration), configure `settings.json` (après sauvegarde et demande de confirmation avant de remplacer un `statusLine` existant) et ouvre directement l’éditeur avec aperçu en direct. Redémarrez `agy` une fois ensuite. Pour une installation scriptée sans éditeur, utilisez `npx agy-powerline init --yes`. Pour en savoir plus, consultez [le fonctionnement de l’installation](../install.md).

<details>
<summary>Capture : la barre dans une vraie session agy (Windows Terminal)</summary>

<p align="center">
  <img src="../../assets/screenshots/windows.png" alt="agy-powerline sous la zone de saisie d’agy dans Windows Terminal : une courte conversation au-dessus, la barre Pills sur trois lignes en dessous" width="850">
</p>

</details>

### Installer depuis agy

agy-powerline est aussi un plugin agy avec six compétences. Ajoutez-le, puis lancez sa compétence d’installation dans une session `agy` ; elle exécute `init` et `doctor` pour vous :

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

Redémarrez `agy` une fois ensuite. Détails : [la voie du plugin](../install.md#install-from-inside-agy-plugin).

#### Compétences du plugin

Installez le plugin une fois avec `agy plugin install https://github.com/wassim-azi/agy-powerline`, puis appelez n’importe quelle compétence dans une session `agy` via sa commande slash (par ex. `/agy-powerline-setup`) ou en langage naturel :

| Compétence                                                                       | Objectif                                                                                                                                | Quand l’utiliser                                                            | Exemples de demandes                                                                                                   |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [`agy-powerline-setup`](../../skills/agy-powerline-setup/SKILL.md)               | Installer ou mettre à jour la barre d’état et configurer `settings.json`                                                                | Première installation, mise à jour ou activation du mode ASCII              | `/agy-powerline-setup`, « Configure agy-powerline comme barre d’état. »                                                |
| [`agy-powerline-customize`](../../skills/agy-powerline-customize/SKILL.md)       | Changer de thème, préréglage, disposition, forme de pilules, dégradé, ou exporter/importer une configuration                            | Personnalisation visuelle, choix de widgets ou partage de configuration     | `/agy-powerline-customize`, « Passe à un thème clair. », « Utilise le préréglage compact. »                            |
| [`agy-powerline-troubleshoot`](../../skills/agy-powerline-troubleshoot/SKILL.md) | Diagnostiquer et corriger une barre absente, une config invalide, un souci Node/npm, des glyphes Nerd Font ou des particularités OS/WSL | Quand la barre ne s’affiche plus, affiche des carrés ou renvoie des erreurs | `/agy-powerline-troubleshoot`, « Ma barre d’état ne fonctionne plus. », « Répare ma configuration. »                   |
| [`agy-powerline-usage`](../../skills/agy-powerline-usage/SKILL.md)               | Résumer les tokens (aujourd’hui, 7 j, 30 j, 90 j), les taux de cache, la répartition par modèle et les coûts API estimés                | Historique des tokens et estimations de coûts API (Node.js 22.13+)          | `/agy-powerline-usage`, « Combien de tokens ai-je utilisés aujourd’hui ? », « Quel modèle me coûte le plus ? »         |
| [`agy-powerline-quota`](../../skills/agy-powerline-quota/SKILL.md)               | Vérifier les quotas 5 h et hebdomadaires Gemini et tiers, réinitialisations, marqueurs de rythme, prévisions et widgets de quota        | Quota restant en direct, prévisions d’épuisement et widgets de quota        | `/agy-powerline-quota`, « Combien de quota me reste-t-il ? », « Mon quota tiendra-t-il jusqu’à la réinitialisation ? » |
| [`agy-powerline-diagnostics`](../../skills/agy-powerline-diagnostics/SKILL.md)   | Exécuter un contrôle structuré en lecture seule sur Node, les fichiers, la config, `settings.json` et le lanceur                        | Vérification complète de l’installation ou rapport de diagnostic            | `/agy-powerline-diagnostics`, « Fais un bilan de santé. », « Prépare un rapport de diagnostic. »                       |

Ou collez cette instruction dans une session `agy` :

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

L’option `--yes` évite les questions auxquelles agy ne peut pas répondre et remplace toute configuration `statusLine` existante, après sauvegarde de `settings.json`.

Pour un terminal sans police Nerd Font, activez le mode ASCII dès l’installation, avec `npx agy-powerline init --yes --ascii`, ou plus tard (`Settings` via `i` dans `npx agy-powerline`).

<p align="center">
  <img src="../../assets/demo.gif" alt="éditeur interactif d’agy-powerline : ajout du coût de la session en tapant cost, aperçu des préréglages, filtrage des thèmes avec /, comparaison des dispositions Pills, Lines et Classic en direct, styles de jauge dans Settings et tableau de bord d’utilisation de l’onglet Usage, de 7 à 90 jours" width="850">
</p>

## Personnalisation

`npx agy-powerline` ouvre un éditeur qui affiche un aperçu en temps réel de votre barre d’état. Utilisez `←` et `→` pour passer d’un onglet à l’autre (Widgets, Presets, Themes, Layout, Powerline, Settings, Usage) ; `↑` et `↓` pour vous déplacer ; Entrée pour sélectionner ; et `q` pour enregistrer et quitter. Les touches disponibles sont affichées en bas de chaque écran. La liste complète figure dans la [documentation de configuration](../configuration.md#configurator-keys).

Vous préférez le navigateur ? [Composez votre barre dans le navigateur](https://agy-powerline.com/configure/) avec un aperçu en direct, puis téléchargez-la ou importez-la. Partagez votre barre avec `npx agy-powerline export --link`.

Les modifications s’appliquent à une session `agy` en cours lors de l’actualisation suivante.

### Tableau de bord d’utilisation

`npx agy-powerline usage` (ou l’onglet Usage de l’éditeur, `u`) affiche votre consommation de tokens et vos dépenses estimées à partir de vos conversations agy locales : aujourd’hui, 7 et 30 jours, par modèle, une répartition sur 7, 14, 30 ou 90 jours, une carte d’activité sur 155 jours et les budgets de vos widgets d’utilisation. La commande affiche aussi vos quotas 5h et 7j en direct, qu’elle demande à votre agy installé (`agy usage --json` ; `--no-quota` s’en passe). agy-powerline n’ouvre lui-même aucune connexion.

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="Tableau de bord d’utilisation d’agy-powerline : cartes Today, Last 7d et Last 30d avec tokens, coût estimé et taux de cache ; une carte Quotas avec les quotas 5h et 7j actuels de Gemini et des modèles tiers et les dépenses de ce cycle ; une carte Models à côté d’une répartition sur 90 jours ; une carte d’activité façon GitHub à côté d’une carte Highlights avec budgets et rythme" width="850">
</p>

### Préréglages

Choisissez un préréglage comme point de départ, puis personnalisez-le :

| Préréglage | Informations affichées                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| `default`  | Modèle, contexte et Git ; quotas sur 5h et 7j avec leurs réinitialisations sur une deuxième ligne                     |
| `compact`  | Une seule ligne : nom abrégé du modèle, quota le plus proche de sa limite, pourcentage du contexte et Git             |
| `minimal`  | Une seule ligne : nom abrégé du modèle et Git ; contexte et quota n’apparaissent qu’au franchissement de leur seuil   |
| `agent`    | État de l’agent, sous-agents, titre, mode, sandbox ; modèle, contexte %, artefacts, quota le plus proche de sa limite |
| `git`      | Projet, branche, worktree, stash ; nombre de fichiers, lignes modifiées, commit                                       |
| `tokens`   | Tokens du contexte, tokens de la session en entrée et en sortie, cache hit ; tokens du jour et des 7 derniers jours   |
| `quotas`   | Offre et modèle ; quotas sur 5h et 7j côte à côte ; modèles tiers en dessous                                          |
| `full`     | Toutes les informations : session, projet et Git ; contexte, tokens et cache ; les deux quotas                        |

Vous pouvez aussi partir d'une des [configurations prêtes à l'emploi](../guides/statusline-configs.md) : huit barres complètes pour des usages courants, chacune avec un lien vers le configurateur et une commande d'import en une ligne.

### Thèmes

| Fond du terminal        | Thèmes                                                                                                                                                                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sombre                  | `dark-aurora` (par défaut), `dark-ocean`, `dark-ember`, `dark-forest`, `dark-neon`, `dark-mono`, `dark-dracula`, `dark-onyx`, `dark-tokyo-night`, `dark-catppuccin-macchiato`, `dark-catppuccin-frappe`, `dark-catppuccin-mocha`, `dark-nord`, `dark-rose-pine`, `dark-gruvbox`, `dark-everforest` |
| Clair                   | `light-paper`, `light-sky`, `light-sunset`, `light-cream`, `light-gruvbox`, `light-tokyo-night`                                                                                                                                                                                                    |
| Adapté au daltonisme    | `colorblind-dark`, `colorblind-light`                                                                                                                                                                                                                                                              |
| Couleurs personnalisées | `custom` ([mode d’emploi](../configuration.md#custom-theme))                                                                                                                                                                                                                                       |

Prévisualisez tous les thèmes dans la [galerie de thèmes](https://agy-powerline.com/themes/) ou avec `npx agy-powerline theme --gallery`. Pour appliquer un dégradé continu sur chaque ligne, ajoutez un dégradé : `npx agy-powerline gradient <name>` avec `aurora`, `sunset`, `ocean`, `forest`, `neon`, `candy`, `rainbow`, `mono` ou vos propres couleurs ([mode d’emploi](../configuration.md#gradients)).

### Dispositions

**Pills** (par défaut) : capsules de style powerline. Choisissez des formes arrondies, anguleuses, inclinées ou plates, et ajoutez éventuellement une ligne vide entre les lignes de la barre.

<p align="center">
  <img src="../../assets/screenshots/pills-dark.png" alt="Disposition Pills d’agy-powerline avec le thème dark-aurora : modèle, contexte et taux de cache, branche Git ; quota Gemini sur 5h avec repère de rythme et réinitialisation, coût du jour, durée de session et quota Anthropic (Claude/Sonnet) sur 5h ; quota Gemini sur 7j et réinitialisation, RAM, version et quota Anthropic (Claude/Sonnet) sur 7j" width="850">
</p>

<details>
<summary>Sur un terminal clair</summary>

<p align="center">
  <img src="../../assets/screenshots/pills-light.png" alt="Disposition Pills d’agy-powerline avec le thème light-paper sur un terminal clair" width="850">
</p>

</details>

**Lines** : les mêmes informations sous forme de texte coloré classique.

<p align="center">
  <img src="../../assets/screenshots/lines-dark.png" alt="Disposition Lines d’agy-powerline avec le thème dark-aurora sur un terminal sombre" width="850">
</p>

<details>
<summary>Sur un terminal clair</summary>

<p align="center">
  <img src="../../assets/screenshots/lines-light.png" alt="Disposition Lines d’agy-powerline avec le thème light-paper sur un terminal clair" width="850">
</p>

</details>

**Classic** : du texte coloré séparé par des `|`, avec des jauges en blocs, comme `███░│░░░░░`.

<p align="center">
  <img src="../../assets/screenshots/classic-dark.png" alt="Disposition Classic d’agy-powerline avec le thème dark-aurora sur un terminal sombre, avec des jauges de style ramp" width="850">
</p>

<details>
<summary>Sur un terminal clair</summary>

<p align="center">
  <img src="../../assets/screenshots/classic-light.png" alt="Disposition Classic d’agy-powerline avec le thème light-paper sur un terminal clair" width="850">
</p>

</details>

### Langue de la barre

Les mots de la barre elle-même (`7j`, `Réinit`, `rest.`, les unités de `1j 17h`) peuvent s’afficher en français :

```sh
npx agy-powerline init --language fr
```

ou `"language": "fr"` dans `statusline.config.json` (`Settings` via `i` dans l’éditeur interactif). Le nom du modèle, la branche et tout ce qu’envoie agy restent tels quels ; les commandes et l’éditeur interactif restent en anglais. Détails dans la [documentation de configuration](../configuration.md#language).

## Widgets

| Widget                                                           | Informations affichées                                                                                                                   |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `model`                                                          | Modèle utilisé                                                                                                                           |
| `clock`                                                          | Heure locale (format 12h ou 24h réglé sous `clock`)                                                                                      |
| `fiveHourBar`, `weeklyBar`                                       | Quota restant sur 5h/7j sous forme de jauge, avec un [repère de rythme](../configuration.md#quota-pace-marker)                           |
| `fiveHourPct`, `weeklyPct`                                       | Pourcentage de quota restant sur 5h/7j                                                                                                   |
| `fiveHourReset`, `weeklyReset`                                   | Temps restant avant la réinitialisation du quota, ou heure de réinitialisation                                                           |
| `quota`                                                          | Quota le plus proche de sa limite, avec son heure de réinitialisation                                                                    |
| `thirdPartyFiveHour`, `thirdPartyWeekly`                         | Quotas des modèles tiers                                                                                                                 |
| `context`, `contextPct`, `contextTokens`                         | Fenêtre de contexte utilisée : jauge, pourcentage ou nombre de tokens                                                                    |
| `git`                                                            | Branche, modifications non validées et commits en avance ou en retard                                                                    |
| `gitChanges`, `gitFiles`, `gitSha`, `gitStash`, `gitWorktree`    | Lignes ajoutées et supprimées, fichiers indexés/modifiés/non suivis/en conflit, ID du commit, stashes, worktree lié                      |
| `project`, `cwd`                                                 | Dossier du projet et dossier courant                                                                                                     |
| `agent`, `agentState`, `plan`, `sandbox`, `artifacts`, `version` | Agent actif, état de l’agent (avec indicateur de confirmation), offre Antigravity, sandbox, artefacts, version de CLI                    |
| `tasks`, `queue`                                                 | Sous-agents actifs, tâches en arrière-plan et messages en file d’attente                                                                 |
| `mode`                                                           | Mode d’approbation (par exemple `accept-edits`) et mode Vim                                                                              |
| `title`                                                          | Titre de la conversation                                                                                                                 |
| `sessionId`                                                      | ID de la session en cours (8 premiers caractères par défaut ; ID complet avec `"full": true`)                                            |
| `sessionTime`                                                    | Temps écoulé depuis le début de la conversation active                                                                                   |
| `totalTokens`, `cost`, `cacheHit`, `cacheRead`, `cacheCreate`    | Tokens de la session, coût estimé (USD) et utilisation du cache des prompts                                                              |
| `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`        | Tokens utilisés aujourd’hui, sur les 7 derniers jours glissants, dans le cycle de quota actif et sur les 30 derniers jours (Node 22.13+) |
| `costToday`, `costWeek`, `costCycle`, `costMonth`                | Dépenses USD estimées aujourd’hui, sur 7 jours glissants, dans le cycle actif et sur 30 jours, tarifs locaux (Node 22.13+)               |
| `ram`                                                            | Mémoire utilisée sur votre machine                                                                                                       |
| `os`                                                             | Système sur lequel agy tourne : Windows, macOS, Linux ou WSL                                                                             |
| `host`                                                           | Utilisateur courant et nom d’hôte court du système (`alex@devbox`)                                                                       |
| `customText`, `env`, `exec`                                      | Texte personnalisé, variable d’environnement ou résultat d’une [commande shell](../configuration.md#shell-command-widget-exec)           |

Un widget qui n’a rien à afficher se masque automatiquement. Vous pouvez personnaliser sa couleur, le renommer, changer son icône, masquer son libellé ou définir ses propres seuils d’alerte : consultez la [documentation de configuration](../configuration.md).

## Commandes

| Commande                                           | Fonction                                                                                                               |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npx agy-powerline`                                | Installer (si besoin), mettre à jour les scripts et ouvrir l’éditeur                                                   |
| `npx agy-powerline init [--yes]`                   | Installer ou mettre à jour la barre d’état (prend en charge `--preset`, `--yes`, …)                                    |
| `npx agy-powerline preset <name>`                  | Appliquer un préréglage (`--list` pour afficher la liste)                                                              |
| `npx agy-powerline theme <name>`                   | Changer de thème (`--list`, `--gallery`)                                                                               |
| `npx agy-powerline gradient <name>`                | Colorer chaque ligne avec un dégradé (`--list`, `off`)                                                                 |
| `npx agy-powerline layout <pills\|lines\|classic>` | Changer de disposition                                                                                                 |
| `npx agy-powerline caps <style>`                   | Changer la forme des capsules : `round`, `angled`, `slanted`, `flat`                                                   |
| `npx agy-powerline export [file\|--link]`          | Enregistrer la configuration dans un fichier ou créer un lien de partage (`--link`)                                    |
| `npx agy-powerline import <file\|link>`            | Charger une configuration depuis un fichier ou un lien, après avoir montré ce qui change (`--merge`)                   |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | Afficher le tableau local de tokens et coût estimé : jour, 7j, 30j, par modèle, répartition, carte d’activité, budgets |
| `npx agy-powerline doctor`                         | Vérifier l’installation et expliquer les éventuels problèmes                                                           |
| `npx agy-powerline report`                         | Générer un rapport de bogue respectueux de la vie privée                                                               |
| `npx agy-powerline uninstall [--delete]`           | Retirer la barre d’état d’agy (`--delete` supprime aussi ses fichiers)                                                 |
| `npx agy-powerline render --demo`                  | Afficher la barre avec des données d’exemple                                                                           |

Utilisez l’option `--help` avec n’importe quelle commande pour afficher les options disponibles. Pour l’intégration programmatique en Node.js et les schémas JSON (`require("agy-powerline")`), consultez la documentation [Programmatic API](../api.md).

## Serveur MCP

Pour accéder en lecture seule via Model Context Protocol (MCP) à la configuration de votre barre d’état, aux catalogues de widgets et de thèmes, à l’historique d’utilisation local et à un diagnostic sans exécution de processus, utilisez le paquet optionnel de serveur stdio [`agy-powerline-mcp`](../../mcp/README.md). Le guide [How to add an MCP server to Antigravity CLI](../guides/antigravity-cli-mcp-servers.md) détaille son ajout dans agy. Il est référencé dans le MCP Registry officiel sous `io.github.wassim-azi/agy-powerline-mcp` ainsi que sur [Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline).

## Mise à jour

```bash
npx agy-powerline init --yes   # installe les scripts de la nouvelle version
npx agy-powerline doctor       # vérifie que tout est à jour
```

Vos paramètres sont conservés. Redémarrez ensuite `agy`.

## Dépannage

Commencez par exécuter `npx agy-powerline doctor` : cette commande vérifie l’installation et explique comment corriger les problèmes détectés. Retrouvez les problèmes courants et la procédure pour signaler un bogue dans le [guide de dépannage](../troubleshooting.md).

## Confidentialité et sécurité

- **Aucun appel réseau, aucune télémétrie.** Toutes les informations proviennent des données transmises par agy à la barre d’état, de `.git` et de votre système d’exploitation. Le seul lien externe est accessible avec la touche `g` dans l’éditeur interactif, qui ouvre la page GitHub dans votre navigateur. Un test en CI vérifie à chaque modification que la barre d’état ne charge aucun module réseau, n’utilise aucune fonction réseau et ne lance git qu’avec `protocol.allow=never`.
- **Vos paramètres sont protégés.** `init` et `uninstall` sauvegardent `settings.json` et refusent de modifier un fichier qu’ils ne parviennent pas à analyser.
- **Rien ne s’exécute sans que vous l’ayez ajouté.** À l’exception de brèves commandes `git` pour compter les commits en avance ou en retard ainsi que le nombre de fichiers et de lignes des widgets Git que vous ajoutez, les seules commandes exécutées par la barre sont celles des widgets `exec` que vous configurez vous-même.
- **Aucune dépendance à l’exécution**, avec une publication depuis la CI et une [attestation de provenance npm](https://docs.npmjs.com/generating-provenance-statements).

Pour plus de détails, consultez [SECURITY.md](../../SECURITY.md).

## Contribution

Les contributions sont les bienvenues. Commencez par lire [CONTRIBUTING.md](../../.github/CONTRIBUTING.md) (installation de l’environnement de développement, architecture, ajout d’un widget ou d’un thème) et le [Code de conduite](../../.github/CODE_OF_CONDUCT.md). Ouvrez vos pull requests vers la branche `main`. Signalez les bogues dans les [issues GitHub](https://github.com/wassim-azi/agy-powerline/issues) ou partagez vos idées et commentaires dans les [discussions](https://github.com/wassim-azi/agy-powerline/discussions).

Merci à toutes les personnes ayant contribué au projet :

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

Si agy-powerline vous est utile, une ⭐ permet à d’autres utilisateurs d’agy de le découvrir.

## Communauté

- [LINUX DO](https://linux.do) — Communauté open source et développeurs

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## Licence

[MIT](../../LICENSE) © Wassim AZI
