const rows = [
  { start: 1,  nums: [11, 5, 12, 15, 18], end: 9 },
  { start: 2,  nums: [4, 9, 6, 7, 8],      end: 21 },
  { start: 3,  nums: [6, 8, 6, 4, 16],     end: 18 },
  { start: 14, nums: [12, 10, 16, 14, 2],  end: 35 },
  { start: 4,  nums: [6, 8, 12, 32, 30],   end: 0 },
  { start: 5,  nums: [18, 27, 20, 25, 64], end: 63 },
  { start: 9,  nums: [10, 15, 36, 45, 54], end: 128 },
];

const opSymbols = { add: "+", sub: "−", mul: "×", div: "÷" };
const LAST_COL = 6; // 0 = start, 1-5 = nums, 6 = end

// Directions a step can move in, in priority order. Moving right (dc > 0) advances toward
// END; moving straight up/down (dc === 0) stays in the same column without skipping a row.
const DIRECTIONS = [
  { dr: 0,  dc: 1, label: "across (right)" },
  { dr: -1, dc: 1, label: "diagonally up-right" },
  { dr: 1,  dc: 1, label: "diagonally down-right" },
  { dr: -1, dc: 0, label: "up" },
  { dr: 1,  dc: 0, label: "down" },
];

const state = {
  startRow: 0,
  pointer: { row: 0, col: 0 },
  path: [{ row: 0, col: 0 }],
  running: false,
  result: null, // null | 'success' | 'fail'
  rowResults: rows.map(() => null),
  timer: null,
};

const el = (id) => document.getElementById(id);

function applyOp(op, operand, value) {
  switch (op) {
    case "add": return value + operand;
    case "sub": return value - operand;
    case "mul": return value * operand;
    case "div": return operand === 0 ? NaN : value / operand;
    default: return value;
  }
}

function getRule() {
  const op = el("op").value;
  const operand = Number(el("operand").value);
  return { op, operand };
}

function ruleLabel() {
  const { op, operand } = getRule();
  return `${opSymbols[op]} ${operand}`;
}

function cellsForRow(row) {
  return [row.start, ...row.nums, row.end];
}

function cellValue(rowIdx, colIdx) {
  if (rowIdx < 0 || rowIdx >= rows.length) return undefined;
  return cellsForRow(rows[rowIdx])[colIdx];
}

function renderRowPicker() {
  const picker = el("row-picker");
  picker.innerHTML = "";
  rows.forEach((row, i) => {
    const chip = document.createElement("div");
    chip.className = "row-chip";
    if (i === state.startRow) chip.classList.add("active");
    const result = state.rowResults[i];
    if (result) chip.classList.add(result);
    chip.textContent = `Row ${i + 1} (start ${row.start})`;
    chip.addEventListener("click", () => selectStartRow(i));
    picker.appendChild(chip);
  });
}

function renderSteps() {
  const list = el("steps-list");
  list.innerHTML = "";
  const steps = [
    "Start at the number in the START box.",
    `Repeat: take the current number and apply the rule “${ruleLabel()}” to get the next number.`,
    "Look at the boxes next to the current one: across to the right, diagonally up-right, diagonally down-right, straight up, and straight down — never skipping over a box.",
    "If your result matches one of them, move into that box (right first, then diagonal up, then diagonal down, then up, then down, if more than one matches) and repeat the rule on the new number.",
    "You can't revisit a box you've already used, so the path never loops back on itself.",
    "If your result matches none of them, stop — this rule doesn’t fit here.",
    "If you land exactly on an END box, you’ve solved the pattern!",
  ];
  steps.forEach((s) => {
    const li = document.createElement("li");
    li.textContent = s;
    list.appendChild(li);
  });
  el("rule-preview").textContent = `current ${ruleLabel()} → next (→, ↗, ↘, ↑, or ↓)`;
}

function renderGrid() {
  const grid = el("grid");
  grid.innerHTML = "";
  rows.forEach((row, ri) => {
    const cells = cellsForRow(row);
    const rowEl = document.createElement("div");
    rowEl.className = "grid-row active-row";

    cells.forEach((val, ci) => {
      const cellEl = document.createElement("div");
      cellEl.className = "cell";
      if (ci === 0) {
        cellEl.classList.add("start", "clickable");
        cellEl.title = "Click to start here";
        cellEl.addEventListener("click", () => selectStartRow(ri));
      }
      if (ci === LAST_COL) cellEl.classList.add("end");
      cellEl.textContent = val;
      cellEl.dataset.row = ri;
      cellEl.dataset.col = ci;
      rowEl.appendChild(cellEl);
    });

    grid.appendChild(rowEl);
  });
  applyHighlighting();
  renderSequence();
}

function getCellEl(rowIdx, colIdx) {
  return document.querySelector(
    `.cell[data-row="${rowIdx}"][data-col="${colIdx}"]`
  );
}

function applyHighlighting() {
  document.querySelectorAll(".cell").forEach((c) => {
    c.classList.remove("current", "visited", "success", "fail");
  });

  state.path.forEach((p, i) => {
    const cellEl = getCellEl(p.row, p.col);
    if (!cellEl) return;
    if (i < state.path.length - 1) {
      cellEl.classList.add("visited");
    } else if (state.result === "success") {
      cellEl.classList.add("success");
    } else if (state.result === "fail") {
      cellEl.classList.add("fail");
    } else {
      cellEl.classList.add("current");
    }
  });
}

function renderSequence() {
  const out = el("sequence-output");
  out.innerHTML = "";
  const opLabel = ruleLabel();
  state.path.forEach((p, i) => {
    if (i > 0) {
      const arrow = document.createElement("span");
      arrow.className = "seq-arrow";
      arrow.textContent = `→ ${opLabel} →`;
      out.appendChild(arrow);
    }
    const isLast = i === state.path.length - 1;
    const span = document.createElement("span");
    span.className = "seq-num";
    if (isLast && state.result) span.classList.add(state.result);
    span.textContent = cellValue(p.row, p.col);
    out.appendChild(span);
  });
  renderPatterns();
}

function pathValues() {
  return state.path.map((p) => cellValue(p.row, p.col));
}

function detectPatterns(values) {
  if (values.length < 2) {
    return ["Take at least one step to detect a pattern."];
  }

  const findings = [];

  const allEven = values.every((v) => v % 2 === 0);
  const allOdd = values.every((v) => Math.abs(v % 2) === 1);
  if (allEven) {
    findings.push("Every number in the sequence is even.");
  } else if (allOdd) {
    findings.push("Every number in the sequence is odd.");
  } else {
    let alternates = true;
    for (let i = 1; i < values.length; i++) {
      if (values[i] % 2 === values[i - 1] % 2) {
        alternates = false;
        break;
      }
    }
    if (alternates) findings.push("The sequence alternates between odd and even numbers.");
  }

  for (let k = 2; k <= 12; k++) {
    if (values.every((v) => v % k === 0)) {
      findings.push(`Every number in the sequence is divisible by ${k}.`);
    }
  }

  const diffs = values.slice(1).map((v, i) => v - values[i]);
  if (diffs.every((d) => d === diffs[0])) {
    findings.push(`There's a common difference of ${diffs[0]} between each number (arithmetic sequence).`);
  }

  if (values.every((v) => v !== 0)) {
    const ratios = values.slice(1).map((v, i) => v / values[i]);
    if (ratios.every((r) => r === ratios[0]) && ratios[0] !== 1) {
      findings.push(`There's a common ratio of ${ratios[0]} between each number (geometric sequence).`);
    }
  }

  if (values.every((v, i) => i === 0 || v > values[i - 1])) {
    findings.push("The sequence is strictly increasing.");
  } else if (values.every((v, i) => i === 0 || v < values[i - 1])) {
    findings.push("The sequence is strictly decreasing.");
  }

  if (findings.length === 0) {
    findings.push("No simple odd/even, divisibility, arithmetic, or geometric pattern detected yet.");
  }

  return findings;
}

function renderPatterns() {
  const list = el("pattern-list");
  list.innerHTML = "";
  const findings = detectPatterns(pathValues());
  findings.forEach((text) => {
    const li = document.createElement("li");
    if (text.startsWith("Take at least")) li.classList.add("pattern-empty");
    li.textContent = text;
    list.appendChild(li);
  });
}

function setStatus(message, kind) {
  const statusEl = el("status");
  statusEl.textContent = message;
  statusEl.className = `status ${kind || "idle"}`;
}

function selectStartRow(i) {
  stopRunning();
  state.startRow = i;
  state.pointer = { row: i, col: 0 };
  state.path = [{ row: i, col: 0 }];
  state.result = null;
  state.rowResults[i] = null;
  setStatus("Ready. Press Step or Run to test your rule from this START.", "idle");
  renderRowPicker();
  renderGrid();
}

function resetActiveRow() {
  stopRunning();
  state.pointer = { row: state.startRow, col: 0 };
  state.path = [{ row: state.startRow, col: 0 }];
  state.result = null;
  state.rowResults[state.startRow] = null;
  setStatus("Reset. Press Step or Run to try again.", "idle");
  renderRowPicker();
  renderGrid();
}

function stopRunning() {
  state.running = false;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  el("run-btn").textContent = "Run";
}

function step() {
  if (state.result) return false;

  const { op, operand } = getRule();
  const { row, col } = state.pointer;
  const current = cellValue(row, col);
  const computed = applyOp(op, operand, current);

  let match = null;
  const tried = [];
  for (const dir of DIRECTIONS) {
    const candRow = row + dir.dr;
    const candCol = col + dir.dc;
    const candVal = cellValue(candRow, candCol);
    if (candVal === undefined) continue;
    if (state.path.some((p) => p.row === candRow && p.col === candCol)) continue;
    tried.push(`${dir.label} (${candVal})`);
    if (candVal === computed) {
      match = { row: candRow, col: candCol, label: dir.label };
      break;
    }
  }

  if (match) {
    state.pointer = { row: match.row, col: match.col };
    state.path.push(state.pointer);

    if (match.col === LAST_COL) {
      state.result = "success";
      state.rowResults[state.startRow] = "success";
      setStatus(
        `Success! Applying “${ruleLabel()}” takes you from START (row ${state.startRow + 1}) to END (row ${match.row + 1}) in ${state.path.length - 1} steps.`,
        "success"
      );
      renderRowPicker();
      renderGrid();
      return false;
    } else {
      setStatus(
        `${current} ${opSymbols[op]} ${operand} = ${computed} — matches the box ${match.label}! Keep going.`,
        "idle"
      );
      renderGrid();
      return true;
    }
  } else {
    state.result = "fail";
    state.rowResults[state.startRow] = "fail";
    const display = Number.isFinite(computed) ? computed : "undefined";
    const triedText = tried.length ? tried.join(", ") : "no boxes to the right";
    setStatus(
      `Stuck: ${current} ${opSymbols[op]} ${operand} = ${display}, but that doesn't match any box one step to the right (checked ${triedText}). This rule doesn’t fit here.`,
      "fail"
    );
    renderRowPicker();
    renderGrid();
    return false;
  }
}

function handleStep() {
  stopRunning();
  step();
}

function handleRun() {
  if (state.running) {
    stopRunning();
    setStatus("Paused.", "idle");
    return;
  }
  if (state.result) {
    resetActiveRow();
  }
  state.running = true;
  el("run-btn").textContent = "Pause";

  const tick = () => {
    if (!state.running) return;
    const shouldContinue = step();
    if (shouldContinue) {
      state.timer = setTimeout(tick, 650);
    } else {
      stopRunning();
    }
  };
  tick();
}

function init() {
  el("op").addEventListener("change", () => {
    renderSteps();
  });
  el("operand").addEventListener("input", () => {
    renderSteps();
  });
  el("step-btn").addEventListener("click", handleStep);
  el("run-btn").addEventListener("click", handleRun);
  el("reset-btn").addEventListener("click", resetActiveRow);

  renderRowPicker();
  renderSteps();
  renderGrid();
  setStatus("Ready. Press Step or Run to test your rule from this START.", "idle");
}

document.addEventListener("DOMContentLoaded", init);
