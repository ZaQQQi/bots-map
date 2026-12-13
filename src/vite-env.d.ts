/// <reference types="vite/client" />

declare module '*.mjs' {
  export function findSecret(text: string): { fragment: string; description: string } | null;
  export function scanSecrets(text: string, fileName: string): void;
}