import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme';

// The Kerbwise "K" on a 100-unit grid: a stem and two arms, drawn as rounded strokes like the
// icon set. assets/icon.png and assets/splash-icon.png are rendered from the same geometry, so the
// native splash hands over to the in-app launch screen without a jump.
const K = 'M30 20V80M68 20L34 56M48 42L70 80';

export function BrandMark({ size, color = colors.onBrand }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
      <Path d={K} stroke={color} strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
