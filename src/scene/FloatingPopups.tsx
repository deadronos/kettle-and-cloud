import { useEffect, useSyncExternalStore, type CSSProperties } from 'react';
import { Html } from '@react-three/drei';
import { flowEngine } from '../game/flowEngine';

export function FloatingPopups() {
  const popups = useSyncExternalStore(flowEngine.subscribePopups, flowEngine.getPopupsSnapshot);

  useEffect(() => {
    if (popups.length === 0) return;
    const id = window.setInterval(() => {
      flowEngine.pruneExpiredPopups();
    }, 200);
    return () => window.clearInterval(id);
  }, [popups.length]);

  return (
    <group>
      {popups.map((p) => (
        <Html
          key={p.id}
          position={[p.x, p.y, p.z]}
          center
          zIndexRange={[5, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <span className="world-popup" style={{ '--popup-accent': p.color } as CSSProperties}>
            {p.text}
          </span>
        </Html>
      ))}
    </group>
  );
}
