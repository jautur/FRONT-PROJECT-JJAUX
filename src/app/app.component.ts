import { Component, HostListener, NgZone, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { TranslationService } from './core/services/translation.service';
import { TranslatePipe } from './core/pipes/translate.pipe';
import { AvisService } from './services/avis.service';
import { ConfirmService } from './core/services/confirm.service';
import { PwaService } from './core/services/pwa.service';
import { PwaInstallPromptComponent } from './shared/components/pwa-install-prompt/pwa-install-prompt.component';

/**
 * Component principal arrel de l'aplicació AVISA.
 * Controla:
 * 1. El títol 'AVISA' centrat a la part superior.
 * 2. L'estat inicial transparent sobre imatge de fons.
 * 3. En fer scroll, canvi del fons del títol a color llis.
 * 4. Obertura i ocultació del menú a l'esquerra amb els apartats necessaris.
 * 5. Indicador i botó flotant d'avisos pendents a baix a la dreta.
 * 6. Guia interactiva d'instal·lació PWA ('Añadir a pantalla de inicio').
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe, PwaInstallPromptComponent],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit, OnDestroy {
  /** Nombre d'avisos pendents */
  avisosPendents = 0;

  /** Idioma actiu de la plataforma delegat en TranslationService */
  get currentLang(): 'EN' | 'VA' | 'ES' {
    return this.translationService.currentLang();
  }

  /** Indica si la pàgina actual és la de safata d'avisos */
  isAvisosPage = false;

  /** Indica si la pàgina ha fet scroll avall */
  isScrolled = false;

  /** Estat del menú lateral esquerre */
  menuObert = false;

  /** Registra si l'usuari ha ocultat voluntàriament el menú */
  menuOcultatPerUsuari = false;

  /** Estat anterior de scroll per obrir el menú només a la transició inicial */
  private wasScrolled = false;

  /** Indica si estem a la pàgina principal d'inici */
  isHomePage = true;

  /** Estat del desplegable de vista prèvia de perfil */
  perfilDropdownObert = false;

  /** Estat de connexió a la xarxa */
  isOffline = false;
  private onlineHandler = () => { this.isOffline = false; };
  private offlineHandler = () => { this.isOffline = true; };
  private scrollHandler = () => {
    const scrollY = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const shouldBeScrolled = !this.isHomePage || scrollY > 70;
    if (shouldBeScrolled !== this.isScrolled) {
      this.ngZone.run(() => {
        this.isScrolled = shouldBeScrolled;
        if (shouldBeScrolled) {
          this.wasScrolled = true;
        } else {
          this.menuObert = false;
          this.menuOcultatPerUsuari = false;
          this.wasScrolled = false;
        }
      });
    }
  };

  /** Controla la visibilitat de la barra de navegació inferior de l'aplicació (/app) */
  showBottomNav = false;

  /** Pantalla estreta (mòbil): també a la versió web es mostra la barra inferior */
  isNarrow = typeof window !== 'undefined' && window.innerWidth <= 768;

  /** La barra inferior es veu a l'entorn /app i, a la web, en pantalles de mòbil */
  get mostrarBarraInferior(): boolean {
    return this.showBottomNav || this.isNarrow;
  }

  /** Indica si la sessió de l'usuari està en mode aplicació interactiva */
  isAppMode = false;

  /** Indica si la ruta actual és la secció /app */
  isAppPage = false;

  /** Interval de refresc automàtic dels avisos en segon pla */
  private avisosInterval: any;

  /** Subscripció als canvis d'autenticació */
  private authSub?: Subscription;

  constructor(
    public readonly authService: AuthService,
    public readonly translationService: TranslationService,
    public readonly confirmService: ConfirmService,
    public readonly pwaService: PwaService,
    private readonly avisService: AvisService,
    private readonly router: Router,
    private readonly ngZone: NgZone
  ) {
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.perfilDropdownObert = false;
        const url = event.urlAfterRedirects || '';
        this.isHomePage = (url === '/' || url === '' || url.startsWith('/?') || url === '/inici' || url.startsWith('/inici?') || url.startsWith('/inici#')) && url.includes('landing=true');
        this.isAvisosPage = url.startsWith('/avisos') || url.startsWith('/app/avisos');
        this.isAppPage = url.startsWith('/app');

        // Detecció d'entorn: Versió Web (/inici) vs Versió App (/app i PWA)
        if (url.startsWith('/app') || this.pwaService.isStandalone() || this.pwaService.checkIfStandalone()) {
          this.isAppMode = true;
          this.showBottomNav = true;
          if (typeof window !== 'undefined') {
            try { sessionStorage.setItem('avisa_app_mode', 'true'); } catch {}
          }
        } else {
          // Qualsevol ruta web estàndard (/inici, /tasques-ofertes, /perfil, /blog, etc.)
          this.isAppMode = false;
          this.showBottomNav = false;
          if (typeof window !== 'undefined') {
            try { sessionStorage.removeItem('avisa_app_mode'); localStorage.removeItem('avisa_app_mode'); } catch {}
          }
        }

        this.actualitzarAvisos();
        this.actualitzarTemaApp();
        if (!this.isHomePage) {
          // A les pàgines secundàries la barra superior està disponible directament
          this.isScrolled = true;
          this.wasScrolled = true;
          this.menuObert = false;
        } else {
          this.menuOcultatPerUsuari = false;
          this.checkScroll();
        }
      }
    });

    this.authSub = this.authService.currentUser$.subscribe(() => {
      this.actualitzarAvisos();
    });
  }

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      this.isOffline = !navigator.onLine;
      window.addEventListener('online', this.onlineHandler);
      window.addEventListener('offline', this.offlineHandler);
      this.ngZone.runOutsideAngular(() => {
        window.addEventListener('scroll', this.scrollHandler, { passive: true });
      });
    }
    this.actualitzarAvisos();
    this.actualitzarTemaApp();
    this.checkScroll();

    // Comprovació periòdica dels avisos fora de la zona d'Angular per no disparar cicles innecessaris
    this.ngZone.runOutsideAngular(() => {
      this.avisosInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) {
          return;
        }
        if (this.authService.isLoggedIn()) {
          this.ngZone.run(() => {
            this.actualitzarAvisos();
          });
        }
      }, 15000);
    });
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onlineHandler);
      window.removeEventListener('offline', this.offlineHandler);
      window.removeEventListener('scroll', this.scrollHandler);
    }
    if (this.avisosInterval) {
      clearInterval(this.avisosInterval);
    }
    if (this.authSub) {
      this.authSub.unsubscribe();
    }
    if (typeof document !== 'undefined') {
      document.body.classList.remove('theme-app-dark');
      document.documentElement.classList.remove('theme-app-dark');
    }
  }

  /**
   * Refresca els avisos quan l'usuari torna a la finestra del navegador.
   */
  @HostListener('window:focus', [])
  onWindowFocus(): void {
    if (this.authService.isLoggedIn()) {
      this.actualitzarAvisos();
    }
  }

  /**
   * Determina si la pantalla actual correspon a un dispositiu mòbil o tauleta.
   */
  isMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 1100;
  }

  /**
   * Gestiona el canvi de mida de finestra per evitar que el menú quedi desplegat en mòbil.
   */
  @HostListener('window:resize', [])
  onWindowResize(): void {
    this.isNarrow = window.innerWidth <= 768;
    if (this.isMobile() && !this.menuOcultatPerUsuari && this.isHomePage) {
      this.menuObert = false;
    }
  }

  /**
   * Comprova la posició de scroll a la pàgina d'inici:
   * La barra superior (topbar) es manté amagada a dalt de tot de la portada (scrollY <= 70)
   * i apareix suaument amb tot el seu contingut pertinent quan l'usuari llisca cap avall (scrollY > 70).
   */
  private checkScroll(): void {
    if (!this.isHomePage) {
      this.isScrolled = true;
      return;
    }

    const scrollY = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    if (scrollY > 70) {
      this.isScrolled = true;
      this.wasScrolled = true;
    } else {
      this.isScrolled = false;
      this.menuObert = false;
      this.menuOcultatPerUsuari = false;
      this.wasScrolled = false;
    }
  }

  /**
   * Obre o tanca manualment el menú lateral esquerre.
   */
  toggleMenu(): void {
    this.menuObert = !this.menuObert;
    this.menuOcultatPerUsuari = !this.menuObert;
    if (this.menuObert) {
      this.perfilDropdownObert = false;
    }
  }

  /**
   * Tanca / oculta el menú lateral esquerre.
   */
  tancarMenu(): void {
    this.menuObert = false;
    this.menuOcultatPerUsuari = true;
  }

  /**
   * Canvia l'idioma seleccionat (EN, VA, ES) mitjançant el servei reactiu TranslationService.
   */
  setLanguage(lang: 'EN' | 'VA' | 'ES', event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.translationService.setLanguage(lang);
  }

  /**
   * Obre o tanca la vista prèvia desplegable de perfil.
   */
  togglePerfilDropdown(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.perfilDropdownObert = !this.perfilDropdownObert;
    if (this.perfilDropdownObert) {
      this.menuObert = false;
    }
  }

  /**
   * Tanca la vista prèvia de perfil.
   */
  tancarPerfilDropdown(): void {
    this.perfilDropdownObert = false;
  }

  /**
   * Tanca el menú de perfil si es fa clic fora d'ell.
   */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.profile-dropdown-container')) {
      this.perfilDropdownObert = false;
    }
  }

  /**
   * La tecla Escape tanca el desplegable de perfil i, si no n'hi ha, el menú lateral.
   */
  @HostListener('document:keydown.escape', [])
  onEscapePress(): void {
    if (this.perfilDropdownObert) {
      this.perfilDropdownObert = false;
    } else if (this.menuObert) {
      this.tancarMenu();
    }
  }

  isClient(): boolean {
    return this.authService.isClient();
  }

  isProfessional(): boolean {
    return this.authService.isProfessional();
  }

  isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  actualitzarAvisos(): void {
    const user = this.authService.getCurrentUser();
    if (user && (user.id || user.nom)) {
      const userKey = user.id || user.nom;
      this.avisService.getByUsuari(userKey).subscribe({
        next: (avisos) => {
          this.avisosPendents = (avisos ?? []).filter(a => !a.llegit).length;
        },
        error: () => {
          this.avisosPendents = 0;
        }
      });
    } else {
      this.avisosPendents = 0;
    }
  }

  logout(): void {
    this.authService.logout();
    this.avisosPendents = 0;
    this.router.navigate(['/login'], { queryParams: { message: 'Sessió tancada correctament.' } });
  }

  /**
   * Navega directament a la versió App mòbil (/app) i actualitza l'estat d'entorn.
   */
  anarAVersioApp(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.tancarMenu();
    this.isAppMode = true;
    this.isAppPage = true;
    this.showBottomNav = true;
    this.actualitzarTemaApp();

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('avisa_app_mode', 'true');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {}
    }

    const currentUrl = this.router.url || '';
    let target = '/app';
    if (currentUrl && !currentUrl.startsWith('/app') && currentUrl !== '/' && currentUrl !== '/inici' && !currentUrl.startsWith('/inici?')) {
      target = `/app${currentUrl.startsWith('/') ? '' : '/'}${currentUrl}`;
    }
    this.router.navigateByUrl(target);
  }

  /**
   * Navega directament a la versió Web estàndard (/inici) i restableix l'estat d'entorn.
   */
  anarAVersioWeb(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.tancarMenu();
    this.isAppMode = false;
    this.isAppPage = false;
    this.showBottomNav = false;
    this.actualitzarTemaApp();

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem('avisa_app_mode');
        localStorage.removeItem('avisa_app_mode');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {}
    }

    const currentUrl = this.router.url || '';
    let target = '/inici';
    if (currentUrl.startsWith('/app/')) {
      const stripped = currentUrl.replace('/app/', '/');
      target = stripped === '/inici' ? '/inici' : stripped;
    }
    this.router.navigateByUrl(target);
  }

  /**
   * Retorna la ruta adaptada segons l'entorn de navegació actiu:
   * - A l'entorn App mòbil (/app o rutes amb prefix /app/...), es manté el context /app.
   * - A l'entorn Web (/inici, /tasques-ofertes, etc.), s'utilitzen les rutes web estàndard.
   */
  getNavUrl(targetPath: string): string {
    const isApp = this.isAppMode || this.isAppPage || (this.router.url && this.router.url.startsWith('/app'));
    if (!isApp) {
      return targetPath === '/' ? '/inici' : targetPath;
    }
    // Entorn App:
    if (targetPath === '/' || targetPath === '/inici' || targetPath === '/app' || targetPath === '/app/inici') {
      return '/app';
    }
    if (targetPath.startsWith('/app/')) {
      return targetPath;
    }
    return targetPath.startsWith('/') ? `/app${targetPath}` : `/app/${targetPath}`;
  }

  /**
   * Determina si la pestanya 'TASQUES' està activa (/tasques-ofertes o gestió de tasques).
   */
  isTasquesActive(): boolean {
    const url = this.router.url || '';
    return url.startsWith('/app/tasques-ofertes') ||
           url.startsWith('/tasques-ofertes') ||
           url.startsWith('/app/client/les-meves-tasques') ||
           url.startsWith('/client/les-meves-tasques') ||
           url.startsWith('/app/professional/les-meves-ofertes') ||
           url.startsWith('/professional/les-meves-ofertes') ||
           url.startsWith('/app/tasca-detall') ||
           url.startsWith('/tasca-detall');
  }

  /**
   * Determina si la pestanya 'PERFIL' està activa (/perfil).
   */
  isPerfilActive(): boolean {
    const url = this.router.url || '';
    return url.startsWith('/app/perfil') || url.startsWith('/perfil');
  }

  /**
   * Determina si la pestanya 'INICI' està activa (/app, /inici o arrel).
   */
  isIniciActive(): boolean {
    const url = this.router.url || '';
    return url === '/app' ||
           url.startsWith('/app?') ||
           url.startsWith('/app#') ||
           url.startsWith('/app/inici') ||
           url === '/inici' ||
           url.startsWith('/inici?') ||
           url.startsWith('/inici#') ||
           url === '/';
  }

  /**
   * Determina si la pestanya 'AVISOS' està activa (/avisos).
   */
  isAvisosActive(): boolean {
    const url = this.router.url || '';
    return url.startsWith('/app/avisos') || url.startsWith('/avisos');
  }

  /**
   * Gestiona el clic al botó inferior d'INICI per fer lliscar suaument cap a dalt si ja s'està a Inici.
   */
  onIniciClick(event?: MouseEvent): void {
    const url = this.router.url || '';
    if (url === '/inici' || url === '/' || url === '/app' || url.startsWith('/inici?') || url.startsWith('/app?')) {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }

  /**
   * Determina si s'ha de mostrar el botó superior d'usuari/perfil a la capçalera.
   * A la secció /app i a l'entorn de l'aplicació interactiva (on ja hi ha la barra de navegació
   * inferior amb accés directe a PERFIL), el botó superior d'usuari s'elimina.
   */
  get showTopProfileBtn(): boolean {
    if (this.showBottomNav) {
      return false;
    }
    return !this.isHomePage;
  }

  /**
   * Aplica o retira la classe de fons fosc per a l'entorn de l'aplicació (/app i PWA).
   * Assegura que la transició visual siga immediata a nivell de document i shell.
   */
  private actualitzarTemaApp(): void {
    if (typeof document !== 'undefined') {
      const url = this.router?.url || '';
      const esApp = this.isAppPage || this.isAppMode || url.startsWith('/app');
      if (esApp) {
        document.body.classList.add('theme-app-dark');
        document.documentElement.classList.add('theme-app-dark');
      } else {
        document.body.classList.remove('theme-app-dark');
        document.documentElement.classList.remove('theme-app-dark');
      }
    }
  }
}
