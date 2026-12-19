import { Button } from "@omnipaper/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@omnipaper/ui/components/card";
import { Input } from "@omnipaper/ui/components/input";
import { Label } from "@omnipaper/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@omnipaper/ui/components/select";
import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";
import {
  SettingsLoadError,
  UnreadableKeyNotice,
} from "@/features/settings/components/settings-notice";
import {
  type OcrDefinitionId,
  ocrSettingsQuery,
  providerSettingsQuery,
  useSaveOcrSettings,
  useTestProviderConnection,
} from "@/features/settings/queries/settings";

export function OcrSettingsForm() {
  const ocrQuery = useQuery(ocrSettingsQuery());
  const providersQuery = useQuery(providerSettingsQuery());
  const saveMutation = useSaveOcrSettings();
  const testMutation = useTestProviderConnection();

  const definitions = ocrQuery.data?.definitions ?? [];

  // Init from the react-query cache so a revisit (data already cached) has the right value on the
  // FIRST render — radix Select won't reliably repaint the label if the value arrives a tick later.
  const [definitionId, setDefinitionId] = useState(() => ocrQuery.data?.definitionId ?? "");
  const [model, setModel] = useState(() => ocrQuery.data?.model ?? "");
  const [mistralKey, setMistralKey] = useState("");
  const [googleKey, setGoogleKey] = useState("");
  const [azureKey, setAzureKey] = useState("");
  const [azureEndpoint, setAzureEndpoint] = useState("");

  useEffect(() => {
    if (ocrQuery.data) {
      setDefinitionId(ocrQuery.data.definitionId);
      setModel(ocrQuery.data.model);
    }
  }, [ocrQuery.data]);

  // Key fields are pre-filled with the opaque mask when a key is set: sending it back unchanged
  // keeps the stored key, blanking it clears the key (both handled server-side).
  useEffect(() => {
    if (providersQuery.data) {
      setMistralKey(providersQuery.data.mistral ?? "");
      setGoogleKey(providersQuery.data.google ?? "");
      setAzureKey(providersQuery.data.azure ?? "");
      setAzureEndpoint(providersQuery.data.azureEndpoint ?? "");
    }
  }, [providersQuery.data]);

  const selected = definitions.find((d) => d.id === definitionId);
  const loadError = ocrQuery.error ?? providersQuery.error;

  const keyState = {
    mistral: [mistralKey, setMistralKey],
    google: [googleKey, setGoogleKey],
    azure: [azureKey, setAzureKey],
  } as const;
  const providerLabel = { mistral: "Mistral", google: "Google", azure: "Azure" } as const;

  const [requiredKey, setRequiredKey] = selected ? keyState[selected.provider] : keyState.mistral;

  function selectDefinition(id: string) {
    setDefinitionId(id);
    // Suggest the chosen service's default model (only shown/used for editable LLM lanes).
    const next = definitions.find((d) => d.id === id);
    if (next) {
      setModel(next.defaultModel);
    }
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    saveMutation.mutate({
      providers: { mistral: mistralKey, google: googleKey, azure: azureKey, azureEndpoint },
      ocr: {
        definitionId: definitionId as OcrDefinitionId,
        model: selected?.modelEditable ? model : undefined,
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Text recognition</CardTitle>
        <a
          href="https://docs.omnipaper.app/ocr"
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex w-fit items-center gap-1 text-muted-foreground text-xs hover:text-foreground hover:underline"
        >
          Setup guide
          <ExternalLinkIcon className="size-3" />
        </a>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="flex flex-col gap-4">
          {loadError ? (
            <SettingsLoadError
              message={`Couldn't load the text recognition settings. ${loadError.message}`}
              onRetry={() => {
                void ocrQuery.refetch();
                void providersQuery.refetch();
              }}
            />
          ) : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="engine">Engine</Label>
            <Select value={definitionId} onValueChange={selectDefinition}>
              <SelectTrigger id="engine" className="w-full">
                {/* Label passed explicitly — radix only learns an item's text when it mounts (on
                    open), so a value restored from settings wouldn't show until the dropdown opens. */}
                <SelectValue placeholder="Select an engine">{selected?.label}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {definitions.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selected?.modelEditable ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="modelId">Model ID</Label>
              <Input
                id="modelId"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={selected.defaultModel}
              />
            </div>
          ) : null}

          {selected?.provider === "azure" ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="azureEndpoint">Azure Endpoint</Label>
              <Input
                id="azureEndpoint"
                value={azureEndpoint}
                onChange={(e) => setAzureEndpoint(e.target.value)}
                placeholder="https://your-resource.cognitiveservices.azure.com"
              />
            </div>
          ) : null}

          {selected ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="apiKey">{providerLabel[selected.provider]} API Key</Label>
              <Input
                id="apiKey"
                type="password"
                value={requiredKey}
                onChange={(e) => setRequiredKey(e.target.value)}
              />
            </div>
          ) : null}

          {selected && providersQuery.data?.unreadable.includes(selected.provider) ? (
            <UnreadableKeyNotice>
              The saved {providerLabel[selected.provider]} API key can't be read anymore. This
              happens when the server's ENCRYPTION_KEY changes. Enter the key again and save.
            </UnreadableKeyNotice>
          ) : null}

          <div className="flex gap-3">
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="ml-auto"
              onClick={() =>
                selected &&
                testMutation.mutate({
                  provider: selected.provider,
                  apiKey: requiredKey,
                  ...(selected.provider === "azure" ? { endpoint: azureEndpoint } : {}),
                })
              }
              disabled={testMutation.isPending || !selected}
            >
              {testMutation.isPending ? "Testing…" : "Test connection"}
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}
