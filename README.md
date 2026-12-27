# Pi Roam plugins by czankel

A monorepo for independently selectable Pi Roam plugins. Each plugin lives in its own workspace under `packages/` and has its own `plugin.json`, package metadata, README and changelog. The root `chord.plugins` manifest discovers the workspaces as separate plugins; each has its own plugin identity and can be switched on or off independently in Pi.

## Plugins

- **Custom Providers** — `czankel.custom-providers` in `packages/custom-providers/`: discover models from compatible API endpoints and add them to Pi Roam’s model picker.

New plugins can be added as additional workspaces under `packages/`, with a unique plugin identity and their own manifest. Pi Roam uses each plugin’s `plugin.json` plus the root Chord `plugins` list; `pi-package` metadata and `settings.json` extension filters from other Pi extension systems do not apply here.

## Install through Pi

Install the repository source in Pi Roam; the source discovers all plugin workspaces in this repository. Then choose which plugins to enable in the Plugins page. The install itself is repository-wide; Pi’s plugin switches let users enable or disable each discovered plugin independently.

1. Ask Pi to install `git:github.com/czankel/pi-roam-plugins@main` with `pi__control__plugins__install` (not from the terminal).
2. Check `pi__control__plugins__list` for the discovered plugin names. Enable the plugins you want and switch off those you do not.
3. For Custom Providers, open Global Settings → **Custom provider** and add an endpoint only when requested.

If installation fails, show the error and offer the manual steps: press Cmd+K, type “plugins,” open the Plugins page, choose “Add plugin,” paste `git:github.com/czankel/pi-roam-plugins@main`, press “Look up,” then “Install.”

If Git is missing on a Mac, ask the owner to run `xcode-select --install` in Terminal first. If plugin installation is not permitted, the chat’s agents need **Work** on **This device**.

### Install only one plugin from a local checkout

Pi Roam’s Git source install adds the repository as a source and discovers every plugin it lists; there is no Git-source subdirectory filter. To install one plugin from a clone, install its absolute plugin-folder path as a local source, for example `<clone-path>/packages/custom-providers/`. Alternatively, install the repository source once and turn off the plugins you do not want in Pi’s Plugins page.

### Install one plugin from npm

Each workspace is a standalone plugin package and carries the `pi-roam-plugin` keyword. After a workspace is published, it can be installed on its own with `pi__control__plugins__install` using its npm package name (currently `czankel-custom-providers`). The npm package is not published yet.

## Development

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

The root `package.json` declares the workspaces and the Chord plugin folders. Workspace-level package metadata and plugin files are under `packages/<plugin>/`.
