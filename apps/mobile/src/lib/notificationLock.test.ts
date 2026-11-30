import assert from 'node:assert/strict';
import test from 'node:test';
import { createKeyedLock } from './notificationLock';

test('runLocked serializes concurrent sync calls on the same key and recovers after rejection', async () => {
  const runLocked = createKeyedLock();
  const events: string[] = [];

  const first = runLocked('routine', async () => {
    events.push('start-1');
    await new Promise((r) => setTimeout(r, 25));
    events.push('end-1');
    return 'one';
  });

  const second = runLocked('routine', async () => {
    events.push('start-2');
    await new Promise((r) => setTimeout(r, 5));
    events.push('end-2');
    return 'two';
  });

  const [r1, r2] = await Promise.all([first, second]);
  assert.equal(r1, 'one');
  assert.equal(r2, 'two');
  assert.deepEqual(events, ['start-1', 'end-1', 'start-2', 'end-2']);

  await assert.rejects(() =>
    runLocked('routine', async () => {
      throw new Error('boom');
    }),
  );

  const recovered = await runLocked('routine', async () => 'ok');
  assert.equal(recovered, 'ok');
});
