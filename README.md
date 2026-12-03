# Mediafolder

Proyecto final de COMP2053.

Mediafolder es una aplicación web que hice para tener en un solo lugar películas, series, anime, videojuegos y música. Puedo explorar el catálogo y guardar en mi cuenta los títulos que me interesan. También puedo cambiar el progreso, poner puntuaciones, escribir reseñas y crear listas.

## Qué tiene

- Registro e inicio de sesión.
- Catálogo con búsqueda y categorías.
- Colección personal para agregar, editar y borrar títulos.
- Estados: pendiente, en progreso y completado.
- Favoritos, puntuaciones, reseñas y listas.
- My Passport con estadísticas.
- Pick for Me para escoger un título.
- Cuenta de administrador para manejar el catálogo.

## Cómo está hecho

El frontend usa HTML, CSS y JavaScript. El servidor está hecho con Node.js y Express. Para guardar la información uso SQLite con better-sqlite3. La página se comunica con la API usando `fetch()` y JSON.

Las rutas de la API están dentro de `src/routes`. Algunas de las principales son:

- `/api/auth`
- `/api/catalog`
- `/api/movies`
- `/api/media`
- `/api/lists`
- `/api/reviews`
- `/api/watched`
- `/api/activity`

## Para correrlo en la computadora

Se necesita Node.js 22 o más nuevo.

1. Copiar `.env.example` y ponerle el nombre `.env`.
2. Abrir `.env` y poner un `JWT_SECRET` de por lo menos 32 caracteres y una contraseña para `DEMO_ADMIN_PASSWORD`.
3. Abrir la terminal en la carpeta del proyecto y ejecutar `npm ci`.
4. Ejecutar `npm run seed` para crear los datos de ejemplo.
5. Ejecutar `npm start` y abrir `http://localhost:3000`.

`DEMO_MEMBER_PASSWORD` se puede dejar vacío. El archivo `.env` es para la computadora donde se está corriendo el proyecto y no se sube a GitHub.

## Publicación

Dejé `render.yaml` para crear el servicio en Render. El mismo servidor de Express muestra la página y también maneja la API, así que no hace falta publicar el frontend por separado.

Render instala las dependencias y usa `npm run start:render` para preparar los datos de ejemplo e iniciar el servidor. El archivo también pide que Render cree el `JWT_SECRET` y la contraseña inicial del administrador como variables privadas. No van dentro del repositorio.

La publicación todavía se tiene que probar con la URL que dé Render. En el plan gratis, SQLite usa almacenamiento temporal y los cambios de cuentas o colecciones se pueden perder cuando el servicio se reinicia. Para guardar esos datos de forma permanente hace falta almacenamiento persistente.

## Créditos

Las imágenes y portadas que aparecen en el proyecto no son todas mías. Dejé las referencias que pude reunir en `public/credits.html` y una nota en `NOTICE.md`.
