-- Términos ficticios para antes del lanzamiento. Los reales se publican como
-- una versión nueva, y entonces se le pide a todos aceptarlos.
INSERT INTO legal_template_versions (template_id, version, file_key, sha256, published_at)
SELECT id, 1, 'platform_terms-1.md', '29d0afb90f0e6eb3df4501275a7cd6a3d2d83c204dbb7b705d30cef9a98b8299', now()
  FROM legal_templates WHERE key = 'platform_terms';
