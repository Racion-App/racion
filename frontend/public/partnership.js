(() => {
  const form = document.querySelector("[data-partnership-form]");
  if (!form) return;
  const contactHint = document.getElementById("partnership-contact-hint");
  const updateContactHint = () => {
    const selected = form.querySelector("[name=messenger]:checked");
    if (selected) contactHint.textContent = selected.dataset.contactHint;
  };
  form.querySelectorAll("[name=messenger]").forEach((input) => input.addEventListener("change", updateContactHint));
  updateContactHint();

  const input = document.getElementById("partnership-documents");
  const picker = form.querySelector("[data-file-picker]");
  const filesList = form.querySelector("[data-files-list]");
  const filesStatus = form.querySelector("[data-files-status]");
  const filesError = form.querySelector("[data-files-error]");
  const dismiss = form.querySelector("[data-files-dismiss]");
  const error = form.querySelector("[data-partnership-error]");
  const button = form.querySelector("button[type=submit]");
  const buttonLabel = button.textContent;
  let files = [];
  let sending = false;
  const megabyte = 1024 * 1024;
  const sizeFormat = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 });

  function showFileError(message) {
    filesError.textContent = message;
    filesError.hidden = !message;
    picker.classList.toggle("has-error", !!message);
    dismiss.hidden = !message;
    dismiss.textContent = files.length ? "Продолжить с выбранными файлами" : "Продолжить без файлов";
  }

  dismiss.addEventListener("click", () => {
    showFileError("");
    input.focus();
  });

  function showFiles() {
    filesList.replaceChildren(...files.map((file, index) => {
      const row = document.createElement("li");
      const details = document.createElement("div");
      const name = document.createElement("span");
      name.textContent = file.name;
      const size = document.createElement("small");
      size.textContent = file.size < megabyte
        ? `${Math.ceil(file.size / 1024)} КБ`
        : `${sizeFormat.format(file.size / megabyte)} МБ`;
      details.append(name, size);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-sm btn-outline-secondary";
      remove.textContent = "Убрать";
      remove.setAttribute("aria-label", `Убрать документ ${file.name}`);
      remove.addEventListener("click", () => {
        if (sending) return;
        files.splice(index, 1);
        showFileError("");
        showFiles();
        input.focus();
      });
      row.append(details, remove);
      return row;
    }));
    filesList.hidden = files.length === 0;
    filesStatus.textContent = `Выбрано ${files.length} из 3 файлов`;
  }

  function addFiles(selected) {
    if (sending || selected.length === 0) return;
    if (selected.some((file) => !/\.(pdf|docx|xlsx|pptx)$/i.test(file.name) || file.size === 0)) {
      showFileError("Выберите непустые файлы PDF, DOCX, XLSX или PPTX.");
      return;
    }
    const next = [...files, ...selected];
    if (next.length > 3) {
      showFileError("Можно приложить до трёх документов.");
      return;
    }
    if (next.reduce((size, file) => size + file.size, 0) > 10 * megabyte) {
      showFileError("Общий размер документов должен быть не больше 10 МБ.");
      return;
    }
    files = next;
    showFileError("");
    showFiles();
  }

  input.addEventListener("change", () => {
    addFiles([...input.files]);
    input.value = "";
  });

  const isFileDrag = (event) => Array.from(event.dataTransfer?.types ?? []).includes("Files");

  picker.addEventListener("dragover", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = sending ? "none" : "copy";
    picker.classList.toggle("is-dragging", !sending);
  });

  picker.addEventListener("dragleave", (event) => {
    if (!picker.contains(event.relatedTarget)) picker.classList.remove("is-dragging");
  });

  picker.addEventListener("drop", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    picker.classList.remove("is-dragging");
    addFiles([...event.dataTransfer.files]);
  });

  // Не даём браузеру открыть документ вместо формы, если файл отпустили мимо зоны.
  window.addEventListener("dragover", (event) => {
    if (isFileDrag(event)) event.preventDefault();
  });
  window.addEventListener("drop", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    picker.classList.remove("is-dragging");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    if (!filesError.hidden) {
      input.focus();
      return;
    }
    const body = new FormData(form);
    body.delete(input.name);
    for (const file of files) body.append(input.name, file);
    sending = true;
    button.disabled = true;
    button.textContent = "Отправляем…";
    error.hidden = true;
    let message = "Не удалось отправить предложение. Попробуйте ещё раз.";
    try {
      const response = await fetch(form.action, { method: "POST", body, headers: { Accept: "application/json" } });
      if (response.status === 204) {
        window.location.replace((window.racionVK ? "/vk" : "") + "/partnership?sent=1#proposal");
        return;
      }
      if (response.headers.get("Content-Type")?.includes("application/json")) {
        const result = await response.json();
        message = result.error || message;
      }
    } catch { /* поле и выбранные файлы доступны для повторной отправки */ }
    error.textContent = message;
    error.hidden = false;
    error.focus();
    sending = false;
    button.disabled = false;
    button.textContent = buttonLabel;
  });

  picker.classList.add("is-enhanced");
  form.querySelector("[data-file-label]").hidden = false;
})();
