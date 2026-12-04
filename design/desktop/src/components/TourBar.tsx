import { useEffect } from 'react';
import { getTour } from '../lib/data';
import { useApp } from '../context/AppContext';

const AUTO_MS = 4000;

export function TourBar() {
  const { tour, setTourStep, setTourAuto, closeTour } = useApp();
  const def = tour ? getTour(tour.tourId) : undefined;
  const total = def?.steps.length ?? 0;
  const stepIndex = tour?.stepIndex ?? 0;

  useEffect(() => {
    if (!tour?.autoPlay || !def) return;
    const id = setInterval(() => {
      setTourStep(stepIndex >= total - 1 ? stepIndex : stepIndex + 1);
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [tour?.autoPlay, stepIndex, total, setTourStep, def]);

  useEffect(() => {
    if (!tour) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTour();
      if (e.key === 'ArrowLeft' && stepIndex > 0)
        setTourStep(stepIndex - 1);
      if (e.key === 'ArrowRight' && stepIndex < total - 1)
        setTourStep(stepIndex + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tour, stepIndex, total, closeTour, setTourStep]);

  if (!tour || !def) return null;

  const step = def.steps[stepIndex];
  const isLast = stepIndex >= total - 1;

  return (
    <div className="tour-bar">
      <div className="step-label">
        Шаг {stepIndex + 1} из {total}
      </div>
      <div className="caption">{step.caption}</div>
      <div className="actions">
        <button
          type="button"
          disabled={stepIndex === 0}
          onClick={() => setTourStep(stepIndex - 1)}
        >
          Назад
        </button>
        {!isLast ? (
          <button
            type="button"
            className="primary"
            onClick={() => setTourStep(stepIndex + 1)}
          >
            Далее
          </button>
        ) : (
          <button type="button" className="primary" onClick={closeTour}>
            Готово
          </button>
        )}
        <button type="button" onClick={() => setTourAuto(!tour.autoPlay)}>
          {tour.autoPlay ? 'Пауза' : 'Авто'}
        </button>
        <button type="button" onClick={closeTour}>
          Закрыть
        </button>
      </div>
    </div>
  );
}