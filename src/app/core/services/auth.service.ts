import { Injectable, Injector, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, catchError, map, of, tap } from 'rxjs';
import { Usuari, RolUsuari } from '../../models/usuari.model';
import { environment } from '../../../environments/environment';

/**
 * Model per a les credencials d'accés (email i contrasenya).
 */
export interface LoginCredentials {
  email: string;
  password?: string;
}

/**
 * Resposta del flux de recuperació de contrasenya.
 */
export interface RecuperacioResponse {
  success: boolean;
  message: string;
}

/**
 * Model per a les dades sol·licitades al registre d'un nou compte.
 * - Client: requereix nom, email, password.
 * - Professional (fill de client): requereix nom, email, password i telèfon obligatori.
 */
export interface RegisterData {
  nom: string;
  email: string;
  rol: 'CLIENT' | 'PROFESSIONAL';
  password?: string;
  telefon?: string;
  acceptedTerms?: boolean;
  acceptedPrivacy?: boolean;
}

/**
 * Servei central d'Autenticació i Gestió de Sessió de l'aplicació AVISA.
 * S'encarrega d'iniciar sessió, registrar usuaris amb model d'herència
 * (el Professional hereta totes les capacitats del Client i afegeix resolució de peticions + telèfon),
 * mantenir l'estat local a localStorage i verificar permisos d'accés.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  /** Ruta base cap a la API d'autenticació del backend */
  private readonly apiUrl = `${environment.apiUrl}/auth`;

  /** Clau utilitzada per desar l'usuari a localStorage */
  private readonly USER_KEY = 'jjaux_user';

  private readonly currentUserSubject = new BehaviorSubject<Usuari | null>(this.getCurrentUser());
  readonly currentUser$ = this.currentUserSubject.asObservable();

  private readonly injector = inject(Injector);

  constructor(private readonly http: HttpClient) {}

  /**
   * Comprova si hi ha un usuari amb sessió iniciada en aquest moment.
   * @returns true si l'usuari està autenticat, false en cas contrari
   */
  isLoggedIn(): boolean {
    return !!this.getCurrentUser();
  }

  /**
   * Recupera les dades de l'usuari actualment connectat des del magatzem local.
   * @returns Objecte Usuari o null si no hi ha sessió iniciada
   */
  getCurrentUser(): Usuari | null {
    const raw = localStorage.getItem(this.USER_KEY);
    if (!raw) return null;
    try {
      const user = JSON.parse(raw) as Usuari;
      // Les sessions anteriors guardaven el rol en minúscules
      return user?.rol ? { ...user, rol: user.rol.toUpperCase() as Usuari['rol'] } : user;
    } catch {
      return null;
    }
  }

  /**
   * Retorna el token JWT actual de l'usuari autenticat o null si no n'hi ha.
   */
  getToken(): string | null {
    return this.getCurrentUser()?.token || null;
  }

  /**
   * Desa o actualitza les dades de l'usuari a la sessió local.
   * @param user Dades de l'usuari a persistir
   */
  setCurrentUser(user: Usuari): void {
    // Les respostes de perfil no porten token: si no se'n rep un de nou, es conserva el de la sessió
    const token = user.token || this.getToken();
    const sessio = token ? { ...user, token } : user;
    localStorage.setItem(this.USER_KEY, JSON.stringify(sessio));
    this.currentUserSubject.next(sessio);
  }

  /**
   * Comprova si l'usuari connectat té permisos de client (publicar feines, gestionar les seves tasques).
   * Segons el model d'herència ("el professional és el fill del client"):
   * Només el rol CLIENT publica incidències i sol·licita ofertes: el back ho exigeix.
   */
  isClient(): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    return user.rol === 'CLIENT';
  }

  /**
   * Comprova si l'usuari connectat té permisos de professional (resoldre peticions, enviar ofertes).
   * Retorna true només per al rol PROFESSIONAL.
   */
  isProfessional(): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    return user.rol === 'PROFESSIONAL';
  }

  /**
   * Comprova si l'usuari connectat té el rol d'administrador global.
   */
  isAdmin(): boolean {
    const user = this.getCurrentUser();
    return user?.rol === 'ADMIN';
  }

  /**
   * Inicia sessió enviant les credencials al backend (/api/auth/login).
   * En cas d'èxit, desa automàticament l'usuari a la sessió local.
   * @param credentials Correu i contrasenya
   * @returns Observable amb les dades de l'usuari obtingudes
   */
  login(credentials: LoginCredentials): Observable<Usuari> {
    return this.http.post<Usuari>(`${this.apiUrl}/login`, credentials).pipe(
      tap((user) => this.setCurrentUser(user))
    );
  }

  /**
   * Registra un nou compte d'usuari al sistema (/api/auth/register).
   * @param data Dades del formulari de registre (amb telèfon inclòs si és professional)
   * @returns Observable amb l'usuari creat
   */
  register(data: RegisterData): Observable<Usuari> {
    return this.http.post<Usuari>(`${this.apiUrl}/register`, data).pipe(
      tap((user) => this.setCurrentUser(user))
    );
  }

  /**
   * Consulta el backend per verificar la sessió activa actual (/api/auth/me).
   * @returns Observable amb les dades de l'usuari
   */
  me(): Observable<Usuari> {
    return this.http.get<Usuari>(`${this.apiUrl}/me`).pipe(
      tap((user) => this.setCurrentUser(user))
    );
  }

  /**
   * Verifica l'adreça de correu mitjançant el token rebut (/api/auth/verificar-email).
   */
  verificarEmail(token: string): Observable<{ success: boolean; message: string; user?: Usuari }> {
    return this.http.get<{ success: boolean; message: string; user?: Usuari }>(
      `${this.apiUrl}/verificar-email`,
      { params: { token } }
    ).pipe(
      tap((res) => {
        if (res.success && res.user) {
          const current = this.getCurrentUser();
          if (current && current.id === res.user.id) {
            this.setCurrentUser({ ...current, emailVerificat: true });
          }
        }
      })
    );
  }

  /**
   * Sol·licita el reenviament del correu de verificació (/api/auth/reenviar-verificacio).
   */
  reenviarVerificacio(email: string): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(
      `${this.apiUrl}/reenviar-verificacio`,
      { email }
    );
  }

  /** Rol confirmat pel servidor per al token actual: evita preguntar-lo a cada navegació. */
  private rolConfirmatPer: { token: string; rol: RolUsuari } | null = null;

  /**
   * Rol de la sessió segons el servidor (/api/auth/me), no segons localStorage, que es pot editar a mà.
   * Corregeix la còpia local amb les dades del servidor. Retorna null si no hi ha sessió vàlida.
   */
  confirmarRol(): Observable<RolUsuari | null> {
    const token = this.getToken();
    if (!token) {
      return of(null);
    }
    if (this.rolConfirmatPer?.token === token) {
      return of(this.rolConfirmatPer.rol);
    }
    return this.me().pipe(
      map((usuari) => {
        const rol = (usuari?.rol || '').toUpperCase() as RolUsuari;
        this.rolConfirmatPer = { token, rol };
        return rol;
      }),
      catchError(() => of(null))
    );
  }

  /**
   * Tanca la sessió de forma completa i recarrega l'aplicació des del login.
   *
   * La recàrrega completa és el que evita que es barregen perfils: descarta tot l'estat en memòria
   * (components, serveis, avisos pendents) que, en una simple navegació del router, sobreviuria
   * i es mostraria a l'usuari següent. Abans d'esborrar el token dona de baixa les notificacions push
   * d'aquest dispositiu, perquè no segueixin arribant a l'usuari que ha sortit.
   */
  async tancarSessio(missatge = 'Sessió tancada correctament.'): Promise<void> {
    await this.donarDeBaixaPush();
    this.logout();
    window.location.replace(this.urlLogin(missatge));
  }

  /** Dona de baixa el push del dispositiu mentre encara hi ha token; mai impedeix tancar la sessió. */
  private async donarDeBaixaPush(): Promise<void> {
    try {
      const { PushService } = await import('./push.service');
      await Promise.race([
        this.injector.get(PushService).desactivar(),
        new Promise<void>((resolve) => setTimeout(resolve, 3000))
      ]);
    } catch {
      // Sense suport de push o sense xarxa: es tanca la sessió igualment
    }
  }

  /** URL absoluta del login (respecta el base href, p. ex. /avisa/) i, a l'app, el seu context /app. */
  private urlLogin(missatge: string): string {
    let appMode = false;
    try { appMode = sessionStorage.getItem('avisa_app_mode') === 'true'; } catch {}
    const url = new URL(appMode ? 'app/login' : 'login', document.baseURI);
    url.searchParams.set('message', missatge);
    return url.toString();
  }

  /**
   * Tanca la sessió eliminant les dades de l'usuari del magatzem local.
   */
  logout(): void {
    this.rolConfirmatPer = null;
    localStorage.removeItem(this.USER_KEY);
    this.currentUserSubject.next(null);
  }

  /**
   * Comprova si l'usuari connectat té un rol específic.
   * @param rol Rol a verificar ('CLIENT' | 'PROFESSIONAL' | 'ADMIN')
   * @returns true si coincideix exactament, false en cas contrari
   */
  hasRole(rol: RolUsuari): boolean {
    const user = this.getCurrentUser();
    return user?.rol === rol;
  }

  /**
   * Canvia la contrasenya d'un usuari.
   * L'administrador pot canviar la contrasenya de qualsevol usuari sense conèixer l'antiga.
   * @param userId Identificador de l'usuari
   * @param newPassword Nova contrasenya desitjada (mínim 6 caràcters)
   * @returns Observable amb el missatge de confirmació del servidor
   */
  canviarContrasenya(userId: string, newPassword: string): Observable<string> {
    return this.http.post(`${this.apiUrl}/canviar-contrasenya`, {
      userId,
      newPassword
    }, { responseType: 'text' });
  }

  /**
   * Sol·licita un codi temporal de restabliment de contrasenya (OTP) per correu/usuari (/api/auth/demanar-recuperacio).
   * @param email Correu electrònic o nom d'usuari
   * @returns Observable amb la resposta i el codi temporal de proves (en entorn local)
   */
  demanarRecuperacio(email: string): Observable<RecuperacioResponse> {
    return this.http.post<RecuperacioResponse>(`${this.apiUrl}/demanar-recuperacio`, { email });
  }

  /**
   * Valida el codi temporal de 6 dígits i actualitza la contrasenya (/api/auth/restablir-contrasenya).
   * @param email Correu electrònic o nom d'usuari
   * @param codi Codi temporal de 6 dígits
   * @param novaContrasenya Nova clau d'accés (mínim 6 caràcters)
   * @returns Observable amb el resultat del canvi
   */
  restablirContrasenya(email: string, codi: string, novaContrasenya: string): Observable<RecuperacioResponse> {
    return this.http.post<RecuperacioResponse>(`${this.apiUrl}/restablir-contrasenya`, {
      email,
      codi,
      novaContrasenya
    });
  }
}
