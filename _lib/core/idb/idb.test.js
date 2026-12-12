import { describe, it, expect, beforeEach } from 'vitest';
import { openDB, put, get, del, getAll } from './idb.js';

let dbSeq = 0;
function freshName() { return `test-idb-${dbSeq++}`; }

describe('openDB', () => {
  it('opens a database at the requested version', async () => {
    const db = await openDB(freshName(), 1, () => {});
    expect(db.version).toBe(1);
    db.close();
  });

  it('calls onUpgrade with (db, oldVersion, newVersion) on first open', async () => {
    let captured = null;
    const db = await openDB(freshName(), 1, (db, old, next) => {
      captured = { old, next };
    });
    expect(captured).toEqual({ old: 0, next: 1 });
    db.close();
  });

  it('rejects when onUpgrade throws', async () => {
    await expect(
      openDB(freshName(), 1, () => { throw new Error('bad migration'); })
    ).rejects.toThrow('bad migration');
  });
});

describe('openDB — upgrade behaviour', () => {
  it('does not call onUpgrade when reopening at the same version', async () => {
    const name = freshName();
    let calls = 0;
    const db1 = await openDB(name, 1, () => { calls++; });
    db1.close();
    const db2 = await openDB(name, 1, () => { calls++; });
    db2.close();
    expect(calls).toBe(1);
  });
});

describe('put and getAll', () => {
  let db;
  beforeEach(async () => {
    db = await openDB(freshName(), 1, db => {
      db.createObjectStore('items', { keyPath: 'id' });
    });
  });

  it('stores a record and retrieves it with getAll', async () => {
    await put(db, 'items', { id: '1', value: 'hello' });
    const results = await getAll(db, 'items');
    expect(results).toEqual([{ id: '1', value: 'hello' }]);
  });

  it('getAll returns empty array when store is empty', async () => {
    const results = await getAll(db, 'items');
    expect(results).toEqual([]);
  });

  it('put overwrites a record with the same key', async () => {
    await put(db, 'items', { id: '1', value: 'first' });
    await put(db, 'items', { id: '1', value: 'second' });
    const results = await getAll(db, 'items');
    expect(results).toHaveLength(1);
    expect(results[0].value).toBe('second');
  });

  it('put resolves with the stored key', async () => {
    const key = await put(db, 'items', { id: 'mykey', value: 'x' });
    expect(key).toBe('mykey');
  });
});

describe('get', () => {
  let db;
  beforeEach(async () => {
    db = await openDB(freshName(), 1, db => {
      db.createObjectStore('items', { keyPath: 'id' });
    });
  });

  it('retrieves a stored record by id', async () => {
    await put(db, 'items', { id: 'a', value: 'hello' });
    const result = await get(db, 'items', 'a');
    expect(result).toEqual({ id: 'a', value: 'hello' });
  });

  it('returns null for a missing id', async () => {
    const result = await get(db, 'items', 'missing');
    expect(result).toBeNull();
  });
});

describe('del', () => {
  let db;
  beforeEach(async () => {
    db = await openDB(freshName(), 1, db => {
      db.createObjectStore('items', { keyPath: 'id' });
    });
  });

  it('removes a record by id', async () => {
    await put(db, 'items', { id: 'a', value: 'hello' });
    await del(db, 'items', 'a');
    const results = await getAll(db, 'items');
    expect(results).toHaveLength(0);
  });

  it('is a no-op for a missing id', async () => {
    await expect(del(db, 'items', 'missing')).resolves.toBeUndefined();
  });
});

describe('write durability', () => {
  let db;
  let dbn = 0;

  beforeEach(async () => {
    db = await openDB(`durability-${dbn++}`, 1, d => {
      const store = d.createObjectStore('items', { keyPath: 'id' });
      store.createIndex('v', 'v', { unique: true });
    });
  });

  it('put rejects with the request error and leaves no record when the write fails', async () => {
    await put(db, 'items', { id: '1', v: 'same' });
    const err = await put(db, 'items', { id: '2', v: 'same' }).then(() => null, e => e);
    expect(err?.name).toBe('ConstraintError');
    expect(await get(db, 'items', '2')).toBe(null);
  });

  // aborts the transaction once the write request has already succeeded — the shape of a
  // commit-time failure (quota), where neither tx.error nor req.error is set
  function abortAfterSuccess(db) {
    const realTx = db.transaction.bind(db);
    db.transaction = (...args) => {
      const tx = realTx(...args);
      const realStore = tx.objectStore.bind(tx);
      tx.objectStore = name => {
        const store = realStore(name);
        for (const op of ['put', 'delete']) {
          const realOp = store[op].bind(store);
          store[op] = arg => {
            const req = realOp(arg);
            req.onsuccess = () => tx.abort();
            return req;
          };
        }
        return store;
      };
      return tx;
    };
    return () => { db.transaction = realTx; };
  }

  it('put rejects with a real error when the transaction aborts after the request succeeded', async () => {
    const restore = abortAfterSuccess(db);
    const err = await put(db, 'items', { id: '1', v: 'x' }).then(() => null, e => e);
    restore();

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toMatch(/aborted/);
    expect(await get(db, 'items', '1')).toBe(null);
  });

  it('del rejects with a real error when its transaction aborts after the request succeeded', async () => {
    await put(db, 'items', { id: '1', v: 'x' });
    const restore = abortAfterSuccess(db);
    const err = await del(db, 'items', '1').then(() => null, e => e);
    restore();

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toMatch(/aborted/);
    expect(await get(db, 'items', '1')).toEqual({ id: '1', v: 'x' });
  });
});
