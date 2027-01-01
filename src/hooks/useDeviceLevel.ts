import {useEffect, useState} from 'react';

export function useDeviceLevel(enabled: boolean) {
  const [tiltDeg, setTiltDeg] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setTiltDeg(null);
      return;
    }

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
      // Ignore flat table angles
      if (Math.abs(e.beta) < 20) {
        setTiltDeg(null);
        return;
      }
      const clamped = Math.max(-25, Math.min(25, Math.round(e.gamma * 10) / 10));
      setTiltDeg(clamped);
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [enabled]);

  return tiltDeg;
}
