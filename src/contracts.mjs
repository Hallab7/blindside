import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const document = JSON.parse(readFileSync(new URL('../contracts/openapi.json', import.meta.url)));
const validator = new Ajv2020({ strict: true });
addFormats(validator);
const definitions = structuredClone(document.components.schemas);
function resolveRefs(value) {
  if (!value || typeof value !== 'object') return;
  if (value.$ref) value.$ref = value.$ref.replace('#/components/schemas/', '#/$defs/');
  for (const child of Object.values(value)) resolveRefs(child);
}
resolveRefs(definitions);
validator.addSchema({ $id: 'urn:blindside:v1', $defs: definitions });
const validateCreate = validator.compile({ $ref: 'urn:blindside:v1#/$defs/CreateSession' });

export class RequestProblem extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function validateSessionCommand(command) {
  if (Number.isInteger(command?.schemaVersion) && command.schemaVersion !== 1) {
    throw new RequestProblem('unsupported_schema', 400);
  }
  if (!validateCreate(command)) throw new RequestProblem('invalid_request', 400);
  try {
    new Intl.DateTimeFormat('en', { timeZone: command.draft.schedule.timeZone });
  } catch {
    throw new RequestProblem('invalid_request', 400);
  }
  const markers = command.draft.markers;
  if (new Set(markers.map((item) => item.id)).size !== markers.length) {
    throw new RequestProblem('invalid_request', 400);
  }
  return command;
}
