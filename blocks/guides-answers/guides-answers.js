export default function decorate(block) {
  const rows = [...block.children];
  const controls = document.createElement('div');
  controls.className = 'guides-answers-controls';
  const status = document.createElement('p');
  status.className = 'guides-answers-status';
  status.setAttribute('role', 'status');

  rows.forEach((row) => {
    const [label, question] = row.children;
    const text = label?.textContent.trim();
    if (!text) return;
    const prompt = question?.textContent.trim();
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      const root = document.getElementById('fb-widget-loader-root');
      const launcher = root?.querySelector('.fb-launcher');
      const frame = root?.querySelector('iframe');
      const visible = (el) => el && getComputedStyle(el).display !== 'none';
      if (!window.FlamebackWidget || (!visible(launcher) && !visible(frame))) {
        status.textContent = 'Chat is not ready. Wait a moment, or check the widget settings.';
        return;
      }
      status.textContent = '';
      if (prompt) {
        document.dispatchEvent(new CustomEvent('fb-widget-ask', { detail: { question: prompt } }));
      } else {
        window.FlamebackWidget.open();
      }
    });
    controls.append(button);
  });
  block.replaceChildren(controls, status);
}
