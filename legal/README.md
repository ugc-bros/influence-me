# Documentos legales

El texto de cada versión de los términos y de la plantilla del Contrato, un archivo por versión. `GET /api/v1/terms` devuelve los términos vigentes.

La versión 1 es ficticia y no tiene validez legal. **Hay que publicar los términos reales, como versión 2, antes de lanzar.** Al hacerlo se le pide a todos aceptarlos.

## Publicar una versión

1. Agrega el texto en un archivo nuevo: `platform_terms-<versión>.md`. Se muestra como texto simple, sin formato Markdown. El de una versión publicada no se edita ni se borra: es la evidencia de lo que se aceptó.
2. Saca su hash: `sha256sum legal/platform_terms-2.md`.
3. Despliega el archivo.
4. **Después**, crea y despliega una migración que inserte la versión. Al revés, `GET /api/v1/terms` falla y nadie puede leer lo que se le pide aceptar.

   ```sql
   INSERT INTO legal_template_versions (template_id, version, file_key, sha256, published_at)
   SELECT id, 2, 'platform_terms-2.md', '<hash>', now()
     FROM legal_templates WHERE key = 'platform_terms';
   ```

Está vigente la versión más alta cuyo `published_at` ya pasó; con una fecha futura, entra en vigor sola. A partir de ese momento se le pide a todos, en las rutas y en las políticas de la base.

## La plantilla del Contrato

`contract-<versión>.md` es el texto con el que se escribe el documento de cada Contrato cuando la Marca acepta un Precio. La versión 1 también es ficticia: **hay que publicar la real antes de lanzar.**

Se publica igual, con `key = 'contract'`. Una versión nueva solo cambia los Contratos que se creen después. Entre llaves dobles van los datos que se llenan: `brand`, `creator`, `campaign`, `contract_id`, `terms` y `fees`. Los pone `writeContract`, en `src/lib/contract-document.ts`.
