## [0.1.0]

### Added

- Create providers for endpoints supporting `openai-completions` or `openai-responses`; view and edit endpoint settings in Global Settings.
- Discover model IDs with `GET /v1/models` automatically when creating a provider, refresh the catalog later, and use discovered models through Pi Roam's model picker.
- Use each model's advertised context window when the compatible model-list response provides one; retain 32k as a fallback.
- Support optional API keys stored in Pi's encrypted secret vault; keys can be set at Make or edited later in provider Settings.
