import { Monitor } from 'lucide-react';
import { isDesktop } from '../lib/desktop';

/** Веб-версия (file://): подсказка, что подтверждать замечания нужно в десктоп-приложении. В десктопе ничего не показывает. */
export function ConfirmSyncPanel() {
  if (isDesktop()) return null;
  return (
    <div className="sync-panel sync-panel--info">
      <div className="sync-panel__text">
        <Monitor size={15} />
        <span>
          Здесь только просмотр. Подтвердить исправление («Подтверждаю») или вернуть замечание в работу можно в
          десктоп-приложении «Карта ботов»: оно само запишет notes.json и отправит изменения в git.
        </span>
      </div>
    </div>
  );
}
