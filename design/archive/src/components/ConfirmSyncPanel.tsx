import { CheckCircle2, Download, FolderOpen } from 'lucide-react';
import {
  clearMessage,
  connectFolder,
  downloadConfirmations,
  flushToFolder,
  useNotes,
} from '../lib/confirmations';

/** Статус сохранения подтверждений и кнопки подключения папки проекта / скачивания файла */
export function ConfirmSyncPanel() {
  const { snapshot: s, undelivered } = useNotes();
  const waiting = s.actions.length;
  const bad = undelivered > 0;

  let text: string;
  let tone: 'ok' | 'warn' | 'info' = 'info';
  if (s.folder === 'granted') {
    text = `Подтверждения записываются в папку проекта${s.folderName ? ` «${s.folderName}»` : ''} (inbox/confirmations.json).`;
    tone = bad ? 'warn' : 'ok';
  } else if (s.folder === 'unsupported') {
    text =
      'Этот браузер не умеет писать в папку проекта. Нажатия хранятся в браузере; кнопка «Скачать подтверждения» кладёт файл в «Загрузки», пятничное обновление его заберёт.';
    tone = bad ? 'warn' : 'info';
  } else if (s.folder === 'none') {
    text =
      'Чтобы нажатия попадали в проект, один раз выбери папку проекта («Bots Map»). Пока нажатия хранятся только в этом браузере.';
    tone = bad ? 'warn' : 'info';
  } else {
    text =
      'Папка проекта подключена, но браузер просит разрешить запись. Нажми «Записать в папку» и разреши.';
    tone = 'warn';
  }

  return (
    <div className={`sync-panel sync-panel--${tone}`}>
      <div className="sync-panel__text">
        {tone === 'ok' && <CheckCircle2 size={15} />}
        <span>
          {text}
          {waiting > 0 && (
            <>
              {' '}
              <strong>
                Ждут пятничного обновления: {waiting}
                {undelivered > 0 ? `, не записано в файл: ${undelivered}` : ''}.
              </strong>
            </>
          )}
        </span>
      </div>
      <div className="sync-panel__buttons">
        {s.folder === 'none' && (
          <button type="button" className="btn-ghost" onClick={() => void connectFolder()}>
            <FolderOpen size={14} />
            Выбрать папку проекта
          </button>
        )}
        {(s.folder === 'prompt' || s.folder === 'denied') && (
          <button type="button" className="btn-ghost" onClick={() => void flushToFolder()}>
            <FolderOpen size={14} />
            Записать в папку
          </button>
        )}
        {s.folder === 'granted' && bad && (
          <button type="button" className="btn-ghost" onClick={() => void flushToFolder()}>
            <FolderOpen size={14} />
            Записать в папку
          </button>
        )}
        {waiting > 0 && (
          <button type="button" className="btn-ghost" onClick={downloadConfirmations}>
            <Download size={14} />
            Скачать подтверждения
          </button>
        )}
      </div>
      {s.message && (
        <div
          className={`sync-panel__msg sync-panel__msg--${s.message.kind}`}
          role="status"
          onClick={clearMessage}
        >
          {s.message.text}
        </div>
      )}
    </div>
  );
}
