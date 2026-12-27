---
status: accepted
---

# La API vive en Next.js y el acceso es de Amplify Auth

La API se construye en Next.js dentro de este repositorio y Amplify Auth es el único sistema de sesión: no se crean tablas de sesiones ni tokens propios. Así la identidad que ve la aplicación es la misma que usan las políticas de Postgres (`auth.uid()`), que ya protegen los datos que el navegador consulta directamente. Se decidió el 23-dic-2026.

- **API:** rutas de Next.js en este repositorio, sin un servicio de backend aparte.
- **Esquema:** una sola secuencia de migraciones, en `migrations/`.
- **Infraestructura:** todo en AWS, incluidos la base de datos y los secretos.
- **Acceso:** Google, Apple y código por correo, sin contraseñas.
- **Correo de acceso:** Amazon SES por SMTP en producción y Mailpit en local. El remitente compartido de Amplify solo envía 100 correos al día por cuenta de AWS y región.

## Opciones consideradas

- **Acceso propio:** permite cualquier regla de sesión, pero obliga a mantener los proveedores, los códigos y las sesiones, y a conectar esa identidad con las políticas de Postgres.
- **Amplify Auth junto a sesiones propias:** deja dos fuentes de verdad sobre quién entró y cuándo se cierra su sesión.

## Consecuencias

- La duración de la sesión es igual para todos los usuarios: 30 días. El límite más corto de un Admin (30 minutos sin uso y 8 horas como máximo) se programa en la aplicación. `admin_sessions` solo guarda cuándo se abrió y se usó cada sesión; la sesión sigue siendo de Amplify Auth.
- Volver a identificarse es volver a entrar: abre otra sesión y las 8 horas empiezan de nuevo.
- Las políticas de Postgres no saben de qué sesión viene una consulta, así que los límites de Admin solo se aplican en las rutas. Ninguna política da permisos de Admin.
- El bloqueo hasta aceptar los términos se aplica en las rutas y también en las políticas de Postgres. Si solo estuviera en las rutas, el navegador podría saltárselo.
- Amplify admite 3 intentos por código de correo y no permite cambiarlo.
