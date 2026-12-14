import { health } from './api';

const root = document.querySelector<HTMLElement>('#app');
health()
  .then((status) => { if (root) root.textContent = `API: ${status}`; })
  .catch((err: Error) => { if (root) root.textContent = err.message; });
