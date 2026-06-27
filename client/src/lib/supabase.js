import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("CRITICAL ERROR: Supabase credentials not found. Make sure .env is loaded.");
  alert("Error: Supabase credentials are missing. Please ensure .env is correctly loaded.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
