import { Crosshair, Eye, RotateCcw, RotateCw } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore.js';

export function CameraButtons() {
  const { autoFollow, setAutoFollow, triggerCamera } = useGameStore();

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex items-center justify-between px-3">
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => triggerCamera('rotateLeft')}
          className="cr-btn-blue flex h-10 w-10 items-center justify-center rounded-xl"
          title="Rotate Left 90°"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => triggerCamera('rotateRight')}
          className="cr-btn-blue flex h-10 w-10 items-center justify-center rounded-xl"
          title="Rotate Right 90°"
        >
          <RotateCw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => triggerCamera('reset')}
          className="cr-btn-blue flex h-10 w-10 items-center justify-center rounded-xl"
          title="Reset Camera"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => setAutoFollow(!autoFollow)}
        className={`pointer-events-auto flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs ${
          autoFollow ? 'cr-btn-green' : 'cr-btn-slate'
        }`}
      >
        <Eye className="h-3.5 w-3.5" />
        <span>Follow</span>
      </button>
    </div>
  );
}
