# Seguridad de Mediafolder

Aquí anoté los controles que tiene el proyecto y lo que falta revisar cuando la página esté publicada. No todos los puntos significan que ya se hizo una prueba en la URL pública.

## Controles en el código

1. **Contraseñas:** uso `bcryptjs` para guardar un hash. La contraseña original no se guarda en la tabla de usuarios.
2. **JWT:** al iniciar sesión, el servidor crea un token que vence después de dos horas. Las rutas privadas revisan ese token.
3. **Permisos:** las colecciones se buscan usando el `user_id` de la cuenta que inició sesión. Las rutas de administrador también revisan el rol.
4. **Inyección SQL:** las consultas de SQLite usan parámetros (`?` o valores nombrados) para separar los datos de la consulta.
5. **Validación:** el servidor revisa los campos, los largos y algunos rangos antes de guardar. Las portadas externas deben usar HTTPS.
6. **XSS:** en la página uso `textContent` para mostrar texto. El servidor también limpia algunos campos y Helmet configura una política CSP.
7. **Intentos de login:** `/api/auth` permite hasta 12 solicitudes por IP durante 15 minutos. El contador está en memoria y se limpia periódicamente.
8. **Tamaño de solicitudes:** Express limita los datos JSON a 100 KB.
9. **Errores:** al usuario se le devuelve un mensaje general y los detalles del error se quedan en el servidor.
10. **Secretos:** el servidor lee `JWT_SECRET` desde las variables de entorno. `.env` está excluido por `.gitignore`; en GitHub solo se deja `.env.example`.
11. **HTTPS/TLS:** cuando `NODE_ENV=production`, Express redirige las solicitudes HTTP a HTTPS. Render proporciona HTTPS para la dirección pública, pero hay que probarlo después del despliegue.

## Cookies y XSRF

No uso cookies para iniciar sesión. El token se guarda en `sessionStorage` y se envía en el encabezado `Authorization`. Por eso no hay cookies de sesión a las que aplicar `Secure`, `HttpOnly` y `SameSite`.

Tampoco añadí un token XSRF separado. Enviar el JWT en `Authorization` evita que el navegador lo mande automáticamente como pasa con una cookie, pero esto no reemplaza una revisión completa contra XSRF y otros ataques.

## Pruebas y evidencia

El proyecto incluye pruebas de API en `scripts/test-api.js`. Se ejecutan con `npm test`. Para la entrega se deben guardar capturas del resultado de esas pruebas, de la configuración de las variables de entorno en Render (sin enseñar sus valores) y de la página abierta con HTTPS.

## Lo que falta revisar al publicar

- Abrir la URL de Render y confirmar que carga la página.
- Probar registro, login y las rutas principales.
- Confirmar que la dirección use HTTPS.
- Revisar que los secretos estén en las variables privadas de Render y no en GitHub.

La base de datos está en SQLite. En el plan gratis de Render, el archivo local puede perderse cuando el servicio se reinicia. Para conservar cuentas y colecciones hace falta almacenamiento persistente.
