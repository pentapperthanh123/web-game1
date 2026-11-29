import React, { useEffect, useRef, useState } from 'react';
import { STAGE_METRICS } from '@shared/config';

interface ScaledStageProps {
  children: React.ReactNode;
}

interface ViewportStageLayout {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

function computeViewportStageLayout(width: number, height: number): ViewportStageLayout {
  if (height > width) {
    return {
      scaleX: width / STAGE_METRICS.WIDTH,
      scaleY: height / STAGE_METRICS.HEIGHT,
      offsetX: 0,
      offsetY: 0,
    };
  }

  const uniformScale = Math.min(width / STAGE_METRICS.WIDTH, height / STAGE_METRICS.HEIGHT);
  return {
    scaleX: uniformScale,
    scaleY: uniformScale,
    offsetX: Math.max(0, (width - STAGE_METRICS.WIDTH * uniformScale) * 0.5),
    offsetY: Math.max(0, (height - STAGE_METRICS.HEIGHT * uniformScale) * 0.5),
  };
}

export const ScaledStage: React.FC<ScaledStageProps> = ({ children }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<ViewportStageLayout>(() => {
    if (typeof window === 'undefined') {
      return { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
    }
    const w = document.documentElement.clientWidth || window.innerWidth || STAGE_METRICS.WIDTH;
    const h = document.documentElement.clientHeight || window.innerHeight || STAGE_METRICS.HEIGHT;
    return computeViewportStageLayout(w, h);
  });

  useEffect(() => {
    const updateScale = () => {
      const el = containerRef.current;
      const w =
        el?.clientWidth ||
        document.documentElement.clientWidth ||
        window.innerWidth ||
        STAGE_METRICS.WIDTH;
      const h =
        el?.clientHeight ||
        document.documentElement.clientHeight ||
        window.innerHeight ||
        STAGE_METRICS.HEIGHT;
      setLayout(computeViewportStageLayout(w, h));
    };

    updateScale();
    window.addEventListener('resize', updateScale);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(updateScale);
      observer.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateScale);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-full bg-[#FFF5F7] overflow-hidden select-none"
    >
      <div
        style={{
          width: `${STAGE_METRICS.WIDTH}px`,
          height: `${STAGE_METRICS.HEIGHT}px`,
          transform: `translate(${layout.offsetX}px, ${layout.offsetY}px) scale(${layout.scaleX}, ${layout.scaleY})`,
          transformOrigin: 'top left',
        }}
        className="relative overflow-hidden shrink-0 bg-[#FFF5F7]"
      >
        {children}
      </div>
    </div>
  );
};
