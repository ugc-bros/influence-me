-- Las Campañas y las Entregas de una Marca llevan los nombres campaigns y
-- deliverables, y dependen de Contratos y Periodos. Las tablas del espacio de
-- trabajo (el brief generado y su revisión) conservan sus filas, políticas y
-- triggers con otro nombre.
ALTER TABLE campaigns RENAME TO workspace_campaigns;
ALTER TABLE deliverables RENAME TO workspace_deliverables;

-- Renombrar una tabla no renombra lo que cuelga de ella.
DO $$
DECLARE
    item record;
BEGIN
    FOR item IN
        SELECT conrelid::regclass AS tbl, conname AS name FROM pg_constraint
         WHERE conrelid IN ('workspace_campaigns'::regclass, 'workspace_deliverables'::regclass)
           AND conname ~ '^(campaigns|deliverables)_'
    LOOP
        EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', item.tbl, item.name, 'workspace_' || item.name);
    END LOOP;
    FOR item IN
        SELECT polrelid::regclass AS tbl, polname AS name FROM pg_policy
         WHERE polrelid IN ('workspace_campaigns'::regclass, 'workspace_deliverables'::regclass)
           AND polname ~ '^(campaigns|deliverables)_'
    LOOP
        EXECUTE format('ALTER POLICY %I ON %s RENAME TO %I', item.name, item.tbl, 'workspace_' || item.name);
    END LOOP;
END
$$;
ALTER INDEX campaigns_owner_idx RENAME TO workspace_campaigns_owner_idx;
ALTER INDEX campaigns_brand_idx RENAME TO workspace_campaigns_brand_idx;
ALTER INDEX deliverables_owner_idx RENAME TO workspace_deliverables_owner_idx;
ALTER INDEX deliverables_campaign_idx RENAME TO workspace_deliverables_campaign_idx;
