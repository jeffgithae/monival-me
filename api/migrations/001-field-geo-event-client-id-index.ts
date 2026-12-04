import { Db } from 'mongodb';

export const description = 'Add organization-scoped idempotency index for offline GIS field events';

export async function up(db: Db): Promise<void> {
  await db.collection('fieldgeoevents').createIndex(
    { organizationId: 1, clientId: 1 },
    {
      name: 'org_client_id_unique',
      unique: true,
      partialFilterExpression: { clientId: { $type: 'string' } },
    },
  );
}
