import { RECOMMENDED_MODEL } from "@omnipaper/shared/ai-models";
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
import { Switch } from "@omnipaper/ui/components/switch";
import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";
import { UnreadableKeyNotice } from "@/features/settings/components/settings-notice";
import {
  type AiProviderId,
  aiAutoDescriptionsQuery,
  aiModelUpdatesQuery,
  aiSettingsQuery,
  providerSettingsQuery,
  useSaveAiAutoDescriptions,
  useSaveAiModelUpdates,
  useSaveAiSettings,
  useTestAiConnection,
} from "@/features/settings/queries/settings";

const PROVIDERS: { id: AiProviderId; label: string }[] = [
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
  { id: "google", label: "Google" },
  { id: "mistral", label: "Mistral" },
];

export function AiSettingsForm() {
  const aiQuery = useQuery(aiSettingsQuery());
  const providersQuery = useQuery(providerSettingsQuery());
  const save = useSaveAiSettings();
  const test = useTestAiConnection();
  const modelUpdates = useQuery(aiModelUpdatesQuery());
  const saveModelUpdates = useSaveAiModelUpdates();
  const autoDescriptions = useQuery(aiAutoDescriptionsQuery());
  const saveAutoDescriptions = useSaveAiAutoDescriptions();

  const [provider, setProvider] = useState<AiProviderId>(() => aiQuery.data?.provider ?? "openai");
  const [model, setModel] = useState<string>(() => aiQuery.data?.model ?? RECOMMENDED_MODEL);
  const [keys, setKeys] = useState<Record<AiProviderId, string>>({
    openai: "",
    anthropic: "",
    google: "",
    mistral: "",
  });
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (aiQuery.data) {
      setProvider(aiQuery.data.provider);
      setModel(aiQuery.data.model);
      // Open Advanced up front when a specific model is pinned, so it's visible.
      setShowAdvanced(aiQuery.data.model !== RECOMMENDED_MODEL);
    }
  }, [aiQuery.data]);

  useEffect(() => {
    if (providersQuery.data) {
      setKeys({
        openai: providersQuery.data.openai ?? "",
        anthropic: providersQuery.data.anthropic ?? "",
        google: providersQuery.data.google ?? "",
        mistral: providersQuery.data.mistral ?? "",
      });
    }
  }, [providersQuery.data]);

  const providerLabel = PROVIDERS.find((p) => p.id === provider)?.label;

  function selectProvider(next: AiProviderId) {
    setProvider(next);
    // Pinned models are provider-specific, so reset to recommended when the provider changes.
    setModel(RECOMMENDED_MODEL);
  }

  const catalog = aiQuery.data?.catalogs[provider];
  const followsRecommended = model === RECOMMENDED_MODEL;
  const recommendedSlug = catalog?.defaults.recommended;
  const currentModels = catalog?.models.filter((m) => m.status === "current") ?? [];
  // A pinned id the list no longer offers stays selectable instead of being swapped out.
  const pinnedUnlisted =
    !followsRecommended && !currentModels.some((m) => m.slug === model) ? model : null;

  function modelName(slug: string) {
    return catalog?.models.find((m) => m.slug === slug)?.name ?? slug;
  }

  function setFollowsRecommended(next: boolean) {
    setModel(next ? RECOMMENDED_MODEL : (recommendedSlug ?? RECOMMENDED_MODEL));
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    save.mutate({ providers: keys, ai: { provider, model } });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Provider and model</CardTitle>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="ai-provider">Provider</Label>
            <Select value={provider} onValueChange={(v) => selectProvider(v as AiProviderId)}>
              <SelectTrigger id="ai-provider" className="w-full">
                <SelectValue>{providerLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="ai-key">{providerLabel} API Key</Label>
            <Input
              id="ai-key"
              type="password"
              value={keys[provider]}
              onChange={(e) => setKeys((k) => ({ ...k, [provider]: e.target.value }))}
            />
          </div>

          {providersQuery.data?.unreadable.includes(provider) ? (
            <UnreadableKeyNotice>
              The saved {providerLabel} API key can't be read anymore. This happens when the
              server's ENCRYPTION_KEY changes. Enter the key again and save.
            </UnreadableKeyNotice>
          ) : null}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-fit items-center gap-1 text-muted-foreground text-sm hover:text-foreground"
            >
              {showAdvanced ? (
                <ChevronDownIcon className="size-3" />
              ) : (
                <ChevronRightIcon className="size-3" />
              )}
              Advanced settings
            </button>
            {showAdvanced ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="ai-auto-descriptions">Keep descriptions up to date</Label>
                    <p className="text-muted-foreground text-xs">
                      Once a night, the AI describes tags, document types, storage paths and
                      properties that have no description, and checks descriptions whose entry has
                      grown a lot. It never replaces a description you wrote or approved without
                      asking.
                    </p>
                  </div>
                  <Switch
                    id="ai-auto-descriptions"
                    checked={autoDescriptions.data?.enabled ?? true}
                    disabled={autoDescriptions.isPending || saveAutoDescriptions.isPending}
                    onCheckedChange={(next) => saveAutoDescriptions.mutate(next)}
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="ai-model-updates">Get new AI models automatically</Label>
                    <p className="text-muted-foreground text-xs">
                      New AI models appear in your model list on their own, without waiting for an
                      omnipaper update.
                    </p>
                  </div>
                  <Switch
                    id="ai-model-updates"
                    checked={modelUpdates.data?.enabled ?? true}
                    disabled={modelUpdates.isPending || saveModelUpdates.isPending}
                    onCheckedChange={(next) => saveModelUpdates.mutate(next)}
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="ai-follow-recommended">Use recommended model</Label>
                    <p className="text-muted-foreground text-xs">
                      {recommendedSlug ? `Currently ${modelName(recommendedSlug)}.` : null}
                    </p>
                  </div>
                  <Switch
                    id="ai-follow-recommended"
                    checked={followsRecommended}
                    disabled={!catalog}
                    onCheckedChange={setFollowsRecommended}
                  />
                </div>
                {followsRecommended ? null : (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="ai-model">Model</Label>
                    <Select value={model} onValueChange={setModel}>
                      <SelectTrigger id="ai-model" className="w-full">
                        <SelectValue>{modelName(model)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {currentModels.map((m) => (
                          <SelectItem key={m.slug} value={m.slug}>
                            {m.name}
                          </SelectItem>
                        ))}
                        {pinnedUnlisted ? (
                          <SelectItem value={pinnedUnlisted}>
                            {modelName(pinnedUnlisted)}
                          </SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex gap-3">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="ml-auto"
              onClick={() => test.mutate({ provider, apiKey: keys[provider] })}
              disabled={test.isPending}
            >
              {test.isPending ? "Testing…" : "Test connection"}
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}
