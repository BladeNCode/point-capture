import { openDB, put, get, del, getAll } from '../idb/idb.js';
import { runMigrations, CURRENT_VERSION } from '../idb/migrations.js';

let _db = null;
let _state = {};
let _reducer = null;
let _deviceId = null;
let _lastRecordedAt = 0;
const _subs = new Map(); // key → Set<callback>

export async function boot({ dbName, version = CURRENT_VERSION, reducer, deviceId = null, migrate }) {
  _reducer = reducer;
  _deviceId = deviceId;
  _db = await openDB(dbName, version, runMigrations);
  const events = _sortEvents(await getAll(_db, 'events'));
  _state = events.reduce(reducer, {});
  _lastRecordedAt = events.length ? events[events.length - 1].recordedAt : 0;
  if (migrate) {
    try {
      const migratedState = await migrate(_state);
      if (migratedState !== _state) _state = migratedState;
    } catch (err) {
      _db = null; _state = {}; _reducer = null; _deviceId = null;
      throw err;
    }
  }
}

function _uuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // crypto.randomUUID requires a secure context; getRandomValues works everywhere
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
    (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
}

export async function dispatch(type, payload, occurredAt = Date.now()) {
  if (!_db) throw new Error('Store.dispatch called before Store.boot');
  const event = {
    id: _uuid(),
    deviceId: _deviceId,
    recordedAt: _nextRecordedAt(),
    occurredAt,
    type,
    payload,
  };
  await put(_db, 'events', event);
  const oldState = _state;
  _state = _reducer(_state, event);
  _notify(oldState, _state);
}

export function subscribe(key, cb) {
  if (!_subs.has(key)) _subs.set(key, new Set());
  _subs.get(key).add(cb);
  cb(_state[key]);
}

export function unsubscribe(key, cb) {
  _subs.get(key)?.delete(cb);
}

export function setState(key, value) {
  const oldState = _state;
  _state = { ..._state, [key]: value };
  _notify(oldState, _state);
}

export function setRuntimeState(key, value) {
  _state = { ..._state, [key]: value };
  const callbacks = _subs.get(key);
  if (callbacks) for (const cb of callbacks) cb(value);
  // intentionally no IDB write — runtime-only, must not survive a page reload
  // notifies unconditionally so re-delivery works when old === new (stale IDB scenario)
}

export function getState() {
  return _state;
}

export async function attachBlob(id, blob) {
  if (!_db) throw new Error('Store.attachBlob called before Store.boot');
  return put(_db, 'images', { id, blob });
}

export async function getBlob(id) {
  if (!_db) throw new Error('Store.getBlob called before Store.boot');
  const record = await get(_db, 'images', id);
  return record?.blob ?? null;
}

export async function deleteBlob(id) {
  if (!_db) throw new Error('Store.deleteBlob called before Store.boot');
  return del(_db, 'images', id);
}

export async function importEvents(events) {
  if (!_db) throw new Error('Store.importEvents called before Store.boot');
  for (const event of events) {
    await put(_db, 'events', event);
    if (event.recordedAt > _lastRecordedAt) _lastRecordedAt = event.recordedAt;
  }
}

export async function getAllEvents() {
  if (!_db) throw new Error('Store.getAllEvents called before Store.boot');
  return _sortEvents(await getAll(_db, 'events'));
}

export async function getAllBlobs() {
  if (!_db) throw new Error('Store.getAllBlobs called before Store.boot');
  return getAll(_db, 'images');
}

export function reset() {
  _db = null;
  _state = {};
  _reducer = null;
  _deviceId = null;
  _lastRecordedAt = 0;
  _subs.clear();
}

// recordedAt is the log ordering key, so it must be unique per device: two events in the
// same millisecond would otherwise replay in IDB key order, which is a random UUID
function _nextRecordedAt() {
  _lastRecordedAt = Math.max(Date.now(), _lastRecordedAt + 1);
  return _lastRecordedAt;
}

function _sortEvents(events) {
  return events.sort((a, b) => {
    const aDevice = a.deviceId ?? '';
    const bDevice = b.deviceId ?? '';
    return a.recordedAt - b.recordedAt || (aDevice < bDevice ? -1 : aDevice > bDevice ? 1 : 0);
  });
}

function _notify(oldState, newState) {
  for (const [key, callbacks] of _subs) {
    if (oldState[key] !== newState[key]) {
      for (const cb of callbacks) cb(newState[key]);
    }
  }
}
