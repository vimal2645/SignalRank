"""
Supabase Client — Shared singleton for all API functions.
Uses the service role key for server-side operations (bypasses RLS).
"""

import os
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL: str = os.environ.get("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY: str = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_ANON_KEY: str = os.environ.get("SUPABASE_ANON_KEY", "")


def get_supabase_admin() -> Client:
    """
    Returns a Supabase client with the service role key.
    This bypasses Row Level Security — use only in server-side functions.
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise ValueError(
            "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables. "
            "Set them in your .env file or Vercel project settings."
        )
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)


def get_supabase_anon() -> Client:
    """
    Returns a Supabase client with the anon key.
    Respects Row Level Security — use for user-facing queries.
    """
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise ValueError(
            "Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables."
        )
    return create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
