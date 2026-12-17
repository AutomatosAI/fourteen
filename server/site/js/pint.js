// "Thinking about a drink?": the app's own button, its two choices and what each one leads to.
export function startPint() {
  const button = document.getElementById('pint');
  const sheet = document.getElementById('pintsheet');
  const choices = [...document.querySelectorAll('[data-tell]')];
  button.addEventListener('click', () => {
    const open = sheet.hidden;
    sheet.hidden = !open;
    button.setAttribute('aria-expanded', open);
  });
  choices.forEach((choice) =>
    choice.addEventListener('click', () =>
      choices.forEach((other) => {
        other.setAttribute('aria-pressed', other === choice);
        document.getElementById(`tell-${other.dataset.tell}`).hidden = other !== choice;
      }),
    ),
  );
}
