// Real Ajv 8.20.0 standalone validators, compiled once from the sealed schemas.
// Unknown schemas are execution errors, never silently accepted.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import validators from './schema-validators.cjs';
const schemas = JSON.parse(readFileSync(new URL('./schemas.json', import.meta.url)));
export default class Ajv2020 {
  compile(schema) {
    const hash = createHash('sha256').update(JSON.stringify(schema)).digest('hex');
    const name = schemas[hash];
    if (!name || typeof validators[name] !== 'function') throw Error('EXAM_UNSEALED_SCHEMA');
    return validators[name];
  }
}
