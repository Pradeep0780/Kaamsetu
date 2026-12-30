/*
  KAAMSETU configuration
  ----------------------
  SUPABASE_URL / SUPABASE_ANON_KEY connect the app to the KAAMSETU Supabase project.
  The anon key is public by design; row-level security (see supabase/schema.sql)
  protects each shop's data. Never put the service_role key in this file.

  Leave both empty to run fully offline in the browser (demo mode).

  To use YOUR OWN Supabase project without editing (and committing) this file,
  create assets/js/config.local.js (git-ignored) that sets:
      window.KAAMSETU_CONFIG_OVERRIDE = { SUPABASE_URL: "...", SUPABASE_ANON_KEY: "..." };
  Values there override this file. See config.local.js.example.
*/
window.KAAMSETU_CONFIG = {
  APP_NAME: "KAAMSETU",
  SUPABASE_URL: "https://tjuqkztnlyvydbhfikxe.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRqdXFrenRubHl2eWRiaGZpa3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzNjE5NzUsImV4cCI6MjExMzkzNzk3NX0.hKlW2im1ySxJ4-n3XkVxZWwb7vSEjXDinY_NhG2wIi4",
  ADMIN_WHATSAPP: "" // Add your WhatsApp number with country code, e.g. "919876543210"
};
