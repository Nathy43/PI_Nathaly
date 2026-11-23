import { useColorScheme as useRNColorScheme } from 'react-native';

/** Use a stable fallback during server rendering. */
export function useColorScheme() {
  return useRNColorScheme() ?? 'light';
}
