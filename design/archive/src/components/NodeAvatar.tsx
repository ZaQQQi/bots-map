import { getCategory } from '../lib/data';
import { avatarUrl } from '../lib/avatars';
import { resolveIcon } from '../lib/icons';
import type { BotNodeData } from '../types';

export function NodeAvatar({
  node,
  size,
  className = '',
}: {
  node: Pick<BotNodeData, 'icon' | 'avatar' | 'category' | 'title'>;
  size: number;
  className?: string;
}) {
  const url = avatarUrl(node.avatar);
  const color = getCategory(node.category)?.color ?? '#64748b';
  if (url) {
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        className={`node-avatar ${className}`.trim()}
        style={{ width: size, height: size }}
        title={node.title}
      />
    );
  }
  return (
    <div
      className={`node-avatar node-avatar--icon ${className}`.trim()}
      style={{
        width: size,
        height: size,
        background: `${color}22`,
        color,
      }}
      title={node.title}
      aria-hidden
    >
      {resolveIcon(node.icon, Math.max(12, Math.round(size * 0.55)))}
    </div>
  );
}
