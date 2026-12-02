import { getMeta } from '../../shared/db/meta';
import type { AiSettings } from '../../shared/db/types';

export const AI_META_KEY = 'ai';
export const AI_URLS = {
  sg: 'https://<workspace>.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1',
  us: 'https://<workspace>.us-east-1.maas.aliyuncs.com/compatible-mode/v1',
  cn: 'https://<workspace>.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
} as const;
export const DEFAULT_AI: AiSettings = { region: 'sg', baseUrl: AI_URLS.sg, model: 'qwen-plus', features: { plan: true, progression: true } };

export const getAiSettings = async (): Promise<AiSettings> => ({ ...DEFAULT_AI, ...(await getMeta<Partial<AiSettings>>(AI_META_KEY, {})) });
