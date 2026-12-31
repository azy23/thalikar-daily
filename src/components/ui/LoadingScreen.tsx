import { Loader2 } from 'lucide-react';
import { ThalikarEmblem } from '../newspaper/ThalikarEmblem';

interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({
  message = 'အချက်အလက်များ စစ်ဆေးနေပါသည်...',
}: LoadingScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="paper-sheet max-w-sm w-full px-8 py-10 text-center">
        <ThalikarEmblem className="w-16 h-16 mx-auto text-crimson mb-4" />
        <p className="text-xl font-bold text-ink tracking-wide mb-2">
          သာလိကာ သတင်းစဉ်
        </p>
        <div className="rule-double my-4" />
        <div className="inline-flex items-center gap-2 text-ink-muted text-sm font-ui">
          <Loader2 className="w-4 h-4 animate-spin text-crimson" />
          <span>{message}</span>
        </div>
      </div>
    </div>
  );
}