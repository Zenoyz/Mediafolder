# Checklist de seguridad - Mediafolder

Esta lista es para la Parte 4. Anoté lo que está en el código y lo que todavía hay que comprobar en Render. No marqué como probado algo que no se haya revisado.

1. **HTTPS/TLS:** Render entrega la página con HTTPS. En producción, Express redirige las solicitudes HTTP a HTTPS. Hay que confirmar la URL y el certificado en el navegador después de cada cambio de publicación.
2. **Contraseñas:** las contraseñas se guardan como hash con `bcryptjs`. Para cuentas nuevas se usa costo 12. No se guarda la contraseña original en la tabla.
3. **Login y JWT:** al iniciar sesión, el servidor devuelve un JWT con vencimiento de dos horas. El middleware valida la firma, el algoritmo, el emisor y la audiencia.
4. **Roles y datos de cada usuario:** las rutas privadas revisan el usuario del token. Las consultas de colecciones filtran por `user_id`, y las acciones administrativas revisan el rol.
5. **Anti-inyección SQL:** las consultas de SQLite usan parámetros (`?` o valores nombrados). Los datos que escribe el usuario no se pegan directamente dentro de las consultas.
6. **Validación:** el servidor revisa textos, IDs, calificaciones, años y URLs antes de guardar. El cuerpo JSON tiene un límite de 100 KB.
7. **Anti-XSS:** en la interfaz se usa `textContent` para mostrar datos y no se usa `innerHTML` para pintar los títulos guardados. El servidor limpia algunos campos y Helmet añade una Content Security Policy. Las imágenes externas deben usar HTTPS.
8. **Anti-XSRF/CSRF:** las solicitudes que cambian datos necesitan el encabezado `X-Mediafolder-Request: 1`. El servidor también comprueba el encabezado `Origin` y bloquea solicitudes marcadas como `cross-site`. La API no habilita CORS para dominios externos. Las pruebas incluyen solicitudes sin el encabezado y con un origen diferente.
9. **Cookies:** no se usan cookies para iniciar sesión. El JWT se guarda en `sessionStorage` y se envía manualmente en el encabezado `Authorization: Bearer`. Por eso `Secure`, `HttpOnly` y `SameSite` no aplican a una cookie de sesión en esta versión.
10. **Cabeceras HTTP:** Helmet configura CSP, `X-Content-Type-Options`, protección contra iframes, política de referrer y otras cabeceras. Las respuestas de la API usan `Cache-Control: no-store`.
11. **Intentos de login:** `/api/auth` limita los intentos por dirección IP a 12 en 15 minutos y limpia los registros antiguos. Es un límite en memoria del proceso, no un servicio externo.
12. **Secretos:** `JWT_SECRET` y la contraseña inicial del administrador se configuran en las variables de entorno de Render. `.env` está excluido por `.gitignore`; en GitHub solo debe estar `.env.example`.

## Pruebas que faltan en la publicación

- Volver a abrir la URL pública y comprobar el candado HTTPS.
- Probar registro, inicio de sesión, agregar, editar y borrar un elemento.
- Revisar en Render que las variables privadas estén configuradas sin compartir capturas donde se vean sus valores.
- Guardar capturas de las pruebas de API y de la configuración de Render.

La aplicación usa SQLite. El almacenamiento local del plan gratis de Render puede ser temporal, así que los cambios guardados pueden desaparecer al reiniciar el servicio. Para un uso real con varias cuentas hace falta configurar almacenamiento persistente.
