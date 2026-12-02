import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

/**
 * Guard per a les rutes d'acció de la versió web.
 *
 * La web és l'aparador (landing, mercat en mode lectura, blog, professionals):
 * qualsevol acció (entrar, registrar-se, publicar, pressupostar, perfil, avisos...)
 * es fa a l'app. Quan algú arriba a una d'aquestes rutes des de la web, el porta
 * a la mateixa ruta dins de /app conservant els paràmetres. Un cop a l'app, el
 * webToAppGuard el manté dins de l'app.
 */
export const appOnlyGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const url = state.url.startsWith('/') ? state.url : `/${state.url}`;
  return router.parseUrl(`/app${url}`);
};
