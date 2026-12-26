// SPDX-License-Identifier: MIT
/** Reads and writes comma-separated files. Fields with commas, quotes or new lines are quoted. */

const quote = (value) => {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (columns, rows) =>
  [columns, ...rows.map((row) => columns.map((column) => row[column]))]
    .map((cells) => cells.map(quote).join(","))
    .join("\n") + "\n";

export const parseCsv = (text) => {
  const rows = [[]];
  let cell = "";
  let isQuoted = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const endCell = () => {
    rows.at(-1).push(cell);
    cell = "";
  };
  for (let i = 0; i < source.length; i += 1) {
    const character = source[i];
    if (isQuoted) {
      if (character !== '"') cell += character;
      else if (source[i + 1] === '"') cell += source[(i += 1)];
      else isQuoted = false;
    } else if (character === '"') isQuoted = true;
    else if (character === ",") endCell();
    else if (character === "\n") {
      endCell();
      rows.push([]);
    } else cell += character;
  }
  if (cell || rows.at(-1).length) endCell();
  const [columns, ...records] = rows.filter((row) => row.length > 1 || row[0]);
  return records.map((record) =>
    Object.fromEntries(columns.map((column, i) => [column, record[i] ?? ""])),
  );
};
