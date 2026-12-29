(() => {
  "use strict";
  const letters = Array.from("àâäæçéèêëîïôöœùûüÿ");
  function create(answer) {
    const toolbar = document.createElement("div");
    toolbar.className = "expr-accents";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "French accented characters");
    toolbar.setAttribute("aria-controls", answer.id);
    let uppercase = false, active = 0;
    const button = () => {
      const key = document.createElement("button");
      key.type = "button";
      // Keep the text caret and mobile keyboard in place during pointer use.
      key.addEventListener("pointerdown", e => e.preventDefault());
      key.addEventListener("mousedown", e => e.preventDefault());
      return key;
    };
    const shift = button();
    shift.className = "expr-accent-shift";
    shift.textContent = "⇧ ABC";
    shift.setAttribute("aria-label", "Uppercase accents");
    shift.title = "Toggle uppercase letters";
    const keys = letters.map(letter => {
      const key = button();
      key.addEventListener("click", () => {
        if (answer.readOnly || answer.disabled) return;
        const char = uppercase ? letter.toUpperCase() : letter;
        const start = answer.selectionStart, end = answer.selectionEnd;
        const length = answer.value.length - (end - start) + char.length;
        if (answer.maxLength >= 0 && length > answer.maxLength) return;
        answer.focus({preventScroll: true});
        answer.setRangeText(char, start, end, "end");
        // Programmatic insertion does not emit input automatically; notify
        // both the ordinary draft saver and the timed mock word counter.
        const init = {bubbles: true, inputType: "insertText", data: char};
        const event = typeof InputEvent === "function" ? new InputEvent("input", init) : new Event("input", {bubbles: true});
        answer.dispatchEvent(event);
      });
      return key;
    });
    const controls = [shift, ...keys];
    function setActive(index, focus = false) {
      active = index;
      controls.forEach((key, i) => key.tabIndex = i === index ? 0 : -1);
      if (focus) controls[index].focus();
    }
    function updateCase() {
      shift.setAttribute("aria-pressed", String(uppercase));
      keys.forEach((key, i) => {
        const letter = uppercase ? letters[i].toUpperCase() : letters[i];
        key.textContent = letter;
        key.setAttribute("aria-label", "Insert " + letter);
        key.title = "Insert " + letter;
      });
    }
    shift.addEventListener("click", () => {
      uppercase = !uppercase;
      updateCase();
    });
    controls.forEach((key, i) => key.addEventListener("focus", () => setActive(i)));
    toolbar.addEventListener("keydown", e => {
      let next;
      if (e.key === "ArrowRight") next = (active + 1) % controls.length;
      else if (e.key === "ArrowLeft") next = (active - 1 + controls.length) % controls.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = controls.length - 1;
      else return; // Tab, Shift+Tab, Enter and Space keep their native behavior.
      e.preventDefault();
      setActive(next, true);
    });
    toolbar.append(...controls);
    updateCase();
    setActive(0);
    return toolbar;
  }
  window.TcfWritingAccents = {create};
})();
