// The id generator lives in fencing-shared, because every app must mint ids
// the same way. Re-exported under the name this app has always used.
export { newId as uuid } from '../shared/schema/ids.js';
