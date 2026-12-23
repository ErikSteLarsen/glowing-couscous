import test from 'node:test';
import assert from 'node:assert/strict';
import { createRideTogetherService } from '../lib/ride-together-service.ts';
import { verify, type Ticket } from '../lib/ride-together/ticket.ts';

type Options = NonNullable<Parameters<typeof createRideTogetherService>[0]>;
const secret = 'test-secret', url = 'wss://together.example', updatedAt = new Date('2026-12-01T00:00:00Z');
const on = { enabled: true, alias: 'Mara', sharePower: false };

function setup(prefs: object | null, options: Options = {}) {
  const row = { prefsJson: prefs && JSON.stringify(prefs), updatedAt, riderLook: { body: 'female', jersey: 'red', socks: 'black' } as unknown };
  let queries = 0;
  const db = { user: {
    findUnique: async ({ where }: { where: { id: number } }) => { queries++; return where.id < 10 ? row : null; },
    update: async ({ data }: { data: Partial<typeof row> }) => Object.assign(row, data),
  } } as unknown as Options['db'];
  return { row, queries: () => queries, service: createRideTogetherService({ db, url, secret, now: () => 1000, ...options }) };
}

test('riding together is off until turned on, and other preferences are kept', async () => {
  const { row, service } = setup({ theme: 'dark' });
  assert.equal((await service.getSettings(1)).enabled, false);
  assert.equal(await service.ticket(1, { id: 'lakeside', revision: 2 }), null);
  assert.equal((await service.saveSettings(1, { ...on, alias: '' })).ok, false);
  assert.equal((await service.saveSettings(1, { ...on, alias: 'mara@example.test' })).ok, false);
  assert.equal((await service.saveSettings(1, { ...on, alias: '  Mara ' })).ok, true);
  assert.deepEqual(JSON.parse(row.prefsJson!), { theme: 'dark', rideTogether: on });
  assert.equal(row.updatedAt, updatedAt);
  assert.equal((await service.saveSettings(99, on)).ok, false);
});

test('a pass names the room and the chosen name, not the account', async () => {
  const { service, queries } = setup({ rideTogether: on });
  const pass = await service.ticket(1, { id: 'lakeside', revision: 2 });
  const ticket = await verify<Ticket>(secret, pass!.ticket, 1000);
  assert.equal(queries(), 1);
  assert.deepEqual([ticket!.look.body, ticket!.look.jersey, ticket!.look.socks], ['female', 'red', 'white']);
  assert.equal(pass!.url, `${url}/ride`);
  assert.deepEqual([ticket!.room, ticket!.name, ticket!.expiresAt], ['lakeside.2', 'Mara', 61_000]);
  assert.deepEqual(Object.keys(ticket!).sort(), ['expiresAt', 'lapM', 'look', 'name', 'purpose', 'rider', 'room']);
  const other = await verify<Ticket>(secret, (await service.ticket(2, { id: 'lakeside', revision: 2 }))!.ticket, 1000);
  assert.notEqual(ticket!.rider, other!.rider);
  assert.equal(await verify<Ticket>(secret, pass!.ticket, 61_000), null);
  assert.equal(await service.ticket(1, { id: 'nowhere', revision: 2 }), null);
  assert.equal(await service.ticket(1, { id: 'lakeside', revision: 7 }), null);
});

test('who rides is shared for a few seconds and empty when the service is away', async () => {
  let now = 1000, calls = 0;
  const lakeside = { count: 1, riders: [{ id: 7, name: 'Ola' }] };
  const fetcher = async () => { calls++; return Response.json({ 'lakeside.2': lakeside, 'other.2': lakeside, 'drammen.2': 3 }); };
  const { service } = setup(null, { now: () => now, fetcher });
  assert.deepEqual(await service.riding(), { lakeside });
  await service.riding();
  assert.equal(calls, 1);
  now += 5001;
  await service.riding();
  assert.equal(calls, 2);
  const away = setup(null, { fetcher: async () => { throw new Error('away'); } });
  assert.deepEqual(await away.service.riding(), {});
});

test('names are only for riders who are online themselves, for one user query', async () => {
  const fetcher = async () => Response.json({ 'lakeside.2': { count: 1, riders: [{ id: 7, name: 'Ola' }] } });
  const offline = setup(null, { fetcher }), online = setup({ rideTogether: on }, { fetcher });
  assert.deepEqual((await offline.service.overview(1)).riding, { lakeside: { count: 1, riders: [] } });
  assert.deepEqual((await online.service.overview(1)).riding.lakeside!.riders, [{ id: 7, name: 'Ola' }]);
  assert.equal(online.queries(), 1);
});

test('a pass with a long name in any script stays small and readable', async () => {
  const alias = 'Åsne Żółć 佐藤 Ødegår';
  const { service } = setup({ rideTogether: { ...on, alias } });
  const pass = await service.ticket(1, { id: 'lakeside', revision: 2 });
  assert.ok(pass!.ticket.length < 1000, String(pass!.ticket.length));
  assert.match(pass!.ticket, /^[\w-]+\.[\w-]+$/);
  assert.equal((await verify<Ticket>(secret, pass!.ticket, 1000))!.name, alias);
});

test('without its configuration the feature does not exist', async () => {
  const { service } = setup({ rideTogether: on }, { secret: '' });
  assert.equal(service.available, false);
  assert.equal(await service.ticket(1, { id: 'lakeside', revision: 2 }), null);
  assert.deepEqual(await service.riding(), {});
});
