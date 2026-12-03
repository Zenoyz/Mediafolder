# Mediafolder

Proyecto final de COMP2053.

Mediafolder es una aplicación web que hice para organizar películas, series, anime, videojuegos y música en un solo lugar. Se puede explorar el catálogo y, al iniciar sesión, guardar títulos en una colección personal. También se puede cambiar el progreso, guardar puntuaciones, escribir reseñas y crear listas.

## Tecnologías

El frontend está hecho con HTML, CSS y JavaScript. El servidor usa Node.js y Express. La información se guarda en SQLite con better-sqlite3. La página se comunica con las rutas de la API usando `fetch()` y JSON.

## Partes principales

- `public/`: las páginas, estilos, JavaScript, portadas y créditos.
- `src/routes/`: rutas para cuentas, catálogo, películas, colección, listas, reseñas, vistos y actividad.
- `src/middleware.js`: autenticación JWT, permisos y validaciones.
- `src/db.js` y `database/schema.sql`: conexión y estructura de SQLite.
- `scripts/test-api.js`: pruebas de las rutas de la API.
- `render.yaml`: configuración para publicar el proyecto en Render.

## API

Las rutas principales son `/api/auth`, `/api/catalog`, `/api/movies`, `/api/media`, `/api/lists`, `/api/reviews`, `/api/watched` y `/api/activity`. En `/api/media` se puede crear, consultar, actualizar y borrar contenido de la colección. Las operaciones de administrador sobre películas también tienen GET, POST, PUT y DELETE.

## Ejecutarlo localmente

Se necesita Node.js 22 o una versión más nueva.

1. Copiar `.env.example` y guardar la copia como `.env`.
2. En `.env`, configurar `JWT_SECRET` con un valor aleatorio de al menos 32 caracteres y poner una contraseña en `DEMO_ADMIN_PASSWORD`.
3. En la terminal, dentro de esta carpeta, ejecutar `npm ci`.
4. Ejecutar `npm run seed` para cargar los datos de ejemplo.
5. Ejecutar `npm start` y abrir `http://localhost:3000`.

El archivo `.env` se queda en la computadora y no se sube a GitHub. Para la cuenta de administrador se usa el correo configurado en `DEMO_ADMIN_EMAIL`.

## Publicación

El proyecto está publicado en Render: https://mediafolder-28v7.onrender.com/ . El mismo servidor Express entrega la página y maneja la API, así que no se necesita otro servicio para el frontend.

Render usa las variables de entorno para `JWT_SECRET` y la contraseña del administrador. El repositorio solo contiene `.env.example`, no el archivo `.env` real. La configuración actual usa SQLite en el almacenamiento del servicio. En el plan gratis, ese archivo puede perder cambios cuando el servicio se reinicia o se vuelve a crear; para guardar cuentas y colecciones de forma permanente hace falta almacenamiento persistente.

## Pruebas

Las pruebas de API están en `scripts/test-api.js` y se ejecutan con `npm test`. El script crea una base de datos temporal y prueba registro, login, operaciones CRUD, permisos, validaciones y respuestas de error. La evidencia de la última ejecución se guarda en `evidence/api-test.log`.

