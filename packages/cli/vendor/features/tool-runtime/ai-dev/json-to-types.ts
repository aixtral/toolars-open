/**
 * Pure-local JSON -> TypeScript Interface / Zod Schema converter.
 * Zero runtime dependencies; infers nested objects, arrays, union types, and
 * optional/nullable keys recursively.
 */

export type TypeOutputFormat = "typescript" | "zod";

export type JsonToTypesOptions = Readonly<{
  rootName: string;
  format: TypeOutputFormat;
  exportKeyword: boolean;
}>;

export type JsonToTypesResult =
  | Readonly<{ ok: true; value: string }>
  | Readonly<{ ok: false; message: string }>;

function sanitizeTypeName(raw: string): string {
  const parts = raw
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "Root";
  const pascal = parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
  return /^[A-Za-z_$]/.test(pascal) ? pascal : `Type${pascal}`;
}

function formatPropKey(key: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

type SchemaNode =
  | {
      kind: "primitive";
      type: "string" | "number" | "boolean" | "null" | "unknown";
    }
  | { kind: "array"; element: SchemaNode }
  | {
      kind: "object";
      fields: Record<string, { node: SchemaNode; optional: boolean }>;
    }
  | { kind: "union"; variants: SchemaNode[] };

function mergeNodes(a: SchemaNode, b: SchemaNode): SchemaNode {
  if (a.kind === "primitive" && b.kind === "primitive" && a.type === b.type) {
    return a;
  }
  if (a.kind === "array" && b.kind === "array") {
    return { kind: "array", element: mergeNodes(a.element, b.element) };
  }
  if (a.kind === "object" && b.kind === "object") {
    const keys = new Set([...Object.keys(a.fields), ...Object.keys(b.fields)]);
    const fields: Record<string, { node: SchemaNode; optional: boolean }> = {};
    for (const key of keys) {
      const fa = a.fields[key];
      const fb = b.fields[key];
      if (fa && fb) {
        fields[key] = {
          node: mergeNodes(fa.node, fb.node),
          optional: fa.optional || fb.optional,
        };
      } else if (fa) {
        fields[key] = { node: fa.node, optional: true };
      } else if (fb) {
        fields[key] = { node: fb.node, optional: true };
      }
    }
    return { kind: "object", fields };
  }

  const flat = (n: SchemaNode): SchemaNode[] =>
    n.kind === "union" ? n.variants : [n];
  const combined: SchemaNode[] = [];
  for (const variant of [...flat(a), ...flat(b)]) {
    const dupIndex = combined.findIndex(
      (item) => JSON.stringify(item) === JSON.stringify(variant),
    );
    if (dupIndex === -1) {
      // Merge object variants together inside unions when both are plain objects
      if (variant.kind === "object") {
        const objIdx = combined.findIndex((item) => item.kind === "object");
        if (objIdx !== -1) {
          combined[objIdx] = mergeNodes(combined[objIdx]!, variant);
          continue;
        }
      }
      combined.push(variant);
    }
  }
  return combined.length === 1
    ? combined[0]!
    : { kind: "union", variants: combined };
}

function inferSchema(value: unknown): SchemaNode {
  if (value === null) return { kind: "primitive", type: "null" };
  if (typeof value === "string") return { kind: "primitive", type: "string" };
  if (typeof value === "number") return { kind: "primitive", type: "number" };
  if (typeof value === "boolean") return { kind: "primitive", type: "boolean" };
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return { kind: "array", element: { kind: "primitive", type: "unknown" } };
    }
    let element = inferSchema(value[0]);
    for (let i = 1; i < value.length; i += 1) {
      element = mergeNodes(element, inferSchema(value[i]));
    }
    return { kind: "array", element };
  }
  if (typeof value === "object") {
    const fields: Record<string, { node: SchemaNode; optional: boolean }> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      fields[k] = { node: inferSchema(v), optional: false };
    }
    return { kind: "object", fields };
  }
  return { kind: "primitive", type: "unknown" };
}

function renderTs(node: SchemaNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  const innerPad = "  ".repeat(indent + 1);
  if (node.kind === "primitive") return node.type;
  if (node.kind === "array") {
    const elem = renderTs(node.element, indent);
    return node.element.kind === "union" ? `(${elem})[]` : `${elem}[]`;
  }
  if (node.kind === "union") {
    return node.variants.map((v) => renderTs(v, indent)).join(" | ");
  }
  const entries = Object.entries(node.fields);
  if (entries.length === 0) return "Record<string, unknown>";
  const lines = entries.map(
    ([key, meta]) =>
      `${innerPad}${formatPropKey(key)}${meta.optional ? "?" : ""}: ${renderTs(meta.node, indent + 1)};`,
  );
  return `{\n${lines.join("\n")}\n${pad}}`;
}

function renderZod(node: SchemaNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  const innerPad = "  ".repeat(indent + 1);
  if (node.kind === "primitive") {
    if (node.type === "string") return "z.string()";
    if (node.type === "number") return "z.number()";
    if (node.type === "boolean") return "z.boolean()";
    if (node.type === "null") return "z.null()";
    return "z.unknown()";
  }
  if (node.kind === "array") {
    return `z.array(${renderZod(node.element, indent)})`;
  }
  if (node.kind === "union") {
    const hasNull = node.variants.some(
      (v) => v.kind === "primitive" && v.type === "null",
    );
    const nonNull = node.variants.filter(
      (v) => !(v.kind === "primitive" && v.type === "null"),
    );
    if (hasNull && nonNull.length === 1) {
      return `${renderZod(nonNull[0]!, indent)}.nullable()`;
    }
    return `z.union([${node.variants.map((v) => renderZod(v, indent)).join(", ")}])`;
  }
  const entries = Object.entries(node.fields);
  if (entries.length === 0) return "z.record(z.string(), z.unknown())";
  const lines = entries.map(([key, meta]) => {
    const rendered = renderZod(meta.node, indent + 1);
    return `${innerPad}${formatPropKey(key)}: ${meta.optional ? `${rendered}.optional()` : rendered},`;
  });
  return `z.object({\n${lines.join("\n")}\n${pad}})`;
}

export function convertJsonToTypes(
  input: string,
  options: JsonToTypesOptions,
): JsonToTypesResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: true, value: "" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Invalid JSON",
    };
  }

  const rootName = sanitizeTypeName(options.rootName || "Root");
  const prefix = options.exportKeyword ? "export " : "";
  const schema = inferSchema(parsed);

  if (options.format === "typescript") {
    if (schema.kind === "object") {
      return {
        ok: true,
        value: `${prefix}interface ${rootName} ${renderTs(schema, 0)}`,
      };
    }
    return {
      ok: true,
      value: `${prefix}type ${rootName} = ${renderTs(schema, 0)};`,
    };
  }

  const schemaName = `${rootName}Schema`;
  return {
    ok: true,
    value: [
      'import { z } from "zod";',
      "",
      `${prefix}const ${schemaName} = ${renderZod(schema, 0)};`,
      "",
      `${prefix}type ${rootName} = z.infer<typeof ${schemaName}>;`,
    ].join("\n"),
  };
}
