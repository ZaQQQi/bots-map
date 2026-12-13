export const SECRET_PATTERNS = [
  [/\b0x[0-9a-fA-F]{40}\b/, 'адрес кошелька 0x'],
  [/\b[0-9a-fA-F]{64}\b/, 'приватный ключ или хеш из 64 hex-символов'],
  [/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/, 'адрес кошелька base58'],
  [/\b(?:bc1|tb1)[a-z0-9]{25,60}\b/i, 'адрес кошелька bech32'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/, 'адрес электронной почты'],
  [/hooks\.slack\.com|discord(?:app)?\.com\/api\/webhooks|api\.telegram\.org\/bot|\/webhook(?:s)?\/[A-Za-z0-9_-]{6,}/i, 'URL или токен вебхука'],
  [/\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/, 'токен Telegram-бота'],
  [/\b(?:sk|pk|api|key|token|secret)[-_][A-Za-z0-9_-]{16,}\b/i, 'API-ключ или токен'],
  [/\b(?:token|secret|key)\s*=\s*['"]?[A-Za-z0-9._~+/=-]{12,}/i, 'значение token/secret/key'],
  [/chat[_\s-]?id\W{0,4}-?\d{5,}/i, 'chat id'],
  [/\b(?:seed|мнемоник\w*|сид-фраз\w*)\W+(?:[a-z]{3,8}\s+){5,}/i, 'seed-фраза'],
];

export function findSecret(text) {
  for (const [pattern, description] of SECRET_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return { fragment: match[0].slice(0, 24), description };
  }
  return null;
}

export function scanSecrets(text, fileName) {
  const found = findSecret(text);
  if (found) {
    throw new Error(
      `${fileName}: найдено значение, похожее на ${found.description}. Секреты в файлы не кладём`,
    );
  }
}
