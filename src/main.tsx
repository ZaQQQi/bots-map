import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './journal.css';
import './usage.css';
import './skills.css';
import { boot } from './lib/boot';

async function start() {
  const result = await boot();
  // Приложение импортируется после загрузки данных: модули данных должны быть уже подменены
  const { default: App } = await import('./App');
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App boot={result} />
    </StrictMode>,
  );
}

void start();
