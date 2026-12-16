// Classes from Basic 1 to SS 3 (Grades 1–12), grouped into four difficulty bands.
export const GRADES = [
  { id: "B1", label: "Basic 1", n: 1, group: "Primary" },
  { id: "B2", label: "Basic 2", n: 2, group: "Primary" },
  { id: "B3", label: "Basic 3", n: 3, group: "Primary" },
  { id: "B4", label: "Basic 4", n: 4, group: "Primary" },
  { id: "B5", label: "Basic 5", n: 5, group: "Primary" },
  { id: "B6", label: "Basic 6", n: 6, group: "Primary" },
  { id: "J1", label: "JSS 1", n: 7, group: "Junior Secondary" },
  { id: "J2", label: "JSS 2", n: 8, group: "Junior Secondary" },
  { id: "J3", label: "JSS 3", n: 9, group: "Junior Secondary" },
  { id: "S1", label: "SS 1", n: 10, group: "Senior Secondary" },
  { id: "S2", label: "SS 2", n: 11, group: "Senior Secondary" },
  { id: "S3", label: "SS 3", n: 12, group: "Senior Secondary" },
];

export const BANDS = {
  starter: { key: "starter", name: "Starter", classes: "Basic 1–3", stars: 1 },
  explorer: { key: "explorer", name: "Explorer", classes: "Basic 4–6", stars: 2 },
  designer: { key: "designer", name: "Designer", classes: "JSS 1–3", stars: 3 },
  pro: { key: "pro", name: "Pro", classes: "SS 1–3", stars: 4 },
};

export function bandOf(grade) {
  const n = grade.n;
  return n <= 3 ? BANDS.starter : n <= 6 ? BANDS.explorer : n <= 9 ? BANDS.designer : BANDS.pro;
}

// Older classes in the same band get a little less time (100%, 92%, 85%).
export function timeFactor(grade) {
  return [1, 0.92, 0.85][(grade.n - 1) % 3];
}

export const gradeById = (id) => GRADES.find((g) => g.id === id) || null;

// The class picker used on the entry screen. Calls onPick(grade) when a class is chosen.
export function renderGradePicker(container, selectedId, onPick) {
  const groups = ["Primary", "Junior Secondary", "Senior Secondary"];
  container.innerHTML = groups.map((g) => `
    <div class="grade-group"><span class="grade-group-name">${g}</span><div class="grade-row">
      ${GRADES.filter((x) => x.group === g).map((x) => `<button type="button" class="grade-btn${x.id === selectedId ? " sel" : ""}" data-id="${x.id}" aria-pressed="${x.id === selectedId}"><b>${x.label}</b><small>Grade ${x.n}</small></button>`).join("")}
    </div></div>`).join("");
  container.querySelectorAll(".grade-btn").forEach((b) => b.addEventListener("click", () => {
    container.querySelectorAll(".grade-btn").forEach((o) => { o.classList.toggle("sel", o === b); o.setAttribute("aria-pressed", String(o === b)); });
    onPick(gradeById(b.dataset.id));
  }));
}
