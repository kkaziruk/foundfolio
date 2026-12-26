/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  /** Builds the demo alone, as a single page that needs no server. */
  readonly VITE_DEMO_ONLY?: string;
}
