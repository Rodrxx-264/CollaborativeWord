# CollaborativeWord

**CollaborativeWord** es un editor de documentos web que permite crear, editar y compartir documentos con otras personas en tiempo real.

El proyecto busca ofrecer una herramienta sencilla, accesible y colaborativa, con una interfaz de edición familiar y funciones para trabajar en documentos desde el navegador.

Actualmente se encuentra en desarrollo y está abierto a sugerencias, pruebas y contribuciones de la comunidad.

---

## Características

### Editor de documentos

- Edición de texto directamente desde el navegador.
- Negrita, cursiva, subrayado y tachado.
- Alineación de texto.
- Listas ordenadas y desordenadas.
- Selección de tipografía.
- Ajuste del tamaño de fuente.
- Colores de texto y resaltado.
- Títulos y subtítulos.
- Ajuste del interlineado.
- Inserción de imágenes.
- Cambio de tamaño y orientación de página.

### Plantillas

El proyecto incluye plantillas para comenzar a trabajar rápidamente:

- Documento en blanco.
- Currículum.
- Cartas.
- Listas de tareas.
- Propuestas de proyectos.
- Carátulas.
- Planificaciones.

### Colaboración en tiempo real

- Creación de salas de colaboración.
- Acceso a salas mediante un PIN de 10 caracteres.
- Sincronización de cambios mediante Supabase Realtime.
- Indicadores de participantes conectados.
- Identificación visual de participantes.
- Indicadores de escritura.
- Visualización de cursores remotos.

### Google Drive

- Inicio de sesión mediante Google.
- Creación de una carpeta para los documentos.
- Guardado de documentos en Google Drive.
- Apertura de documentos previamente guardados.

### Exportación

Los documentos pueden exportarse en los siguientes formatos:

- Markdown (`.md`).
- PDF (`.pdf`).
- Word (`.docx`).

También es posible imprimir los documentos directamente desde el navegador.

---

## Tecnologías utilizadas

| Tecnología | Uso |
|---|---|
| HTML5 | Estructura de la aplicación. |
| CSS3 | Diseño y presentación de la interfaz. |
| JavaScript | Lógica del editor y funcionalidades del cliente. |
| Node.js | Servidor HTTP local y servicios auxiliares. |
| Supabase | Servicios de backend y comunicación en tiempo real. |
| PostgreSQL | Base de datos de documentos mediante Supabase. |
| Google Drive API | Almacenamiento y recuperación de documentos. |
| Google Identity Services | Autenticación y autorización con Google. |
| Vercel | Despliegue de la aplicación. |
| WebSocket (`ws`) | Implementación de un servidor de colaboración auxiliar. |

**Nota sobre la arquitectura:** la versión actual del cliente utiliza Supabase Realtime para la colaboración y Supabase Database para almacenar los documentos. El servidor WebSocket implementado con `ws` en `src/` es una implementación adicional que todavía no está integrada en el flujo de colaboración utilizado por el navegador.

No se utilizan Socket.IO, SQLite ni Express en la implementación actual.

---

## Arquitectura

La aplicación está organizada en dos partes principales.

### Cliente web

La interfaz está construida con HTML, CSS y JavaScript nativo.

Se encarga de:

- Mostrar el editor y sus herramientas.
- Gestionar las plantillas.
- Procesar las acciones de edición.
- Conectar con Supabase.
- Gestionar la presencia de participantes.
- Integrar Google Drive.

### Backend y servicios externos

Supabase proporciona los servicios utilizados actualmente para la colaboración:

- **Supabase Realtime:** transmisión de cambios y presencia de usuarios.
- **Supabase Database:** almacenamiento de documentos.
- **PostgreSQL:** motor de base de datos.

Google Drive se utiliza como servicio adicional para guardar y recuperar documentos personales.

Vercel permite desplegar el cliente y proporcionar la configuración pública necesaria mediante una función de API.

### Flujo de colaboración

1. Un usuario crea una sala.
2. Se genera un PIN único.
3. El documento se almacena en Supabase.
4. Otros usuarios pueden ingresar mediante el PIN.
5. Los participantes se conectan al mismo canal de Supabase Realtime.
6. Los cambios del documento se transmiten a los demás participantes.
7. El contenido se guarda en la base de datos.

---

## Estructura del proyecto

```text
CollaborativeWord/
│
├── api/
│   └── config.js
│
├── assets/
│   └── logo.svg
│
├── css/
│   ├── styles.css
│   └── welcome.css
│
├── data/
│   └── rooms.json
│
├── js/
│   ├── auth-drive.js
│   ├── collab.js
│   ├── editor.js
│   ├── file-menu.js
│   ├── menu-bar.js
│   └── templates.js
│
├── src/
│   ├── server.js
│   ├── services/
│   │   └── room-store.js
│   └── sockets/
│       └── collaboration.js
│
├── supabase/
│   └── schema.sql
│
├── index.html
├── welcome.html
├── package.json
├── package-lock.json
├── vercel.json
└── readme.md
```

### Descripción de los directorios

- `api/`: configuración pública que utiliza la aplicación.
- `assets/`: recursos gráficos.
- `css/`: hojas de estilos.
- `data/`: almacenamiento utilizado por el servidor WebSocket auxiliar.
- `js/`: funcionalidades del cliente.
- `src/`: servidor Node.js y lógica auxiliar de WebSocket.
- `supabase/`: estructura SQL para configurar la base de datos.

---

## Requisitos

Para ejecutar el proyecto localmente se necesita:

- Node.js.
- npm.
- Una cuenta de Supabase.
- Un proyecto de Supabase configurado.
- Un navegador moderno.

Para utilizar la integración con Google Drive también se necesita:

- Un proyecto en Google Cloud Console.
- Google Drive API habilitada.
- Un cliente OAuth 2.0 de tipo Web application.

---

## Instalación local

### 1. Clonar el repositorio

```bash
git clone https://github.com/Rodrxx-264/CollaborativeWord.git
```

Entrar al directorio:

```bash
cd CollaborativeWord
```

### 2. Instalar dependencias

```bash
npm install
```

### 3. Configurar Supabase

Crear un proyecto en [Supabase](https://supabase.com/).

Después, abrir el SQL Editor y ejecutar el contenido del archivo:

```text
supabase/schema.sql
```

Este archivo crea la tabla `documents`, configura sus columnas y habilita Realtime para la tabla.

### 4. Configurar variables de entorno

El proyecto necesita las siguientes variables:

```env
SUPABASE_URL=https://TU-PROYECTO.supabase.co
SUPABASE_ANON_KEY=TU_CLAVE_PUBLICABLE
GOOGLE_CLIENT_ID=TU_CLIENT_ID
```

Estas variables deben estar disponibles en el entorno donde se ejecute el servidor.

En Linux y macOS se pueden establecer temporalmente desde la terminal:

```bash
export SUPABASE_URL="https://TU-PROYECTO.supabase.co"
export SUPABASE_ANON_KEY="TU_CLAVE_PUBLICABLE"
export GOOGLE_CLIENT_ID="TU_CLIENT_ID"
```

En Windows PowerShell:

```powershell
$env:SUPABASE_URL="https://TU-PROYECTO.supabase.co"
$env:SUPABASE_ANON_KEY="TU_CLAVE_PUBLICABLE"
$env:GOOGLE_CLIENT_ID="TU_CLIENT_ID"
```

**Importante:** el proyecto no utiliza actualmente `dotenv`. Las variables deben estar definidas en el entorno antes de ejecutar el servidor.

### 5. Ejecutar el proyecto

```bash
npm start
```

Abrir en el navegador:

```text
http://localhost:3000
```

---

## Configuración de Google Drive

Para habilitar la integración con Google Drive:

1. Abrir [Google Cloud Console](https://console.cloud.google.com/).
2. Crear o seleccionar un proyecto.
3. Habilitar Google Drive API.
4. Configurar la pantalla de consentimiento OAuth.
5. Crear un cliente OAuth 2.0 de tipo Web application.
6. Agregar los orígenes autorizados.

Para desarrollo local:

```text
http://localhost:3000
```

Para producción, agregar también el dominio correspondiente de Vercel.

Finalmente, configurar la variable:

```env
GOOGLE_CLIENT_ID=TU_CLIENT_ID
```

La aplicación solicita el permiso:

```text
https://www.googleapis.com/auth/drive.file
```

Este permiso permite trabajar con los archivos creados o abiertos mediante la aplicación.

Los documentos se guardan en una carpeta llamada `Collaborative Docs` dentro de Google Drive.

---

## Despliegue en Vercel

El proyecto incluye un archivo `vercel.json` con las reglas de enrutamiento necesarias.

Para desplegarlo:

1. Ingresar a [Vercel](https://vercel.com/).
2. Importar el repositorio desde GitHub.
3. Configurar las variables de entorno:

```env
SUPABASE_URL
SUPABASE_ANON_KEY
GOOGLE_CLIENT_ID
```

4. Configurar los orígenes autorizados de Google OAuth con el dominio de producción.
5. Realizar el despliegue.

La ruta `/` redirige a `welcome.html`, mientras que `/api/config` proporciona la configuración pública necesaria para el cliente.

**Nota:** el despliegue actual utiliza Supabase para la colaboración. El servidor WebSocket persistente de `src/server.js` es independiente y no forma parte del flujo desplegado mediante las funciones de Vercel.

---

## Seguridad

La aplicación utiliza una clave publicable de Supabase en el cliente.

Esta clave no debe considerarse una contraseña. La protección de los datos depende de las políticas de Row Level Security (RLS).

**Estado actual:** las políticas incluidas en `supabase/schema.sql` permiten operaciones de lectura, inserción y actualización para los roles `anon` y `authenticated` sin restricciones por usuario o sala.

Esto es una configuración de desarrollo y no debe considerarse segura para documentos privados o información sensible.

Antes de utilizar el proyecto en producción se deben implementar controles de acceso adecuados, como:

- Autenticación de usuarios.
- Políticas RLS por propietario o participante.
- Validación de permisos para cada documento.
- Protección de las salas mediante credenciales o invitaciones seguras.
- Validación y sanitización del contenido recibido.

Nunca se debe exponer una clave `service_role` en el navegador, en el repositorio ni en variables públicas.

---

## Estado del proyecto

CollaborativeWord está en desarrollo.

La aplicación ya cuenta con una interfaz de edición, colaboración en tiempo real, integración con Google Drive y opciones de exportación.

Todavía existen áreas que necesitan revisión y mejoras, especialmente en seguridad, sincronización de cambios simultáneos, persistencia y organización de la arquitectura.

El objetivo es seguir desarrollando el proyecto y convertirlo en una herramienta colaborativa más completa.

---

## Contribuciones

¡Las contribuciones son bienvenidas!

El proyecto está abierto a personas interesadas en:

- Desarrollo frontend.
- Desarrollo backend.
- JavaScript.
- Bases de datos.
- Experiencia de usuario (UX/UI).
- Pruebas y detección de errores.
- Documentación.
- Nuevas funcionalidades.

No es necesario tener experiencia profesional. También son bienvenidas las personas que estén aprendiendo programación y quieran participar en un proyecto real.

### ¿Cómo colaborar?

1. Revisar el repositorio.
2. Identificar una funcionalidad que se pueda mejorar o un problema que se pueda resolver.
3. Abrir un Issue para discutir la propuesta.
4. Crear una rama para trabajar en los cambios.
5. Enviar un Pull Request con una descripción de las modificaciones.

También se agradecen las sugerencias, pruebas y comentarios.

---

## Ideas para futuras versiones

Algunas áreas que pueden explorarse durante el desarrollo:

- Mejorar el control de acceso a documentos.
- Sincronización más robusta de ediciones simultáneas.
- Historial y recuperación de versiones.
- Gestión de documentos personales.
- Mejoras en la experiencia de colaboración.
- Nuevas plantillas.
- Herramientas adicionales de edición.
- Mejoras de accesibilidad y compatibilidad.
- Organización de la arquitectura del backend.

Estas son ideas de desarrollo y no funcionalidades que necesariamente estén implementadas.

---

## Autor

Desarrollado por **Rodrigo Imeri**.

GitHub: [@Rodrxx-264](https://github.com/Rodrxx-264)

Repositorio: [CollaborativeWord](https://github.com/Rodrxx-264/CollaborativeWord)

---

## Licencia

La licencia del proyecto debe definirse en el repositorio antes de establecer las condiciones formales de uso, modificación y distribución.

---

**CollaborativeWord — Construyendo una mejor forma de trabajar juntos.**
