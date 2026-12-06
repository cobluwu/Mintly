import React from 'react';
import {
  BookOpen,
  Car,
  Coffee,
  Home,
  Plane,
  Sparkles,
  Trophy,
  Utensils,
} from 'lucide-react';
import { normalizeCircleIconKey, type CircleIconKey } from '../lib/circles';

const ICON_MAP: Record<CircleIconKey, React.ComponentType<{ className?: string }>> = {
  coffee: Coffee,
  home: Home,
  plane: Plane,
  utensils: Utensils,
  car: Car,
  sparkles: Sparkles,
  book: BookOpen,
  trophy: Trophy,
};

export const CircleIcon: React.FC<{
  iconKey?: string | null;
  className?: string;
}> = ({ iconKey, className = 'w-4 h-4' }) => {
  const normalized = normalizeCircleIconKey(iconKey);
  if (!normalized) return null;
  const IconComp = ICON_MAP[normalized];
  return <IconComp className={className} aria-hidden="true" />;
};
