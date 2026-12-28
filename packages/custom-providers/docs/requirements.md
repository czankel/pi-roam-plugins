# Custom provider — requirements and final behavior

## Purpose

Add custom model endpoints for non-commercial use to Pi Roam’s standard model picker. An endpoint may run on this machine, on a LAN, or remotely. It must expose a compatible model-list API and one of the supported chat APIs.

## Supported behavior

- Discover models from `GET /v1/models` (the `/v1` path is added when it is absent).
- Support exactly these API choices, shown in the UI by their identifiers:
  - `openai-completions`
  - `openai-responses`
- Populate the normal model picker from discovered model IDs.
- Allow an optional API key at creation, or let the owner add, replace, or clear it later in provider Settings.
- Store API keys through Pi’s encrypted Secrets vault—not in ordinary provider settings or in the endpoint URL.
- Use a supplied key for discovery and subsequent inference requests. If no key is supplied, model discovery is unauthenticated. Pi’s inference client rejects an empty API key before making a request, so the keyless inference path uses the non-secret placeholder `custom-provider`.
- Reject invalid/unsupported URL schemes and credentials embedded in endpoint URLs. Discovery has a timeout, filters invalid and duplicate model IDs, and sorts the usable IDs.
- A failed discovery prevents creation; a successful empty model list is allowed.
- Warn when a saved or newly entered key will be sent to an `http://` endpoint, since HTTP does not encrypt it in transit.

## UI requirements and final layout

### Provider heading

Use the standard thing-page heading, with the provider instance’s name and symbol, the kind label **Custom provider**, and its location (for example, **in Global**). The status appears with the heading:

- Green dot + **Signed in** after a successful model-list refresh.
- Warning-colored dot + **Not connected** when there has not been a successful refresh.

This status reflects the last successful `/v1/models` refresh; it is not a live health check of a chat completion request.

### Make form

Show these fields in a row list:

1. **API root URL**
2. **API key** (masked; optional; blank is accepted)
3. **API** picker with `openai-completions` and `openai-responses`

Explain that models are discovered automatically from `GET /v1/models` and supplied keys are stored in Pi’s encrypted vault. Show the HTTP-in-transit warning when a key is entered for an `http://` URL. Do not require an API key to create a provider.

### Provider Settings

Order the contents as follows:

1. **Models** row.
2. **Models last refreshed** row, including **Refresh models** when the action is available. Do not repeat the refresh timestamp as a separate “Model list refreshed…” status.
3. **Connection** section:
   - **Base URL** field.
   - When the connection settings have unsaved changes, show the endpoint-change note and a **Save** button beneath the Base URL area. The button is right-aligned. Its final label is **Save** (not “Save endpoint” or “Save base URL”).
   - The API format picker, retaining the two exact supported values.
   - **API key** field (masked). If there is no saved key, show **No API key is saved** in the field rather than a separate status line. If a key exists, invite entry of a replacement without revealing the saved value.
   - A muted field comment: “An API key is optional and is stored in Pi’s encrypted vault.”
   - Show the HTTP warning when a key is present or being entered for an `http://` URL.
   - Show **Save API key** only when a new key has been entered; show **Clear API key** only when one is saved.

Changing the normalized Base URL clears the saved key and discovered catalog; the user must refresh models afterward. Replacing or clearing the key does not reset/restart the endpoint connection. Refresh models if the key changes which models the endpoint exposes.

## Catalog and model defaults

Discovered IDs are used as both model IDs and display names. The implementation uses a valid advertised context size from the model-list response when present (`context_length`, `context_window`, `contextWindow`, `capabilities.limits.context_window`, or `max_model_len`); otherwise it falls back to a 32,000-token context window. Other defaults are text input, no reasoning support, a 4,096-token output limit, and zeroed cost metadata.

## Verification

The monorepo’s formatting, TypeScript, Biome, and plugin checks pass; all seven discovery tests pass. Pi discovers and loads the `czankel.custom-providers` workspace from the monorepo root without page errors. Plugin checking reports a non-blocking tool-name word-segmentation warning for `custom-providers` in its `plugin.json`.

## Plugin identity

The plugin is `czankel.custom-providers`, in the `packages/custom-providers/` workspace of the `czankel/pi-roam-plugins` monorepo. Its workspace package is `czankel-custom-providers`. The previous `czankel.local-providers` source was removed; Pi retains data after source removal, but this plugin does not adopt old-kind provider things or their catalog/key references. No migration is included.
