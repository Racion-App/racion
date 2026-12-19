(() => {
  const adults = document.getElementById("budget-adults");
  if (!adults) return;
  const buttons = adults.form.querySelectorAll("[data-budget-step]");
  function sync() {
    for (const button of buttons) {
      button.disabled = Number(button.dataset.budgetStep) < 0
        ? adults.valueAsNumber <= Number(adults.min)
        : adults.valueAsNumber >= Number(adults.max);
    }
  }
  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener("click", () => {
      adults.stepUp(Number(button.dataset.budgetStep));
      adults.dispatchEvent(new Event("input", { bubbles: true }));
      adults.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  adults.addEventListener("input", sync);
  window.addEventListener("pageshow", sync);
  sync();
})();
