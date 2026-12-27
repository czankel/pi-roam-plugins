import { customProvidersPlugin } from "./plugin.ts";

export const messages = customProvidersPlugin.messages({
	en: {
		title: "Custom provider",
		tickConfigure: "Configure endpoint and API key",
	},
});
