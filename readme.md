# Collaborative Docs

## Supabase local

1. Copia `.env.example` como referencia y exporta `SUPABASE_URL` y `SUPABASE_ANON_KEY` antes de ejecutar `npm start`.
2. Ejecuta `supabase/schema.sql` en el SQL Editor de Supabase.
3. Ejecuta `npm start` y abre `http://localhost:3000`.

## Vercel

1. Importa este repositorio en Vercel.
2. En Project Settings → Environment Variables añade `SUPABASE_URL` y `SUPABASE_ANON_KEY` para Production, Preview y Development.
3. Despliega. `vercel.json` dirige `/` a `welcome.html` y `/api/config` entrega la configuración pública sin guardarla en Git.

La clave anon/publishable está diseñada por Supabase para usarse en el navegador; no es una contraseña. La seguridad depende de RLS. La `service_role` nunca debe añadirse a variables públicas ni enviarse al cliente.
