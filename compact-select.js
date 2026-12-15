const compactSelects = (() => {
  const controls = new WeakMap();
  const list = document.createElement("div");
  list.id = "compact-select-options";
  list.className = "compact-options";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  document.body.append(list);

  const navigation = document.querySelector(".bottom-nav");
  let nextId = 0;
  let openControl;
  let activeIndex = -1;

  function refresh(select) {
    const control = controls.get(select);
    if (!control) return;
    const selected = select.selectedOptions[0];
    control.label.textContent = selected?.label ?? "—";
    control.label.toggleAttribute("data-equipped", Boolean(selected?.hasAttribute("data-equipped")));
    control.button.disabled = select.matches(":disabled") || !select.options.length;
    if (openControl === control) close();
  }

  function close() {
    if (!openControl) return;
    openControl.button.setAttribute("aria-expanded", "false");
    openControl.button.removeAttribute("aria-activedescendant");
    list.hidden = true;
    openControl = undefined;
    activeIndex = -1;
  }

  function position(button) {
    const padding = 6;
    const gap = 4;
    const anchor = button.getBoundingClientRect();
    const viewport = window.visualViewport;
    const leftEdge = (viewport?.offsetLeft ?? 0) + padding;
    const topEdge = (viewport?.offsetTop ?? 0) + padding;
    const rightEdge = leftEdge + (viewport?.width ?? document.documentElement.clientWidth) - 2 * padding;
    const viewportBottom = topEdge + (viewport?.height ?? window.innerHeight) - 2 * padding;
    const bottomEdge = Math.min(viewportBottom, navigation.getBoundingClientRect().top - padding);
    const width = Math.min(290, rightEdge - leftEdge);

    list.style.minWidth = Math.min(anchor.width, width) + "px";
    list.style.maxWidth = width + "px";
    const above = Math.max(0, anchor.top - topEdge - gap);
    const below = Math.max(0, bottomEdge - anchor.bottom - gap);
    const desired = Math.min(286, list.scrollHeight + 2);
    const showAbove = below < desired && above > below;
    list.style.maxHeight = Math.min(desired, showAbove ? above : below) + "px";
    list.style.left = Math.max(leftEdge, Math.min(anchor.left, rightEdge - list.offsetWidth)) + "px";
    list.style.top = (showAbove ? anchor.top - gap - list.offsetHeight : anchor.bottom + gap) + "px";
  }

  function setActive(index) {
    const row = list.children[index];
    if (!row || row.getAttribute("aria-disabled") === "true") return;
    list.children[activeIndex]?.removeAttribute("data-active");
    activeIndex = index;
    row.dataset.active = "true";
    openControl.button.setAttribute("aria-activedescendant", row.id);
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }

  function open(control) {
    close();
    openControl = control;
    const { select, button } = control;
    const rows = [...select.options].filter(option => !option.hidden).map(option => {
      const row = document.createElement("div");
      row.id = list.id + "-" + option.index;
      row.className = "compact-option";
      row.textContent = option.label;
      row.dataset.index = option.index;
      row.toggleAttribute("data-trial-equipped", option.hasAttribute("data-trial-equipped"));
      if (option.hasAttribute("data-equipped")) {
        row.dataset.equipped = "";
        row.setAttribute("aria-description", "В сборке");
      }
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(option.selected));
      if (option.matches(":disabled")) row.setAttribute("aria-disabled", "true");
      return row;
    });
    list.setAttribute("aria-label", slayLanguage.originalAttribute(button, "aria-label"));
    list.toggleAttribute("data-spell-catalog", select.id === "spell-select");
    list.toggleAttribute("data-trial-spells", select.hasAttribute("data-trial-spells"));
    list.replaceChildren(...rows);
    list.hidden = false;
    list.style.maxHeight = "";
    list.style.left = "0";
    list.style.top = "0";
    list.scrollTop = 0;
    button.setAttribute("aria-expanded", "true");
    position(button);
    const enabled = rows.filter(row => row.getAttribute("aria-disabled") !== "true");
    setActive(rows.indexOf(enabled.find(row => row.getAttribute("aria-selected") === "true") ?? enabled[0]));
  }

  function choose(row) {
    if (!row || row.getAttribute("aria-disabled") === "true") return;
    const { select, button } = openControl;
    const index = Number(row.dataset.index);
    close();
    button.focus({ preventScroll: true });
    if (index === select.selectedIndex) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    refresh(select);
  }

  function handleKey(event, control) {
    if (openControl !== control) {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        open(control);
      }
      return;
    }
    const rows = [...list.children];
    const enabled = rows.filter(row => row.getAttribute("aria-disabled") !== "true");
    const current = enabled.indexOf(rows[activeIndex]);
    let next;
    switch (event.key) {
      case "Escape": close(); break;
      case "Tab": close(); return;
      case "Enter":
      case " ": choose(rows[activeIndex]); break;
      case "ArrowDown": next = enabled[Math.min(enabled.length - 1, current + 1)]; break;
      case "ArrowUp": next = enabled[Math.max(0, current - 1)]; break;
      case "Home": next = enabled[0]; break;
      case "End": next = enabled.at(-1); break;
      default:
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
        next = [...enabled.slice(current + 1), ...enabled.slice(0, current + 1)]
          .find(row => row.textContent.toLowerCase().startsWith(event.key.toLowerCase()));
        break;
    }
    event.preventDefault();
    if (next) setActive(rows.indexOf(next));
  }

  function enhance(select) {
    if (controls.has(select)) return;
    const host = select.closest("label") ?? select.labels[0];
    const name = [...host.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent.trim()).join(" ").trim();
    const button = document.createElement("button");
    button.type = "button";
    button.id = "compact-select-" + ++nextId;
    button.className = "compact-select";
    button.setAttribute("role", "combobox");
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-controls", list.id);
    button.setAttribute("aria-expanded", "false");
    const label = document.createElement("span");
    button.append(label);
    const control = { select, button, label };
    controls.set(select, control);
    host.htmlFor = button.id;
    select.setAttribute("data-compact-enhanced", "");
    select.hidden = true;
    select.after(button);
    button.addEventListener("click", () => {
      if (openControl === control) close();
      else open(control);
    });
    button.addEventListener("keydown", event => handleKey(event, control));
    select.addEventListener("change", () => refresh(select));
    new MutationObserver(() => refresh(select)).observe(select, {
      attributes: true, attributeFilter: ["disabled", "hidden", "label", "selected"],
      childList: true, characterData: true, subtree: true,
    });
    refresh(select);
  }

  list.addEventListener("click", event => {
    const row = event.target.closest("[role=option]");
    if (openControl && row) choose(row);
  });
  document.addEventListener("pointerdown", event => {
    if (openControl && !list.contains(event.target) && !openControl.button.contains(event.target)) close();
  });
  document.addEventListener("focusin", event => {
    if (openControl && event.target !== openControl.button) close();
  });
  window.addEventListener("scroll", event => {
    if (event.target !== list) close();
  }, true);
  window.addEventListener("resize", close);
  window.visualViewport?.addEventListener("resize", close);

  document.querySelectorAll("select").forEach(enhance);
  return { enhance, refresh, focus: select => (controls.get(select)?.button ?? select).focus() };
})();

