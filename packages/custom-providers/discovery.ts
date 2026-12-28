/** Helpers for discovering models from an endpoint with a compatible model-list API. */

export type DiscoveredModel = { id: string; name: string; contextWindow?: number };

/**
 * Normalize a model endpoint's API root (usually ending in `/v1`) and return the
 * standard `/v1/models` URL. Credentials in URLs are rejected deliberately.
 */
export function modelsUrl(baseUrl: string): string {
	let url: URL;
	try {
		url = new URL(baseUrl);
	} catch {
		throw new Error("Enter a valid http(s) endpoint URL.");
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("The endpoint must use http or https.");
	}
	if (url.username || url.password) {
		throw new Error("Do not put credentials in the endpoint URL.");
	}
	url.hash = "";
	url.search = "";
	url.pathname = url.pathname.replace(/\/+$/, "");
	if (!url.pathname.endsWith("/v1")) url.pathname += "/v1";
	url.pathname += "/models";
	return url.toString();
}

/** A positive safe integer from a model's advertised context metadata. */
function contextWindowOf(model: unknown): number | undefined {
	const property = (value: unknown, key: string): unknown =>
		typeof value === "object" && value !== null && key in value ? value[key as keyof typeof value] : undefined;
	const limits = property(property(model, "capabilities"), "limits");
	for (const value of [
		property(model, "context_length"),
		property(model, "context_window"),
		property(model, "contextWindow"),
		property(limits, "context_window"),
		property(model, "max_model_len"),
	]) {
		const parsed =
			typeof value === "number"
				? value
				: typeof value === "string" && /^\d+$/.test(value)
					? Number(value)
					: Number.NaN;
		if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
	}
	return undefined;
}

/** Parse and validate the standard `{ data: [{ id }] }` model-list response. */
export function parseModelsResponse(value: unknown): DiscoveredModel[] {
	if (typeof value !== "object" || value === null || !("data" in value) || !Array.isArray(value.data)) {
		throw new Error("The endpoint returned an invalid model list (expected a data array).");
	}
	const seen = new Set<string>();
	const models: DiscoveredModel[] = [];
	for (const item of value.data) {
		if (typeof item !== "object" || item === null || !("id" in item) || typeof item.id !== "string") continue;
		const id = item.id.trim();
		if (!id || seen.has(id)) continue;
		seen.add(id);
		const contextWindow = contextWindowOf(item);
		models.push({ id, name: id, ...(contextWindow === undefined ? {} : { contextWindow }) });
	}
	if (value.data.length > 0 && models.length === 0) {
		throw new Error("The endpoint returned a model list with no usable model IDs.");
	}
	return models.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** The low-level network error code, without echoing a URL or any other potentially sensitive text. */
function networkErrorCode(error: unknown): string | undefined {
	let current: unknown = error;
	for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
		if ("code" in current && typeof current.code === "string") return current.code;
		if (!("cause" in current)) break;
		current = current.cause;
	}
	return undefined;
}

/** Fetch the compatible model list from `/v1/models`. */
export async function discoverModels(
	baseUrl: string,
	fetcher: typeof fetch = fetch,
	apiKey?: string,
): Promise<DiscoveredModel[]> {
	let response: Response;
	try {
		response = await fetcher(modelsUrl(baseUrl), {
			headers: {
				accept: "application/json",
				...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
			},
			signal: AbortSignal.timeout(15_000),
		});
	} catch (error) {
		const code = networkErrorCode(error);
		throw new Error(
			`Could not reach the model endpoint${code ? ` (${code})` : ""}. Check that the Pi server can access the URL and that the server is listening on its network interface.`,
		);
	}
	if (!response.ok) throw new Error(`Model discovery failed (HTTP ${response.status}).`);
	let body: unknown;
	try {
		body = await response.json();
	} catch {
		throw new Error("The endpoint returned invalid JSON for its model list.");
	}
	return parseModelsResponse(body);
}
