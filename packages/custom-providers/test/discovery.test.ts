import assert from "node:assert/strict";
import test from "node:test";
import { discoverModels, modelsUrl, parseModelsResponse } from "../discovery.ts";

test("modelsUrl appends /models to an API root", () => {
	assert.equal(modelsUrl("http://localhost:8080/v1"), "http://localhost:8080/v1/models");
	assert.equal(modelsUrl("https://llm.example/api"), "https://llm.example/api/v1/models");
});

test("modelsUrl rejects unsupported protocols and embedded credentials", () => {
	assert.throws(() => modelsUrl("file:///tmp/model"), /http or https/);
	assert.throws(() => modelsUrl("https://user:pass@example.test/v1"), /credentials/);
});

test("parseModelsResponse filters invalid and duplicate IDs and sorts the result", () => {
	assert.deepEqual(
		parseModelsResponse({
			data: [{ id: "zeta" }, { id: "alpha" }, { id: "alpha" }, {}, { id: " " }],
		}),
		[
			{ id: "alpha", name: "alpha" },
			{ id: "zeta", name: "zeta" },
		],
	);
});

test("parseModelsResponse uses advertised context metadata and skips invalid values", () => {
	assert.deepEqual(
		parseModelsResponse({
			data: [
				{ id: "top-level", context_length: 1_048_576 },
				{ id: "nested", capabilities: { limits: { context_window: 131_072 } } },
				{ id: "vllm", max_model_len: 65_536 },
				{ id: "invalid", context_length: 0, max_model_len: "32768" },
				{ id: "default" },
			],
		}),
		[
			{ id: "default", name: "default" },
			{ id: "invalid", name: "invalid", contextWindow: 32_768 },
			{ id: "nested", name: "nested", contextWindow: 131_072 },
			{ id: "top-level", name: "top-level", contextWindow: 1_048_576 },
			{ id: "vllm", name: "vllm", contextWindow: 65_536 },
		],
	);
});

test("model discovery sends an optional bearer key only when provided", async () => {
	let authorization: string | null | undefined;
	const fetcher = async (_url: string | URL | Request, init?: RequestInit) => {
		authorization = new Headers(init?.headers).get("authorization");
		return new Response(JSON.stringify({ data: [] }), { status: 200 });
	};
	await discoverModels("http://localhost:8080/v1", fetcher, "test-secret");
	assert.equal(authorization, "Bearer test-secret");
	await discoverModels("http://localhost:8080/v1", fetcher);
	assert.equal(authorization, null);
});

test("network failures report a safe connection code rather than only fetch failed", async () => {
	const fetcher = async () => {
		throw new TypeError("fetch failed", {
			cause: Object.assign(new Error("internal host detail"), { code: "ECONNREFUSED" }),
		});
	};
	await assert.rejects(discoverModels("http://localhost:8080/v1", fetcher), {
		message: /Could not reach the model endpoint \(ECONNREFUSED\)/,
	});
});

test("parseModelsResponse distinguishes invalid catalogs from empty catalogs", () => {
	assert.deepEqual(parseModelsResponse({ data: [] }), []);
	assert.throws(() => parseModelsResponse({ nope: [] }), /invalid model list/);
	assert.throws(() => parseModelsResponse({ data: [{}] }), /no usable model IDs/);
});
