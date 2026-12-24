# Documentos legales

El texto de cada versión de los términos, un archivo por versión. `GET /v1/terms` devuelve el vigente.

Mientras no haya ninguna versión publicada, no se le pide a nadie aceptar términos. **Hay que publicar la primera antes de lanzar.**

## Publicar una versión

1. Agrega el texto en un archivo nuevo: `platform_terms-<versión>.md`. El de una versión publicada no se edita ni se borra: es la evidencia de lo que se aceptó.
2. Saca su hash: `sha256sum legal/platform_terms-1.md`.
3. Despliega el archivo.
4. **Después**, crea y despliega una migración que inserte la versión. Al revés, `GET /v1/terms` falla y nadie puede leer lo que se le pide aceptar.

   ```sql
   INSERT INTO legal_template_versions (template_id, version, file_key, sha256, published_at)
   SELECT id, 1, 'platform_terms-1.md', '<hash>', now()
     FROM legal_templates WHERE key = 'platform_terms';
   ```

Está vigente la versión más alta cuyo `published_at` ya pasó; con una fecha futura, entra en vigor sola. A partir de ese momento se le pide a todos, en las rutas y en las políticas de la base.
