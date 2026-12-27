import type { Provider } from "@earendil-works/pi-roam/v1";
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { openAICompletionsApi, openAIResponsesApi, type ProviderStreams } from "@earendil-works/pi-roam/v1/worker";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { CUSTOM_PROVIDER_TYPE, CustomProviderKind } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, CustomProviderKind);
	self.contribute(ModelProviderCode, [{ kind: CustomProviderKind.name, load: async () => customProvider() }]);
});

/** Dispatch model requests through the endpoint API selected for each discovered model. */
function customProvider(): Provider {
	const streams = new Map<string, ProviderStreams>();
	const of = (api: string): ProviderStreams => {
		let value = streams.get(api);
		if (!value) {
			if (api === "openai-completions") value = openAICompletionsApi();
			else if (api === "openai-responses") value = openAIResponsesApi();
			else throw new Error(`Unsupported API format: ${api}`);
			streams.set(api, value);
		}
		return value;
	};
	return {
		id: CUSTOM_PROVIDER_TYPE,
		name: "Custom Provider",
		auth: { apiKey: { name: "Custom endpoint key", resolve: async () => undefined } },
		chatApis: ["openai-completions", "openai-responses"],
		getModels: () => [],
		stream: (model, context, options) => of(model.api).stream(model, context, options),
		streamSimple: (model, context, options) => of(model.api).streamSimple(model, context, options),
	};
}
