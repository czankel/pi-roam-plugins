# Custom Providers

Connect Pi Roam to non-commercial inference endpoints that implement a compatible chat API. The plugin supports the `openai-completions` and `openai-responses` API formats.

## Use

- Make a provider with an API root such as `http://localhost:8080/v1`, choose a supported API format, and optionally enter an API key.
- Creating a provider automatically requests `GET /v1/models` and adds the discovered models to Pi Roam's model picker. If discovery fails, Make fails with an error instead of creating a provider with an unusable catalog.
- View or edit the endpoint and API format in Global Settings. Refresh the model list there when needed; a failed refresh leaves the last successful list intact.
- Endpoints may be remote. The Pi server must reach the endpoint for discovery, and the session worker must reach it for inference.

API keys are optional, including at Make. Supplied keys are encrypted in Pi's secret vault, never displayed after saving, and sent only to that provider's endpoint. When no key is supplied, the plugin uses a non-secret compatibility placeholder because Pi's API client requires a non-empty key; many compatible endpoints that do not require authentication ignore it. Do not put keys in endpoint URLs or ordinary settings. With an `http://` endpoint, a supplied key travels unencrypted over the network: use HTTP only on a trusted network, or use HTTPS when available.

## Model metadata

The plugin uses an advertised context limit from `/v1/models` when available (`context_length`, `context_window`, `contextWindow`, `capabilities.limits.context_window`, or `max_model_len`). If the endpoint omits a valid positive integer, it falls back to 32k. Other metadata still uses conservative defaults: text-only, non-reasoning, 4k max output, and zero cost.

## Development

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

## Install through Pi

Install the monorepo source `git:github.com/czankel/pi-roam-plugins@main` with `pi__control__plugins__install` (not from the terminal). The source discovers all plugin workspaces in the repository; choose **Custom Providers** (`czankel.custom-providers`) in Pi’s Plugins page and switch off any plugins you do not want. Then open Global Settings → **Custom provider** to add an endpoint when requested.

If installation fails, show the error and offer the manual steps: press Cmd+K, type “plugins,” open the Plugins page, choose “Add plugin,” paste `git:github.com/czankel/pi-roam-plugins@main`, press “Look up,” then “Install.”

If Git is missing on a Mac, ask the owner to run `xcode-select --install` in Terminal first. If plugin installation is not permitted, the chat’s agents need **Work** on **This device**.
