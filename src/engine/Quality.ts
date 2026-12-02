export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export interface QualityProfile {
  level: QualityLevel;
  index: number;
  pixelRatioCap: number;
  shadows: boolean;
  shadowMapSize: number;
  softShadows: boolean;
  bloom: boolean;
  fogFar: number;
  particleCap: number;
  decalCap: number;
  propDensity: number;
  slimeSegments: number;
  physicalSlime: boolean;
  targetFps: 30 | 60;
}
export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', index: 0, pixelRatioCap: 1, shadows: false, shadowMapSize: 512, softShadows: false, bloom: false, fogFar: 150, particleCap: 120, decalCap: 40, propDensity: 0.55, slimeSegments: 24, physicalSlime: false, targetFps: 30 },
  medium: { level: 'medium', index: 1, pixelRatioCap: 1.5, shadows: true, shadowMapSize: 1024, softShadows: false, bloom: false, fogFar: 190, particleCap: 220, decalCap: 70, propDensity: 0.8, slimeSegments: 32, physicalSlime: false, targetFps: 60 },
  high: { level: 'high', index: 2, pixelRatioCap: 2, shadows: true, shadowMapSize: 2048, softShadows: true, bloom: true, fogFar: 230, particleCap: 360, decalCap: 110, propDensity: 1, slimeSegments: 44, physicalSlime: true, targetFps: 60 },
  ultra: { level: 'ultra', index: 3, pixelRatioCap: 3, shadows: true, shadowMapSize: 4096, softShadows: true, bloom: true, fogFar: 270, particleCap: 520, decalCap: 160, propDensity: 1.15, slimeSegments: 56, physicalSlime: true, targetFps: 60 },
};

/** Heuristic first-launch profile. The PerformanceMonitor refines it with measured FPS. */
export function detectQuality(): QualityLevel {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const mem = nav.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) {
    if (mem <= 3 || cores <= 4) return 'low';
    if (mem <= 6) return 'medium';
    return 'high';
  }
  return cores >= 8 ? 'ultra' : 'high';
}
