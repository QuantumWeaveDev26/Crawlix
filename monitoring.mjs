const transient = new Set(['fetchedAt', 'durationMs', 'loadedTime', 'retrievalUrl']);
const error = (message) => Object.assign(new Error(message), { status: 400 });
export function valueAt(row, field) {
  if (Object.hasOwn(row, field)) return row[field];
  return field.split('.').reduce((value, key) => value && typeof value === 'object' && Object.hasOwn(value, key) ? value[key] : undefined, row);
}
export function stableValue(value, ignoreTransient = true) {
  if (Array.isArray(value)) return value.map((v) => stableValue(v, ignoreTransient));
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter((key) => !ignoreTransient || !transient.has(key)).map((key) => [key, stableValue(value[key], ignoreTransient)]));
  return value;
}
const stable = (value, ignoreTransient = true) => JSON.stringify(stableValue(value, ignoreTransient));
function identity(row, fields) {
  if (fields.length) {
    const values = fields.map((field) => valueAt(row, field));
    if (values.some((value) => value === undefined || value === null || value === '')) throw error(`A record is missing an identity field: ${fields.join(', ')}. Choose fields present in every row.`);
    return stable(values, false);
  }
  for (const field of ['id', 'videoId', 'sha', 'url', 'canonicalUrl', 'repository']) if (row[field] !== undefined && row[field] !== null && row[field] !== '') return stable([field, row[field]], false);
  return stable(row);
}
export function deduplicateRows(items, fields = []) {
  const seen = new Set(); const unique = []; let duplicateCount = 0;
  for (const row of items) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw error('Dataset records must be JSON objects.');
    const key = identity(row, fields);
    if (seen.has(key)) duplicateCount++;
    else { seen.add(key); unique.push(row); }
  }
  return { items: unique, duplicateCount };
}
function watched(row, fields) {
  return fields.length ? Object.fromEntries(fields.map((field) => [field, valueAt(row, field) ?? null])) : stableValue(row);
}
export function compareRows(before, after, { keyFields = [], watchFields = [] } = {}) {
  for (const field of watchFields) if (before.length + after.length > 0 && ![...before, ...after].some((row) => valueAt(row, field) !== undefined)) throw error(`Watch field ${field} was not found in either snapshot.`);
  const oldRows = new Map(deduplicateRows(before, keyFields).items.map((row) => [identity(row, keyFields), row]));
  const newRows = new Map(deduplicateRows(after, keyFields).items.map((row) => [identity(row, keyFields), row]));
  let addedCount = 0, updatedCount = 0, removedCount = 0;
  const added = [], updated = [], removed = [];
  for (const [key, row] of newRows) {
    if (!oldRows.has(key)) { addedCount++; if (added.length < 100) added.push(row); }
    else {
      const previous = watched(oldRows.get(key), watchFields), current = watched(row, watchFields);
      if (stable(previous) !== stable(current)) { updatedCount++; if (updated.length < 100) updated.push({ key, before: previous, after: current }); }
    }
  }
  for (const [key, row] of oldRows) if (!newRows.has(key)) { removedCount++; if (removed.length < 100) removed.push(row); }
  return { addedCount, updatedCount, removedCount, changed: addedCount + updatedCount + removedCount > 0, added, updated, removed, detailLimit: 100 };
}
export function validateTask(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw error('Task must be a JSON object.');
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120) throw error('Enter a task name of at most 120 characters.');
  if (!body.input || typeof body.input !== 'object' || Array.isArray(body.input)) throw error('Task input must be a JSON object.');
  for (const field of ['keyFields', 'watchFields']) {
    if (body[field] !== undefined && (!Array.isArray(body[field]) || body[field].length > 20 || body[field].some((v) => typeof v !== 'string' || !v.trim() || v.length > 120))) throw error(`${field} must contain at most 20 non-empty field names.`);
  }
  for (const field of ['monitoring', 'deduplicate']) if (body[field] !== undefined && typeof body[field] !== 'boolean') throw error(`${field} must be true or false.`);
  const minimumItems = Number(body.minimumItems ?? 1);
  if (!Number.isInteger(minimumItems) || minimumItems < 0 || minimumItems > 100000) throw error('Minimum items must be an integer from 0 to 100000.');
  return { name: body.name.trim(), actorId: body.actorId, input: structuredClone(body.input), keyFields: [...new Set(body.keyFields || [])], watchFields: [...new Set(body.watchFields || [])], monitoring: body.monitoring !== false, deduplicate: body.deduplicate !== false, minimumItems };
}
