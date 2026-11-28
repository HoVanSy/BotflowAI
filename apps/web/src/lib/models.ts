import { apiFetch } from './api';

export interface AiModelOption {
  id: string;
  displayName: string;
}

export async function fetchAiModels(): Promise<AiModelOption[]> {
  const response = await apiFetch<{ models: AiModelOption[] }>('/api/v1/models');
  return response.models;
}

export function getModelDisplayName(
  models: AiModelOption[],
  modelId?: string | null
): string {
  return (
    models.find((model) => model.id === modelId)?.displayName ||
    models[0]?.displayName ||
    modelId ||
    'AGENT'
  );
}
