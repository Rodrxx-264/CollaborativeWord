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

## Google OAuth y Drive

1. En Google Cloud Console habilita **Google Drive API**.
2. Configura la pantalla de consentimiento OAuth y añade tu correo como usuario de prueba mientras la app esté en modo testing.
3. Crea un cliente OAuth 2.0 de tipo **Web application**.
4. En Authorized JavaScript origins añade `http://localhost:3000` y el dominio de Vercel, por ejemplo `https://tu-proyecto.vercel.app`.
5. Añade `GOOGLE_CLIENT_ID` en Vercel y localmente. No crees ni expongas un client secret en este proyecto estático.

La aplicación solicita únicamente `https://www.googleapis.com/auth/drive.file`, crea la carpeta `Collaborative Docs` y guarda archivos JSON propios. La clave de Google Client ID es pública por diseño; los tokens se mantienen en `sessionStorage` y se usan solo en el navegador.
