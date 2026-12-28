// SPDX-License-Identifier: MIT
/**
 * Labels are kept in this browser after every click. "Save CSV" writes them to a file.
 * This page works without a server, so it can't share code with the modules in ../lib.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const state = { kind: "search", who: "", list: [], index: 0, labels: {}, others: {} };
  const fields = () => window.TASKS[state.kind].fields;
  /** Both people sit together: "final" for differences, "corrected" for equal labels. */
  const isTogether = () => ["final", "corrected"].includes(state.who);
  const storageKey = (who = state.who) => `syncacademy-labels-${state.kind}-${who}`;

  const show = (text) => {
    $("message").textContent = text;
    $("message").hidden = !text;
  };

  // ── Labels ──────────────────────────────────────────────────────────────────

  const isAsked = (field, row) =>
    !field.onlyIf || Object.entries(field.onlyIf).every(([name, value]) => row[name] === value);
  const isDone = (row) => Boolean(row) && fields().every((f) => !isAsked(f, row) || row[f.name]);
  const isSame = (a, b) =>
    fields().every(
      (f) => isAsked(f, a) === isAsked(f, b) && (!isAsked(f, a) || a[f.name] === b[f.name]),
    );

  const toCsv = () => {
    const names = fields().map((f) => f.name);
    const rows = state.list
      .map(({ item }) => [item.id, state.labels[item.id]])
      .filter(([, row]) => isDone(row))
      // Equal labels that were looked at again but kept are not corrections
      .filter(([id, row]) => state.who !== "corrected" || !isSame(row, state.others.a[id]))
      .map(([id, row]) => [id, ...fields().map((f) => (isAsked(f, row) ? row[f.name] : ""))]);
    // IDs and labels never contain commas or quotes
    return [["id", ...names], ...rows].map((cells) => cells.join(",")).join("\n") + "\n";
  };

  const parseCsv = (text) => {
    const [head, ...lines] = text
      .replace(/^\uFEFF/, "")
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split(","));
    return Object.fromEntries(
      lines.map((cells) => [
        cells[0],
        Object.fromEntries(head.slice(1).map((name, i) => [name, cells[i + 1] || ""])),
      ]),
    );
  };

  // ── Order ───────────────────────────────────────────────────────────────────

  /** A fixed random number for a text, so each person gets their own steady order. */
  const hash = (text) => {
    let value = 2166136261;
    for (const character of text) value = Math.imul(value ^ character.codePointAt(0), 16777619);
    value = Math.imul(value ^ (value >>> 15), 2246822507);
    return (value ^ (value >>> 13)) >>> 0;
  };
  const inOwnOrder = (items) =>
    [...items].sort((x, y) => hash(`${state.who} ${x.id}`) - hash(`${state.who} ${y.id}`));

  const start = () => {
    const tasks = window.TASKS?.[state.kind];
    $("task").hidden = true;
    state.list = [];
    if (!tasks?.groups.length) return show("There is nothing to label in this part yet.");
    if (!state.who)
      return show("Choose who you are. Do not look at each other's labels before both are done.");
    show("");
    const ids = new Set(tasks.groups.flatMap((group) => group.items.map(({ id }) => id)));
    state.labels = JSON.parse(localStorage.getItem(storageKey()) || "{}");
    state.list = inOwnOrder(tasks.groups).flatMap((group) =>
      inOwnOrder(group.items).map((item) => ({ group, item })),
    );
    if (isTogether()) {
      const { a, b } = state.others;
      if (!a || !b) {
        state.list = [];
        return show("Open the files of annotators a and b together with “Open CSV”.");
      }
      // Otherwise the differences in the missing part would never be shown
      const missing = ["a", "b"]
        .map((who) => [who, [...ids].filter((id) => !isDone(state.others[who][id])).length])
        .filter(([, count]) => count > 0);
      if (missing.length > 0) {
        state.list = [];
        return show(
          missing
            .map(([who, count]) => `Annotator ${who} has not labelled ${count} of ${ids.size}.`)
            .join(" ") + " Finish this first, then open both files again.",
        );
      }
      const looksAgain = state.who === "corrected";
      // Search: a passage that both found to answer the question is not shown again
      const isBest = (row) => state.kind === "search" && row.grade === "2";
      state.list = state.list.filter(({ item: { id } }) =>
        looksAgain ? isSame(a[id], b[id]) && !isBest(a[id]) : !isSame(a[id], b[id]),
      );
      if (state.list.length === 0)
        return show(
          looksAgain ? "There are no equal labels." : "There are no differences to resolve.",
        );
    }
    state.index = Math.max(
      0,
      state.list.findIndex(({ item }) => !isDone(state.labels[item.id])),
    );
    return render();
  };

  // ── Page ────────────────────────────────────────────────────────────────────

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const passage = ({ text, place }) => {
    const node = element("div", "card");
    node.append(element("div", "place", place), element("div", "text", text));
    return node;
  };

  const renderForm = () => {
    const { item } = state.list[state.index];
    const row = state.labels[item.id] || {};
    $("form").replaceChildren(
      ...fields()
        .filter((f) => isAsked(f, row))
        .map((f) => {
          const set = element("fieldset");
          set.append(element("legend", "", f.label));
          f.options.forEach((option, i) => {
            const label = element("label");
            const input = element("input");
            Object.assign(input, {
              type: "radio",
              name: f.name,
              value: option.value,
              checked: row[f.name] === option.value,
            });
            input.addEventListener("change", () => choose(f.name, option.value));
            label.append(input, ` ${i + 1}. ${option.label}`);
            set.append(label);
          });
          return set;
        }),
    );
    const done = state.list.filter((task) => isDone(state.labels[task.item.id])).length;
    $("bar").max = state.list.length;
    $("bar").value = done;
    $("count").textContent = `${done} of ${state.list.length} labelled`;
  };

  const render = () => {
    const { group, item } = state.list[state.index];
    $("task").hidden = false;
    $("heading").textContent = `${state.index + 1}. ${group.heading}`;
    $("context").replaceChildren(...group.context.map(passage));
    $("item").replaceChildren(
      element(
        "div",
        "place",
        item.place ||
          (state.kind === "tutor" ? "The tutor's answer" : "Options, ✔ is the marked answer"),
      ),
      element("div", "text", item.text),
    );
    $("earlier").hidden = !isTogether();
    if (isTogether()) {
      const describe = (row) =>
        fields()
          .filter((f) => isAsked(f, row))
          .map((f) => `${f.name}: ${f.options.find((o) => o.value === row[f.name]).label}`)
          .join("; ");
      $("earlier").replaceChildren(
        ...["a", "b"].map((who) =>
          element("div", "", `Annotator ${who}: ${describe(state.others[who][item.id])}`),
        ),
      );
    }
    renderForm();
    window.scrollTo(0, 0);
  };

  const choose = (name, value) => {
    const { id } = state.list[state.index].item;
    state.labels[id] = { ...state.labels[id], [name]: value };
    localStorage.setItem(storageKey(), JSON.stringify(state.labels));
    renderForm();
    document.querySelector(`input[name="${name}"]:checked`)?.focus();
  };

  const go = (index) => {
    if (index < 0 || index >= state.list.length) return;
    state.index = index;
    render();
    $("heading").focus();
  };

  $("kind").addEventListener("change", (event) => {
    state.kind = event.target.value;
    state.others = {};
    start();
  });
  $("who").addEventListener("change", (event) => {
    state.who = event.target.value;
    start();
  });
  $("back").addEventListener("click", () => go(state.index - 1));
  $("next").addEventListener("click", () => go(state.index + 1));
  $("unlabelled").addEventListener("click", () => {
    const isOpen = ({ item }) => !isDone(state.labels[item.id]);
    const later = state.list.findIndex((task, i) => i > state.index && isOpen(task));
    go(later === -1 ? state.list.findIndex(isOpen) : later);
  });
  $("save").addEventListener("click", () => {
    if (state.list.length === 0) return;
    const link = element("a");
    link.href = URL.createObjectURL(new Blob([toCsv()], { type: "text/csv" }));
    link.download = `${state.kind}-${state.who}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    show(
      `Saved to your downloads. Put it at evaluation/labels/${link.download}. ` +
        "If the browser added a number to the name, that is the newest copy: remove the number.",
    );
  });
  $("open").addEventListener("change", async (event) => {
    const files = [...event.target.files];
    event.target.value = "";
    if (!state.who) return show("Choose who you are first.");
    const ids = new Set(
      window.TASKS[state.kind].groups.flatMap((group) => group.items.map(({ id }) => id)),
    );
    for (const file of files) {
      const rows = parseCsv(await file.text());
      // "quiz-a.csv", also as "quiz-a (1).csv" when the browser renamed a second download
      const [, name] =
        file.name.match(/^(?:[a-z]+-)?(a|b|final|corrected)(?: ?\(\d+\))?\.csv$/) || [];
      if (Object.keys(rows).some((id) => !ids.has(id)))
        return show(`${file.name} does not belong to the part chosen above.`);
      if (isTogether() && (name === "a" || name === "b")) state.others[name] = rows;
      else if (name === state.who) {
        const kept = JSON.parse(localStorage.getItem(storageKey()) || "{}");
        localStorage.setItem(storageKey(), JSON.stringify({ ...rows, ...kept }));
      } else return show(`${file.name} is not a file of the person chosen above.`);
    }
    return start();
  });
  document.addEventListener("keydown", (event) => {
    if (state.list.length === 0 || event.ctrlKey || event.metaKey || event.altKey) return;
    // Enter keeps its own meaning on these. Number keys work wherever the focus is.
    if (event.key === "Enter" && ["SELECT", "BUTTON"].includes(event.target.tagName)) return;
    const row = state.labels[state.list[state.index].item.id] || {};
    if (event.key === "Enter") {
      event.preventDefault();
      if (isDone(row)) go(state.index + 1);
    }
    const open =
      fields().find((f) => isAsked(f, row) && !row[f.name]) ||
      (fields().length === 1 && fields()[0]);
    const option = open && open.options[Number(event.key) - 1];
    if (option) {
      event.preventDefault();
      choose(open.name, option.value);
    }
  });

  start();
})();
