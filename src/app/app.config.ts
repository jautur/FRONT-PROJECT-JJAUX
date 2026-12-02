import { ApplicationConfig, isDevMode } from '@angular/core';
import { provideRouter, withPreloading, PreloadAllModules, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { appRoutes } from './app.routes';
import { apiInterceptor } from './core/interceptors/api.interceptor';
import { provideServiceWorker } from '@angular/service-worker';

/**
 * Configuració principal de l'aplicació Angular (AVISA Frontend).
 * - Enrutament principal (appRoutes) amb PreloadAllModules per càrrega lazy ultraràpida.
 * - Client HTTP amb interceptor de resiliència (apiInterceptor) que garanteix
 *   la connexió des de mòbils en xarxa local i la propagació del token JWT.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      appRoutes,
      withPreloading(PreloadAllModules),
      // Cada pàgina nova comença a dalt de tot; enrere/endavant recupera la posició i els #ancoratges funcionen
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })
    ),
    provideHttpClient(withInterceptors([apiInterceptor])),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};

