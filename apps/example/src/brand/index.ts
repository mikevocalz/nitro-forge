import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { brandSurfaces, readBrand } from './surfaces';

export const brand = readBrand(Constants.expoConfig?.extra);
export const surfaces = brandSurfaces(brand, Constants.expoConfig?.version ?? '0.0.0');
export type { ForgeBrand, BrandSurfaces } from './surfaces';

/** The native resource plugin enables this only when this build embeds its editor page. */
export const wordCraftBundled = brand.engine === 'quill' && (Platform.OS === 'ios' || Platform.OS === 'android') && Constants.expoConfig?.extra?.wordcraftBundled === true;

/** Web exports serve the pinned editor from their own public asset directory. */
export const wordCraftAvailable = wordCraftBundled || (Platform.OS === 'web' && (!brand.engine || brand.engine === 'quill'));
