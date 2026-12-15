import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'vitest';
import { mergeAttributes } from '@tiptap/core';
import { DOMSerializer } from '@tiptap/pm/model';

const require = createRequire(import.meta.url);
const { mergeAttributes: commonjsMergeAttributes }: typeof import('@tiptap/core') = require('@tiptap/core');

for (const [name, merge] of [['ESM', mergeAttributes], ['CommonJS', commonjsMergeAttributes]] as const) {
  test(`${name} Tiptap attributes cannot inherit attacker-controlled DOM attributes`, () => {
    const input: Record<string, unknown> = JSON.parse('{"__proto__":{"data-security-canary":"present","onerror":"canary"}}');
    for (const objects of [[input], [{ class: 'base' }, input, { class: 'extra' }]]) {
      const attributes = merge(...objects);
      assert.equal(Object.getPrototypeOf(attributes), Object.prototype);
      assert.equal(attributes['data-security-canary'], undefined);
      assert.equal(attributes.onerror, undefined);
      // ProseMirror only needs createElement and setAttribute to render this leaf node.
      const domAttributes: Record<string, string> = Object.create(null);
      const document = {
        createElement() {
          return {
            nodeType: 1,
            setAttribute(key: string, value: unknown) {
              domAttributes[key] = String(value);
            },
          };
        },
      };
      DOMSerializer.renderSpec(document as unknown as Document, ['span', attributes]);
      assert.equal(domAttributes['data-security-canary'], undefined);
      assert.equal(domAttributes.onerror, undefined);
    }
  });
}
