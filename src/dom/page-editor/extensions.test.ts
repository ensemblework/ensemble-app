import { getSchema } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';

import { pageExtensions } from './extensions';
import { EXTRA_ATTR, OPAQUE_BLOCK, OPAQUE_INLINE, OPAQUE_MARK, PAGE_SCHEMA } from './page-doc';

/**
 * The same comparison as hub-web's `schema-spec.test.ts`: the data parts of every node and mark
 * spec (no parsing, rendering or callbacks), in schema order. When the web's schema changes, copy
 * `packages/shared-types/src/page-schema.json` from ensemblework/ensemble and update `extensions.ts`.
 */
const UNDEFINED_DEFAULT = { undefinedDefault: true };
const PHONE_ONLY = new Set([OPAQUE_BLOCK, OPAQUE_INLINE, OPAQUE_MARK]);

function plain(spec: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(spec)) {
    if (value === undefined || typeof value === 'function' || key === 'parseDOM') continue;
    if (key === 'attrs' && value && typeof value === 'object') {
      const attrs = Object.entries(value as Record<string, Record<string, unknown>>)
        .filter(([name]) => name !== EXTRA_ATTR)
        .map(([name, attr]) => {
          if (!Object.prototype.hasOwnProperty.call(attr, 'default')) return [name, {}];
          return [name, attr.default === undefined ? { ...UNDEFINED_DEFAULT } : { default: attr.default }];
        });
      if (attrs.length) out.attrs = Object.fromEntries(attrs);
      continue;
    }
    out[key] = value;
  }
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

function schemaSpec(schema: Schema) {
  const nodes: [string, Record<string, unknown>][] = [];
  const marks: [string, Record<string, unknown>][] = [];
  schema.spec.nodes.forEach((name, spec) => {
    if (!PHONE_ONLY.has(name)) nodes.push([name, plain(spec)]);
  });
  schema.spec.marks.forEach((name, spec) => {
    if (!PHONE_ONLY.has(name)) marks.push([name, plain(spec)]);
  });
  return { topNode: schema.spec.topNode ?? 'doc', nodes, marks };
}

test("builds the web editor's page schema", () => {
  expect(schemaSpec(getSchema(pageExtensions()))).toEqual(PAGE_SCHEMA);
});

test('every page node and mark keeps unknown attributes', () => {
  const schema = getSchema(pageExtensions());
  for (const [name] of PAGE_SCHEMA.nodes) if (name !== 'text') expect(schema.nodes[name]!.spec.attrs).toHaveProperty(EXTRA_ATTR);
  for (const [name] of PAGE_SCHEMA.marks) expect(schema.marks[name]!.spec.attrs).toHaveProperty(EXTRA_ATTR);
});
