import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import * as Icons from 'lucide-react';

export function resolveIcon(name: string, size = 20): ReactNode {
  const Icon =
    (Icons as unknown as Record<string, LucideIcon>)[name] ?? Icons.Circle;
  return <Icon size={size} />;
}