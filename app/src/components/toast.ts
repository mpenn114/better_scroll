let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.body.appendChild(document.createElement('div'));
    el.id = 'toast';
    el.setAttribute('role', 'status');
  }
  el.textContent = message;
  el.className = 'on';
  clearTimeout(timer);
  timer = setTimeout(() => (el.className = ''), 2600);
}

export function clearToast(): void {
  const el = document.getElementById('toast');
  if (el) el.className = '';
}
