import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const { components } = JSON.parse(await readFile('contracts/openapi.json', 'utf8'));
const schemas = components.schemas;
const check = process.argv.includes('--check');

function render(language) {
  const output = ['// Generated from contracts/openapi.json. Run npm run generate.'];
  if (language === 'kt')
    output.push('package football.blindside.contracts', '', 'import kotlinx.serialization.Serializable');
  const scalars = {
    ts: { string: 'string', integer: 'number' },
    swift: { string: 'String', integer: 'Int64' },
    kt: { string: 'String', integer: 'Long' },
  }[language];

  function type(schema) {
    if (schema.$ref) {
      const name = schema.$ref.split('/').at(-1);
      return schemas[name].type === 'object' ? name : type(schemas[name]);
    }
    if (schema.type === 'array') {
      const item = type(schema.items);
      return { ts: item + '[]', swift: '[' + item + ']', kt: 'List<' + item + '>' }[language];
    }
    if (language === 'ts' && Object.hasOwn(schema, 'const')) return JSON.stringify(schema.const);
    if (language === 'ts' && schema.enum)
      return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
    if (!scalars[schema.type]) throw new Error('Unsupported schema type ' + schema.type);
    return scalars[schema.type];
  }

  for (const [name, schema] of Object.entries(schemas)) {
    if (schema.type !== 'object') continue;
    output.push('');
    const fields = Object.entries(schema.properties);
    const optional = (key) => !schema.required.includes(key);
    if (language === 'ts') {
      output.push(
        'export interface ' + name + ' {',
        ...fields.map(([key, field]) => '  ' + key + (optional(key) ? '?: ' : ': ') + type(field) + ';'),
        '}',
      );
    } else if (language === 'swift') {
      output.push(
        'struct ' + name + ': Codable, Equatable {',
        ...fields.map(([key, field]) => '    let ' + key + ': ' + type(field) + (optional(key) ? '?' : '')),
        '}',
      );
    } else {
      output.push(
        '@Serializable',
        'data class ' + name + '(',
        ...fields.map(
          ([key, field]) => '    val ' + key + ': ' + type(field) + (optional(key) ? '? = null,' : ','),
        ),
        ')',
      );
    }
  }
  return output.join('\n') + '\n';
}

for (const [language, file] of Object.entries({
  ts: 'clients/web/contracts.ts',
  swift: 'clients/apple/Contracts.swift',
  kt: 'clients/android/contracts/Contracts.kt',
})) {
  const content = render(language);
  if (check) {
    const existing = await readFile(file, 'utf8');
    if (existing.replaceAll('\r\n', '\n') !== content) throw new Error('Stale generated contract: ' + file);
  } else {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}
