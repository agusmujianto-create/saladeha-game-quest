/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "supabase" = ujian nyata lewat RPC salamdeha.org; selain itu mode dev lokal. */
  readonly VITE_QUEST_MODE?: string;
  readonly VITE_SUPABASE_URL?: string;
  /** Kunci publik (anon/publishable). JANGAN pernah service role. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
