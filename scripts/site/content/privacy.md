# Privacy Policy

Effective December 11, 2026.

This policy covers agy-powerline.com and the agy-powerline package (the status line and the CLI). The website uses Google Analytics to count visits and copy-button clicks. agy-powerline itself has no analytics and collects nothing about you.

agy-powerline is an open-source project maintained by [Wassim AZI](https://github.com/wassim-azi). There is no company, account system or mailing list behind it, and nothing is sold.

## This website

- **Google Analytics, on this website only.** Every page of agy-powerline.com loads Google Analytics 4 (Google's `gtag.js`) when you open it. It sets Google Analytics cookies and sends Google the page you view, the page you came from, your browser, device, screen size, language, approximate location, and Core Web Vitals timings (`LCP`, `CLS`, `INP`), so we can see how many people visit, which pages they read, and how fast pages load and respond. When you press a Copy button, it also sends an event that names only the kind of button: the install command, another command or a code block on a page, or the configurator's Copy JSON, Copy command or Copy share link. What you copied, your config and your share link are never sent. Google handles this data under the [Google Privacy Policy](https://policies.google.com/privacy). The status line and the CLI never load it.
- **No advertising.** The site denies Google's advertising storage and ad user data by default, and turns off Google Signals and ad personalization. Visit counts are not used for ads, and the site shows none.
- **Nothing else loads from other sites.** Apart from Google Analytics, every page carries its own scripts and uses the site's own stylesheet, and a Content Security Policy stops it from loading anything from any other domain: no web fonts, no images, no other scripts from elsewhere. Links to GitHub and npm open those sites only when you click them.
- **One setting in your browser, if you choose one.** When you press System, Light or Dark at the top of a page, your browser stores that choice under `agy-powerline-theme` (local storage), so the next page opens the same way. It never leaves your browser. Clear it with your browser's site data.
- **The configurator works in your browser.** The bar you build, and a config you paste or load, stay on the page. A share link keeps your config after the `#` in the address, a part browsers never send to a server and that this site strips from Google Analytics (`page_location`). Downloading the config writes a file on your computer and sends nothing.
- **The quota calculator** works in your browser too, and stores nothing.
- **No forms, no accounts.** The site has no sign-up, no comments and no contact form, so it never asks for your name or email.

The site is hosted on GitHub Pages. Like any web host, GitHub receives the usual request details (such as your IP address) when you open a page, under the [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). agy-powerline doesn't receive or read them.

## The status line and the CLI

agy-powerline makes no network requests and has no telemetry or analytics: Google Analytics is only on this website. It reads the session data agy sends it, its own config and your project's `.git` folder, and keeps a local problem log that you can read, clear or turn off. It never prints, logs or saves your email, and never logs, caches, dumps or forwards your session and conversation IDs to `exec` commands (they are read in memory only if you opt into the `sessionId` widget). The [Security](../../../SECURITY.md) page lists every file it reads and writes and every process it starts.

`npx agy-powerline report` writes a bug report on your computer. It leaves your computer only if you paste or attach it somewhere yourself.

Installing the package downloads it from the npm registry (or from GitHub, for a release archive or the agy plugin). Those downloads are handled by npm and GitHub under their own privacy policies, as for any package.

## GitHub issues

Questions, bugs and ideas go to [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues). What you write there is public and stays under [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). Leave out anything you'd rather keep private, and report security problems privately as [SECURITY.md](../../../SECURITY.md) explains.

## Your choices

- **Block or delete the analytics cookies.** Your browser's settings, a content blocker or Google's [opt-out add-on](https://tools.google.com/dlpage/gaoptout) keep Google Analytics from running. Every page works the same without it.
- **Clear what your browser keeps.** Clearing this site's data removes the theme choice and any Google Analytics cookies.
- **Ask about your data.** The site's analytics data sits in Google Analytics, where it isn't tied to your name or email. For a question or a request about it, open a [GitHub issue](https://github.com/wassim-azi/agy-powerline/issues).

## Children

The site and the package are made for developers and don't knowingly collect anything about children.

## Changes to this policy

When the site or the package changes what it collects, this page changes with it and its effective date moves. Every past version is in the project's [Git history](https://github.com/wassim-azi/agy-powerline/commits/main/scripts/site/content/privacy.md).

## Questions

Ask in [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues). The [Terms of Service](terms.md) cover using the site and the package.
