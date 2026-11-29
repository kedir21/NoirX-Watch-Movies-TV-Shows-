import React from 'react';
import { Check, Info, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastNotification: React.FC = () => {
  const { toast } = useApp();

  if (!toast) return null;

  const icons = {
    success: <Check size={14} className="text-white shrink-0" />,
    info: <Info size={14} className="text-white/70 shrink-0" />,
    error: <AlertCircle size={14} className="text-white shrink-0" />,
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-full border border-white/12 bg-[#161616]/95 px-4 py-2.5 text-xs font-medium text-white shadow-2xl backdrop-blur-xl">
      {icons[toast.type]}
      <span>{toast.message}</span>
    </div>
  );
};
