import { arr, bool, EpochMs, editor, method, num, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { type ModelId, ModelProvider, type ProviderTypeId } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { customProvidersPlugin } from "./plugin.ts";

/** The two API formats supported by this provider. */
export const OpenAiApi = oneOf("openai-completions", "openai-responses");
export type OpenAiApi = "openai-completions" | "openai-responses";

/** Endpoint settings: an API root (usually ending in /v1) and a supported API format. */
export const EndpointSettings = obj({
	baseUrl: str({ min: 1, max: 2000 }),
	api: OpenAiApi,
});

/** A Make input may include an optional key; it is stored only in Pi's secret vault. */
export const EndpointInput = obj({
	baseUrl: str({ min: 1, max: 2000 }),
	api: OpenAiApi,
	apiKey: opt(str({ max: 4000 })),
});

/** A discovered model's pi-ai definition and its picker metadata. */
export const EndpointModel = obj({
	id: str(),
	name: str(),
	api: OpenAiApi,
	provider: str(),
	baseUrl: str(),
	reasoning: bool(),
	input: arr(str()),
	cost: obj({ input: num(), output: num(), cacheRead: num(), cacheWrite: num() }),
	contextWindow: num(),
	maxTokens: num(),
});

/** The persisted endpoint and latest successful catalog. */
export type EndpointModel = Static<typeof EndpointModel>;

export const EndpointCatalog = obj({
	baseUrl: str(),
	api: OpenAiApi,
	models: arr(EndpointModel),
	refreshedAt: EpochMs,
});

/** Model provider for a configurable endpoint using a supported compatible API. */
export type EndpointCatalog = Static<typeof EndpointCatalog>;

export const CustomProviderKind = customProvidersPlugin.thing("provider", {
	implements: ModelProvider,
	version: 4,
	make: { atLeast: editor, for: "people" },
	state: { endpoint: str(), modelApi: OpenAiApi, apiKeyConfigured: bool() },
	methods: {
		setEndpoint: method(EndpointSettings),
		setApiKey: method(obj({ apiKey: str({ max: 4000 }) })),
	},
	ticks: {
		configure: {
			label: messages.message("tickConfigure"),
			gives: ["endpoint", "modelApi", "apiKeyConfigured", "setEndpoint", "setApiKey"],
			atLeast: editor,
		},
	},
	input: EndpointInput,
});

export type EndpointInput = Static<typeof EndpointInput>;
export const CUSTOM_PROVIDER_TYPE = "openai" as ProviderTypeId;
export type CustomModelId = ModelId;
