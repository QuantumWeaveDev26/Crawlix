import { useRef } from "react";
import type { ReactNode } from "react";

export const fieldLabel = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
export function readableValue(value: unknown): string {
  if (value == null) return "—";
  if (Array.isArray(value)) return value.map(readableValue).join(" · ");
  if (typeof value === "object")
    return Object.entries(value)
      .map(([key, item]) => `${fieldLabel(key)}: ${readableValue(item)}`)
      .join(" · ");
  return typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
}

export function SourceFields({
  value,
  onChange,
}: {
  value: Record<string, unknown>;
  onChange: (value: Record<string, unknown>) => void;
}) {
  const templates = useRef(new Map<string, unknown>());
  const blank = (item: unknown): unknown =>
    Array.isArray(item)
      ? []
      : item && typeof item === "object"
        ? Object.fromEntries(
            Object.entries(item).map(([key, value]) => [key, blank(value)]),
          )
        : typeof item === "number"
          ? 0
          : typeof item === "boolean"
            ? false
            : "";
  function render(
    item: unknown,
    label: string,
    change: (next: unknown) => void,
  ): ReactNode {
    if (Array.isArray(item) && item.length)
      templates.current.set(label, structuredClone(item[0]));
    if (Array.isArray(item))
      return (
        <fieldset
          style={{
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 12,
            minWidth: 0,
          }}
        >
          <legend>{label}</legend>
          {item.map((entry, index) => (
            <div
              key={index}
              style={{ display: "grid", gap: 8, marginBottom: 10 }}
            >
              {render(entry, `${label} ${index + 1}`, (next) =>
                change(item.map((old, i) => (i === index ? next : old))),
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => change(item.filter((_, i) => i !== index))}
              >
                Remove {label.toLowerCase()} {index + 1}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              change([...item, blank(templates.current.get(label) ?? "")])
            }
          >
            Add {label.toLowerCase()}
          </button>
        </fieldset>
      );
    if (item && typeof item === "object")
      return (
        <div style={{ display: "grid", gap: 10 }}>
          {Object.entries(item).map(([key, entry]) => (
            <div key={key}>
              {render(entry, fieldLabel(key), (next) =>
                change({ ...item, [key]: next }),
              )}
            </div>
          ))}
        </div>
      );
    if (typeof item === "boolean")
      return (
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={item}
            onChange={(e) => change(e.target.checked)}
          />
          {label}
        </label>
      );
    return (
      <label style={{ display: "grid", gap: 6 }}>
        {label}
        <input
          className="input"
          type={typeof item === "number" ? "number" : "text"}
          value={item == null ? "" : String(item)}
          onChange={(e) =>
            change(
              typeof item === "number"
                ? Number(e.target.value)
                : e.target.value,
            )
          }
          style={{ width: "100%", minWidth: 0 }}
        />
      </label>
    );
  }
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {Object.entries(value).map(([key, item]) => (
        <div key={key}>
          {render(item, fieldLabel(key), (next) =>
            onChange({ ...value, [key]: next }),
          )}
        </div>
      ))}
    </div>
  );
}
