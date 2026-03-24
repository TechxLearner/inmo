function setupPasswordToggle() {
  const toggle = document.querySelector("[data-password-toggle]");
  const input = document.querySelector("[data-password-input]");

  if (!toggle || !input) {
    return;
  }

  toggle.addEventListener("click", () => {
    const nextType = input.type === "password" ? "text" : "password";
    input.type = nextType;
    toggle.textContent = nextType === "password" ? "Show" : "Hide";
  });
}

function setupSourceSwitch() {
  const switches = Array.from(document.querySelectorAll("[data-source-switch]"));
  const groups = Array.from(document.querySelectorAll("[data-source-group]"));

  if (!switches.length || !groups.length) {
    return;
  }

  const update = () => {
    const active = switches.find((input) => input.checked)?.value || "upload";
    groups.forEach((group) => {
      group.classList.toggle("is-visible", group.dataset.sourceGroup === active);
    });
  };

  switches.forEach((input) => input.addEventListener("change", update));
  update();
}

function setupPosterPreview() {
  const input = document.querySelector('input[name="posterFile"]');
  const preview = document.querySelector("[data-poster-preview]");

  if (!input || !preview) {
    return;
  }

  input.addEventListener("change", () => {
    const [file] = input.files || [];

    if (!file) {
      preview.innerHTML = '<span class="muted">Poster preview appears here after choosing an image.</span>';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      preview.innerHTML = `<img src="${reader.result}" alt="Poster preview" />`;
    };
    reader.readAsDataURL(file);
  });
}

function setupDeleteConfirm() {
  const buttons = document.querySelectorAll("[data-confirm-delete]");
  buttons.forEach((button) => {
    button.addEventListener("click", (event) => {
      const allowed = window.confirm("Delete this video listing?");
      if (!allowed) {
        event.preventDefault();
      }
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupPasswordToggle();
  setupSourceSwitch();
  setupPosterPreview();
  setupDeleteConfirm();
});
