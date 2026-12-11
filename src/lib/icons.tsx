"use client";

import React from "react";
import {
  Utensils,
  ShoppingBag,
  Bus,
  Gamepad2,
  Building2,
  Smartphone,
  HeartPulse,
  BookOpen,
  MoreHorizontal,
  Briefcase,
  TrendingUp,
  Wallet,
  Coffee,
  Home,
  Car,
  Plane,
  Gift,
  Laptop,
  Music,
  Dumbbell,
  Cat,
  Shirt,
  Sparkles,
  Coins,
  type LucideProps,
} from "lucide-react";

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  Utensils,
  ShoppingBag,
  Bus,
  Gamepad2,
  Building2,
  Smartphone,
  HeartPulse,
  BookOpen,
  MoreHorizontal,
  Briefcase,
  TrendingUp,
  Wallet,
  Coffee,
  Home,
  Car,
  Plane,
  Gift,
  Laptop,
  Music,
  Dumbbell,
  Cat,
  Shirt,
  Sparkles,
  Coins,
};

interface CategoryIconProps extends LucideProps {
  name: string;
}

export function CategoryIcon({ name, ...props }: CategoryIconProps) {
  const Icon = ICON_MAP[name] || MoreHorizontal;
  return <Icon {...props} />;
}
