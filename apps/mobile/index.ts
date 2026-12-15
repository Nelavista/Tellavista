/**
 * App entry. `expo/AppEntry.js` imports `../../App` relative to its own folder,
 * which under pnpm is the package store, not this app, so the bundle cannot find
 * App.tsx. Registering from here works with any package manager.
 */
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
