import { useEffect } from 'react';
import { initAudioLifecycle } from './game/audio';
import { useGameStore } from './game/store';
import { TeaRoomScene } from './scene/TeaRoomScene';
import { TeaRoomHud } from './ui/TeaRoomHud';

export function App() {
  const applyOfflineProgress = useGameStore((s) => s.applyOfflineProgress);

  useEffect(() => {
    applyOfflineProgress();
  }, [applyOfflineProgress]);

  useEffect(() => {
    return initAudioLifecycle();
  }, []);

  return (
    <main className="app-shell">
      <TeaRoomScene />
      <TeaRoomHud />
    </main>
  );
}
