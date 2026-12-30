import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const { components } = JSON.parse(await readFile('contracts/openapi.json', 'utf8'));
const schemas = components.schemas;
const check = process.argv.includes('--check');

function render() {
  const output = ['// Generated from contracts/openapi.json. Run npm run generate.'];
  const scalars = { string: 'string', integer: 'number' };

  function type(schema) {
    if (schema.$ref) {
      const name = schema.$ref.split('/').at(-1);
      return schemas[name].type === 'object' ? name : type(schemas[name]);
    }
    if (schema.type === 'array') return type(schema.items) + '[]';
    if (Object.hasOwn(schema, 'const')) return JSON.stringify(schema.const);
    if (schema.enum)
      return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
    if (!scalars[schema.type]) throw new Error('Unsupported schema type ' + schema.type);
    return scalars[schema.type];
  }

  for (const [name, schema] of Object.entries(schemas)) {
    if (schema.type !== 'object') continue;
    output.push('');
    const fields = Object.entries(schema.properties);
    const optional = (key) => !schema.required.includes(key);
    output.push(
      'export interface ' + name + ' {',
      ...fields.map(([key, field]) => '  ' + key + (optional(key) ? '?: ' : ': ') + type(field) + ';'),
      '}',
    );
  }
  return output.join('\n') + '\n';
}

const file = 'clients/web/contracts.ts';
const content = render();
if (check) {
  const existing = await readFile(file, 'utf8');
  if (existing.replaceAll('\r\n', '\n') !== content) throw new Error('Stale generated contract: ' + file);
} else {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}
