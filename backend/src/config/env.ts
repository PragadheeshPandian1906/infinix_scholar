import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10, 'SUPABASE_SERVICE_ROLE_KEY is required'),
  ML_SERVICE_URL: z.string().url().default('http://127.0.0.1:8000'),
  OLLAMA_BASE_URL: z.string().url().default('http://127.0.0.1:11434'),
  OLLAMA_MODEL: z.string().default('llama3.2:3b'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:8081'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Report missing/invalid variable names only — never print secret values.
    const invalidVars = parsed.error.issues.map((issue) => issue.path.join('.') || 'ENV').join(', ');
    throw new Error(`Missing or invalid required environment variables: ${invalidVars}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS || 'http://localhost:8081';
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}
