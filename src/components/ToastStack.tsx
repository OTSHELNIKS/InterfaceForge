import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../state/AppContext';

export function ToastStack() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((item) => {
        const Icon = item.tone === 'success' ? CheckCircle2 : item.tone === 'error' ? AlertTriangle : Info;
        return (
          <div key={item.id} className={`toast toast--${item.tone}`}>
            <Icon size={17} aria-hidden="true" />
            <span>{item.message}</span>
            <button type="button" aria-label="Скрыть уведомление" onClick={() => dismissToast(item.id)}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
