// Solo expone la clave publicable/anon de Supabase. Nunca pongas aquí
// SUPABASE_SERVICE_ROLE_KEY: esa clave debe permanecer únicamente en backend.
module.exports = (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
    googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  });
};
