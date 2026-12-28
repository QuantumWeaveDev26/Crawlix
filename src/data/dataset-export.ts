export function datasetCsv(items: Record<string, unknown>[]): string {
  const columns = Array.from(new Set(items.flatMap((row) => Object.keys(row))));
  const cell = (value: unknown) => {
    const text =
      value == null
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [
    columns.map(cell).join(","),
    ...items.map((row) => columns.map((key) => cell(row[key])).join(",")),
  ].join("\r\n");
}
