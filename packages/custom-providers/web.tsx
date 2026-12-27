import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, type InputOf, Translations } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	InputRow,
	type MakeProps,
	NeurologyIcon,
	PickRow,
	RowHeading,
	RowList,
	RowNote,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useComponent,
	useMakeState,
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, ModelsRow } from "@earendil-works/pi-roam/v1/web/providers";
import { type ComponentType, useEffect, useState } from "react";
import { CustomProviderKind, type OpenAiApi } from "./contract.ts";
import { modelsUrl } from "./discovery.ts";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	thingPage(self, CustomProviderKind, {
		title: messages.message("title"),
		icon: NeurologyIcon,
		views: [],
		configuration: true,
		make: { component: customProviderMake },
		settings: { component: CustomProviderSettings, read: ["info", "models", "modelsRefreshedAt"] },
		status: { component: CustomProviderStatus, read: ["modelsRefreshedAt"] },
	});
	self.contribute(Translations, messages.translations);
});

/** Make form for a compatible endpoint with an optional API key. */
const customProviderMake: ComponentType<MakeProps<InputOf<typeof CustomProviderKind>>> = ({
	onState,
	blocked,
	prefill,
}) => {
	const [baseUrl, setBaseUrl] = useState(prefill?.baseUrl ?? "");
	const [api, setApi] = useState<OpenAiApi>(prefill?.api ?? "openai-completions");
	const [apiKey, setApiKey] = useState(prefill?.apiKey ?? "");
	const host = hostOf(baseUrl.trim());
	useMakeState(onState, () => {
		if (host === undefined) return { kind: "missing", line: "Enter a valid http(s) API root." };
		return { kind: "ready", input: { baseUrl: baseUrl.trim(), api, apiKey }, name: host };
	}, [api, apiKey, baseUrl, host]);
	return (
		<div data-custom-providers-make={blocked ? "blocked" : ""} inert={blocked}>
			<RowList>
				<InputRow
					label="API root URL"
					onChange={setBaseUrl}
					placeholder="http://localhost:8080/v1"
					value={baseUrl}
				/>
				<InputRow
					label="API key"
					secret
					onChange={setApiKey}
					placeholder="Leave blank if not required"
					value={apiKey}
				/>
				<PickRow
					label="API"
					onPick={setApi}
					presentation="dropdown"
					options={[
						{ value: "openai-completions", label: "openai-completions" },
						{ value: "openai-responses", label: "openai-responses" },
					]}
					value={api}
				/>
			</RowList>
			<RowNote>
				Models are discovered automatically at creation from GET /v1/models. Any supplied API key is stored in Pi's
				encrypted vault.
			</RowNote>
			{apiKey !== "" && baseUrl.startsWith("http://") && (
				<RowNote>HTTP does not encrypt the API key in transit; use this only on a trusted network.</RowNote>
			)}
		</div>
	);
};

function CustomProviderSettings({
	held,
	readOnly,
}: ThingSettingsProps<typeof CustomProviderKind, ["info", "models", "modelsRefreshedAt"]>) {
	const action = useAction(held);
	const configure = readOnly ? undefined : held.can.configure;
	const endpoint = useWatch(configure?.endpoint);
	const modelApi = useWatch(configure?.modelApi);
	const apiKeyConfigured = useWatch(configure?.apiKeyConfigured);
	const [baseUrl, setBaseUrl] = useState("");
	const [api, setApi] = useState<OpenAiApi>("openai-completions");
	const [apiKey, setApiKey] = useState("");
	useEffect(() => {
		if (endpoint !== undefined) setBaseUrl(endpoint);
		if (modelApi !== undefined) setApi(modelApi);
	}, [endpoint, modelApi]);
	const Models = useComponent(ModelsRow);
	const Refreshed = useComponent(ModelsRefreshedRow);
	const refresh = held.can.manage?.refreshModels;
	const connectionChanged = endpoint !== undefined && (baseUrl.trim() !== endpoint || api !== modelApi);
	return (
		<Stack gap="small">
			<RowList>
				{Models && <Models models={held.data.models.rows} providerName={held.data.info.providerName} />}
				{Refreshed && (
					<Refreshed
						refreshedAt={held.data.modelsRefreshedAt}
						refresh={
							refresh ? { run: () => action.run((ctx) => refresh({}, ctx)), pending: action.pending } : undefined
						}
					/>
				)}
			</RowList>
			<ErrorLine text={action.error} />
			{configure && endpoint !== undefined && modelApi !== undefined && (
				<>
					<RowHeading>Connection</RowHeading>
					<RowList>
						<InputRow label="Base URL" onChange={setBaseUrl} value={baseUrl} />
					</RowList>
					{connectionChanged && (
						<>
							<RowNote>
								Changing the endpoint clears the saved key and discovered models; refresh after saving.
							</RowNote>
							<div className={styles.saveRow}>
								<Button
									pending={action.pending}
									onClick={() => action.run((ctx) => configure.setEndpoint({ baseUrl, api }, ctx))}
								>
									Save
								</Button>
							</div>
						</>
					)}
					<RowList>
						<PickRow
							label="API"
							onPick={setApi}
							presentation="dropdown"
							options={[
								{ value: "openai-completions", label: "openai-completions" },
								{ value: "openai-responses", label: "openai-responses" },
							]}
							value={api}
						/>
					</RowList>
					<RowList>
						<InputRow
							label="API key"
							secret
							onChange={setApiKey}
							placeholder={apiKeyConfigured ? "Enter a new key to replace the saved key" : "No API key is saved"}
							value={apiKey}
						/>
					</RowList>
					<RowNote>An API key is optional and is stored in Pi's encrypted vault.</RowNote>
					{(apiKey !== "" || apiKeyConfigured === true) && baseUrl.startsWith("http://") && (
						<RowNote>HTTP does not encrypt the API key in transit; use this only on a trusted network.</RowNote>
					)}
					{apiKey.length > 0 && (
						<Button
							pending={action.pending}
							onClick={() =>
								action.run(async (ctx) => {
									await configure.setApiKey({ apiKey }, ctx);
									setApiKey("");
								})
							}
						>
							Save API key
						</Button>
					)}
					{apiKeyConfigured && (
						<Button
							pending={action.pending}
							onClick={() => action.run((ctx) => configure.setApiKey({ apiKey: "" }, ctx))}
						>
							Clear API key
						</Button>
					)}
				</>
			)}
		</Stack>
	);
}

function CustomProviderStatus({ held }: ThingSettingsProps<typeof CustomProviderKind, ["modelsRefreshedAt"]>) {
	const connected = held.data.modelsRefreshedAt.kind === "refreshed";
	return (
		<Text>
			<span className={styles.statusDot} data-connected={connected ? "" : undefined} aria-hidden="true" />
			{connected ? "Signed in" : "Not connected"}
		</Text>
	);
}

function hostOf(baseUrl: string): string | undefined {
	try {
		modelsUrl(baseUrl);
		return new URL(baseUrl).host || undefined;
	} catch {
		return undefined;
	}
}
