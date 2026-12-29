// Lightweight recursive JSON Schema (Draft 2020-12 subset) structural validator.
// Ensures descriptor.json, oracles.json, and calculator-kit.lock.json strictly conform
// to their published *.schema.json contracts (no drift between schema files and hand validators).

export function validateAgainstJsonSchema(data, schema, path = '$', errors = []) {
  if (!schema || typeof schema !== 'object') return { valid: true, errors };

  if (Object.hasOwn(schema, 'const')) {
    if (data !== schema.const) {
      errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
    }
    return { valid: errors.length === 0, errors };
  }

  if (Array.isArray(schema.enum)) {
    if (!schema.enum.includes(data)) {
      errors.push(`${path}: value ${JSON.stringify(data)} not in enum [${schema.enum.join(', ')}]`);
    }
  }

  if (schema.type) {
    const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    const actualType = data === null ? 'null' : (Array.isArray(data) ? 'array' : (typeof data === 'number' && Number.isInteger(data) ? 'integer' : typeof data));
    const typeMatches = allowedTypes.some(t =>
      t === actualType || (t === 'number' && actualType === 'integer')
    );
    if (!typeMatches) {
      errors.push(`${path}: expected type ${allowedTypes.join('|')}, got ${actualType}`);
      return { valid: errors.length === 0, errors };
    }
  }

  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push(`${path}: string shorter than minLength ${schema.minLength}`);
    }
    if (schema.pattern !== undefined && !(new RegExp(schema.pattern).test(data))) {
      errors.push(`${path}: string "${data}" does not match pattern ${schema.pattern}`);
    }
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push(`${path}: ${data} < minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push(`${path}: ${data} > maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push(`${path}: array length ${data.length} < minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && data.length > schema.maxItems) {
      errors.push(`${path}: array length ${data.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.uniqueItems) {
      const serialized = data.map(v => JSON.stringify(v));
      if (new Set(serialized).size !== serialized.length) {
        errors.push(`${path}: array items must be unique`);
      }
    }
    if (schema.items) {
      for (let i = 0; i < data.length; i++) {
        validateAgainstJsonSchema(data[i], schema.items, `${path}[${i}]`, errors);
      }
    }
  }

  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data);
    if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
      errors.push(`${path}: object has ${keys.length} properties, minProperties is ${schema.minProperties}`);
    }
    for (const req of schema.required || []) {
      if (!Object.hasOwn(data, req)) {
        errors.push(`${path}: missing required property "${req}"`);
      }
    }
    const props = schema.properties || {};
    for (const k of keys) {
      if (Object.hasOwn(props, k)) {
        validateAgainstJsonSchema(data[k], props[k], `${path}.${k}`, errors);
      } else if (schema.additionalProperties === false) {
        errors.push(`${path}: unknown property "${k}" not allowed by schema`);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        validateAgainstJsonSchema(data[k], schema.additionalProperties, `${path}.${k}`, errors);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
