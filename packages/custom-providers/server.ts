import {
	defineFacet,
	eq,
	json,
	method,
	obj,
	queries,
	query,
	str,
	ThingId,
	type ThingId as ThingIdType,
} from "@earendil-works/pi-roam/v1";
import {
	DEFAULT_PROMPT_CACHE,
	type ModelInfo,
	type ModelProviderInfo,
	type ModelsRefreshedAt,
	PromptCache,
} from "@earendil-works/pi-roam/v1/providers";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { ModelDefinitions, ModelRows, modelRows, setPromptCache } from "@earendil-works/pi-roam/v1/server/providers";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { CUSTOM_PROVIDER_TYPE, CustomProviderKind, EndpointCatalog, type EndpointModel } from "./contract.ts";
import { type DiscoveredModel, discoverModels, modelsUrl } from "./discovery.ts";
import { customProvidersPlugin } from "./plugin.ts";

const KeyTokens = customProvidersPlugin.table("key-tokens", {
	version: 1,
	columns: { provider: ThingId, token: str() },
	key: ["provider"],
});

const Rows = customProvidersPlugin.table("catalogs", {
	version: 1,
	columns: { provider: ThingId, catalog: json(EndpointCatalog, { version: 1 }) },
	key: ["provider"],
});

/** The server-side persistent endpoint/catalog store. */
export const CatalogStore = customProvidersPlugin.local("catalog-store", {
	version: 2,
	params: {},
	members: {
		read: method(obj({ provider: ThingId }), EndpointCatalog),
		write: method(obj({ provider: ThingId, catalog: EndpointCatalog })),
		remove: method(obj({ provider: ThingId })),
		keyToken: method(obj({ provider: ThingId }), str()),
		setKeyToken: method(obj({ provider: ThingId, token: str() })),
		removeKeyToken: method(obj({ provider: ThingId })),
		catalogs: queries(EndpointCatalog, { byProvider: obj({ provider: ThingId }) }),
		keyTokens: queries(str(), { byProvider: obj({ provider: ThingId }) }),
	},
});

const EMPTY: EndpointCatalog = {
	baseUrl: "",
	api: "openai-completions",
	models: [],
	refreshedAt: 0 as EndpointCatalog["refreshedAt"],
};
const CatalogRows = customProvidersPlugin.local("model-rows", {
	version: 1,
	params: { provider: ThingId },
	members: { rows: ModelRows },
});

const PromptCacheValue = customProvidersPlugin.thingValue(CustomProviderKind, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

const COMPATIBILITY_API_KEY = "custom-provider";

function infoOf(models: EndpointModel[]): ModelInfo[] {
	return models.map((model) => ({
		model: model.id as ModelInfo["model"],
		name: model.name,
		reasoning: model.reasoning,
		thinkingLevels: ["off"],
		contextWindow: model.contextWindow,
		cost: model.cost,
	}));
}

function normalizedApiRoot(baseUrl: string): string {
	return modelsUrl(baseUrl).replace(/\/models$/, "");
}

function modelsFor(discovered: DiscoveredModel[], api: EndpointCatalog["api"], baseUrl: string): EndpointModel[] {
	return discovered.map(({ id, name, contextWindow }) => ({
		id,
		name,
		api,
		provider: CUSTOM_PROVIDER_TYPE,
		baseUrl,
		reasoning: false,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: contextWindow ?? 32_000,
		maxTokens: 4_096,
	}));
}

function displayName(baseUrl: string): string {
	try {
		const url = new URL(baseUrl);
		return `Custom · ${url.origin}${url.pathname}`;
	} catch {
		return "Compatible API endpoint";
	}
}

export default defineFacet((host, self) => {
	host.serve(CatalogRows, ({ provider }, object) => {
		const store = object.get(CatalogStore, {});
		const row = object.liveQuery(store.catalogs.byProvider, { provider }, { first: 1 });
		const catalog = object.derive([row], ([result]) => result.rows[0] ?? EMPTY);
		const infos = object.derive([catalog], ([value]) => infoOf(value.models));
		return { rows: modelRows(object, infos) };
	});

	host.serve(CatalogStore, (_params, object) => {
		const rows = object.table(Rows);
		const keyTokens = object.table(KeyTokens);
		return {
			read: ({ provider }, ctx) =>
				object.tx(async (tx) => (await tx.get(rows, { provider }))?.catalog ?? EMPTY, ctx),
			write: ({ provider, catalog }, ctx) =>
				object.tx(async (tx) => {
					tx.put(rows, { provider, catalog });
					return null;
				}, ctx),
			remove: ({ provider }, ctx) =>
				object.tx(async (tx) => {
					tx.delete(rows, { provider });
					return null;
				}, ctx),
			keyToken: ({ provider }, ctx) =>
				object.tx(async (tx) => (await tx.get(keyTokens, { provider }))?.token ?? "", ctx),
			setKeyToken: ({ provider, token }, ctx) =>
				object.tx(async (tx) => {
					tx.put(keyTokens, { provider, token });
					return null;
				}, ctx),
			removeKeyToken: ({ provider }, ctx) =>
				object.tx(async (tx) => {
					tx.delete(keyTokens, { provider });
					return null;
				}, ctx),
			catalogs: object.queries(
				rows,
				{ map: ({ catalog }) => catalog },
				{
					byProvider: ({ provider }: { provider: ThingIdType }) =>
						query(Rows).where((row) => eq(row.provider, provider)),
				},
			),
			keyTokens: object.queries(
				keyTokens,
				{ map: ({ token }) => token },
				{
					byProvider: ({ provider }: { provider: ThingIdType }) =>
						query(KeyTokens).where((row) => eq(row.provider, provider)),
				},
			),
		};
	});

	thingServer(host, CustomProviderKind, {
		values: [PromptCacheValue],
		implement: ({ thing: provider, self: thing }) => {
			const store = thing.get(CatalogStore, {});
			const row = thing.liveQuery(store.catalogs.byProvider, { provider }, { first: 1 });
			const catalog = thing.derive([row], ([result]) => result.rows[0] ?? EMPTY);
			const keyTokenRows = thing.liveQuery(store.keyTokens.byProvider, { provider }, { first: 1 });
			const keyToken = thing.derive([keyTokenRows], ([result]) => result.rows[0] ?? "");
			const apiKeyConfigured = thing.derive([keyToken], ([token]) => token !== "");
			const secrets = thing.get(Secrets, {});
			const models = thing.get(CatalogRows, { provider }).rows;
			const promptCache = PromptCacheValue.at(thing, provider);
			const modelsRefreshedAt = thing.derive(
				[catalog],
				([value]): ModelsRefreshedAt =>
					value.refreshedAt > 0 ? { kind: "refreshed", at: value.refreshedAt } : { kind: "never" },
			);
			return {
				endpoint: () => thing.derive([catalog], ([value]) => value.baseUrl),
				modelApi: () => thing.derive([catalog], ([value]) => value.api),
				apiKeyConfigured: () => apiKeyConfigured,
				setEndpoint: async ({ baseUrl, api }, ctx) => {
					const normalized = normalizedApiRoot(baseUrl);
					const current = await store.read({ provider }, ctx);
					if (normalized !== current.baseUrl) {
						const token = await store.keyToken({ provider }, ctx);
						if (token !== "") {
							await store.removeKeyToken({ provider }, ctx);
							await secrets.remove({ thing: provider, token }, ctx);
						}
					}
					await store.write(
						{
							provider,
							catalog: {
								...current,
								baseUrl: normalized,
								api,
								models: [],
								refreshedAt: 0 as EndpointCatalog["refreshedAt"],
							},
						},
						ctx,
					);
					return null;
				},
				setApiKey: async ({ apiKey }, ctx) => {
					const previous = await store.keyToken({ provider }, ctx);
					if (apiKey === "") {
						await store.removeKeyToken({ provider }, ctx);
						if (previous !== "") await secrets.remove({ thing: provider, token: previous }, ctx);
						return null;
					}
					const value = new TextEncoder().encode(apiKey);
					let token: string;
					try {
						token = await secrets.put({ thing: provider, value }, ctx);
					} finally {
						value.fill(0);
					}
					try {
						await store.setKeyToken({ provider, token }, ctx);
					} catch (error) {
						await secrets.remove({ thing: provider, token }, ctx);
						throw error;
					}
					if (previous !== "") await secrets.remove({ thing: provider, token: previous }, ctx);
					return null;
				},
				info: thing.derive(
					[catalog],
					([value]): ModelProviderInfo => ({
						providerType: CUSTOM_PROVIDER_TYPE,
						providerName: value.baseUrl ? displayName(value.baseUrl) : "Compatible API endpoint",
						method: "api_key",
						status: "signedIn",
						catalog: { kind: "listed" },
					}),
				),
				models: thing.list("models", models).value,
				authorize: async (_args, ctx) => {
					const value = catalog.value;
					if (!value.baseUrl) throw new Error("The endpoint is not configured.");
					const token = await store.keyToken({ provider }, ctx);
					const apiKey =
						token === ""
							? COMPATIBILITY_API_KEY
							: await withSecret(
									secrets,
									{ thing: provider, token },
									(bytes) => new TextDecoder().decode(bytes),
									ctx,
								);
					return {
						auth: { apiKey, baseUrl: value.baseUrl },
						source: token === "" ? "Unauthenticated endpoint" : "API key",
					};
				},
				signInAgain: async () => {
					throw new Error("Enter or replace the API key in Configure.");
				},
				modelsRefreshedAt,
				refreshModels: async (_args, ctx) => {
					const current = await store.read({ provider }, ctx);
					if (!current.baseUrl) throw new Error("The endpoint is not configured.");
					const token = await store.keyToken({ provider }, ctx);
					const apiKey =
						token === ""
							? undefined
							: await withSecret(
									secrets,
									{ thing: provider, token },
									(bytes) => new TextDecoder().decode(bytes),
									ctx,
								);
					const discovered = await discoverModels(current.baseUrl, fetch, apiKey);
					const models = modelsFor(discovered, current.api, current.baseUrl);
					await store.write(
						{
							provider,
							catalog: { ...current, models, refreshedAt: Date.now() as EndpointCatalog["refreshedAt"] },
						},
						ctx,
					);
					return null;
				},
				promptCache: promptCache.value,
				setPromptCache: (change, ctx) => setPromptCache(promptCache, change, ctx),
			};
		},
		making: async ({ thing: provider, input }, ctx) => {
			const baseUrl = normalizedApiRoot(input.baseUrl);
			const apiKey = input.apiKey ?? "";
			const discovered = await discoverModels(baseUrl, fetch, apiKey || undefined);
			const store = await ctx.get(CatalogStore, {});
			let token = "";
			if (apiKey !== "") {
				const value = new TextEncoder().encode(apiKey);
				try {
					token = await (await ctx.get(Secrets, {})).put({ thing: provider, value }, ctx);
				} finally {
					value.fill(0);
				}
			}
			try {
				await store.write(
					{
						provider,
						catalog: {
							baseUrl,
							api: input.api,
							models: modelsFor(discovered, input.api, baseUrl),
							refreshedAt: Date.now() as EndpointCatalog["refreshedAt"],
						},
					},
					ctx,
				);
				if (token !== "") await store.setKeyToken({ provider, token }, ctx);
			} catch (error) {
				await store.removeKeyToken({ provider }, ctx);
				await store.remove({ provider }, ctx);
				if (token !== "") await (await ctx.get(Secrets, {})).remove({ thing: provider, token }, ctx);
				throw error;
			}
		},
		deleted: async (provider, ctx) => {
			const store = await ctx.get(CatalogStore, {});
			const token = await store.keyToken({ provider }, ctx);
			await store.removeKeyToken({ provider }, ctx);
			if (token !== "") await (await ctx.get(Secrets, {})).remove({ thing: provider, token }, ctx);
			await store.remove({ provider }, ctx);
		},
	});

	self.contribute(ModelDefinitions, [
		{
			kind: CustomProviderKind.name,
			definition: async (provider, model, ctx) => {
				const catalog = await (await ctx.get(CatalogStore, {})).read({ provider }, ctx);
				return catalog.models.find((item) => item.id === model);
			},
		},
	]);
});
