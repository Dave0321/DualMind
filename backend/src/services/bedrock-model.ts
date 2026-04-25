const INFERENCE_PROFILE_BY_MODEL: Record<
  string,
  { apac: string; eu: string; us: string }
> = {
  "anthropic.claude-3-sonnet-20240229-v1:0": {
    apac: "apac.anthropic.claude-3-sonnet-20240229-v1:0",
    eu: "eu.anthropic.claude-3-sonnet-20240229-v1:0",
    us: "us.anthropic.claude-3-sonnet-20240229-v1:0",
  },
  "anthropic.claude-sonnet-4-20250514-v1:0": {
    apac: "apac.anthropic.claude-sonnet-4-20250514-v1:0",
    eu: "eu.anthropic.claude-sonnet-4-20250514-v1:0",
    us: "us.anthropic.claude-sonnet-4-20250514-v1:0",
  },
};

function getGeoForRegion(region?: string): "apac" | "eu" | "us" {
  if (!region) return "us";
  if (region.startsWith("ap-")) return "apac";
  if (region.startsWith("eu-")) return "eu";
  return "us";
}

function isExplicitInferenceProfile(modelId: string): boolean {
  return (
    modelId.startsWith("arn:") ||
    modelId.startsWith("global.") ||
    modelId.startsWith("us.") ||
    modelId.startsWith("eu.") ||
    modelId.startsWith("apac.")
  );
}

export function resolveBedrockModelId(modelId: string, region?: string): string {
  if (isExplicitInferenceProfile(modelId)) {
    return modelId;
  }

  const profile = INFERENCE_PROFILE_BY_MODEL[modelId];
  if (!profile) {
    return modelId;
  }

  return profile[getGeoForRegion(region)];
}
