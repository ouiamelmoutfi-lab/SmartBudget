import React, { createContext, useContext } from 'react';
import type { Category, Preferences } from '../models/types';

export interface CarnetContextValue {
  categories: Category[];
  preferences: Preferences;
  revision: number;
  refresh: () => void;
}

export const CarnetContext = createContext<CarnetContextValue>({
  categories: [],
  preferences: { theme: 'light', currency: 'MAD' },
  revision: 0,
  refresh: () => {},
});

export function useCarnet(): CarnetContextValue {
  return useContext(CarnetContext);
}
