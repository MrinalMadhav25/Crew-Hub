// Load .env.local / .env for standalone scripts (Next.js does this itself in the app).
// Imported for its side effect *before* anything that reads process.env.
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing file is fine
  }
}
