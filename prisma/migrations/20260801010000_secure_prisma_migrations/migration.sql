-- La tabla de historial vive en public, pero no forma parte de la Data API.
-- Prisma migra con el rol propietario, que omite RLS salvo que se fuerce.
ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._prisma_migrations FROM anon, authenticated;

DROP POLICY IF EXISTS "deny_direct_api_access_prisma_migrations"
ON public._prisma_migrations;
CREATE POLICY "deny_direct_api_access_prisma_migrations"
ON public._prisma_migrations
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);
