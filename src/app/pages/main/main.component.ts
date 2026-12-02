import { CommonModule } from '@angular/common';
import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router, RouterLink, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { DashboardResponse, DashboardService } from '../../services/dashboard.service';
import { OfertaService } from '../../services/oferta.service';
import { ResenyaService } from '../../services/resenya.service';
import { AuthService } from '../../core/services/auth.service';
import { Resenya } from '../../models/resenya.model';
import { ArticleService } from '../../services/article.service';
import { Article } from '../../models/article.model';
import { ConfirmService } from '../../core/services/confirm.service';
import { PwaService } from '../../core/services/pwa.service';
import { UsuariService } from '../../services/usuari.service';
import { Usuari, urlImatgePetita } from '../../models/usuari.model';
import { TranslationService } from '../../core/services/translation.service';

import { TranslatePipe } from '../../core/pipes/translate.pipe';

/**
 * Component Principal de la Pàgina d'Inici d'AVISA (/).
 * Ofereix:
 * 1. Portada immersiva a pantalla completa amb imatge fixa de fons, títol 'AVISA' i eslògan.
 * 2. Tauler de categories amb accés ràpid per gremis.
 * 3. Mostra d'ofertes i tasques destacades amb estadístiques reals.
 * 4. Secció editorial / Blog amb articles tècnics i consells pràctics del sector local.
 * 5. Crida a l'acció tant per a clients particulars com per a professionals autònoms.
 */
import { LangPickerComponent } from '../../shared/components/lang-picker/lang-picker.component';

@Component({
  selector: 'app-main',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, LangPickerComponent],
  templateUrl: './main.component.html',
  styleUrl: './main.component.css'
})
export class MainComponent implements OnInit, OnDestroy {
  dashboard?: DashboardResponse;
  loading = true;
  error = '';
  noticeMessage = '';
  private routerEventsSub?: Subscription;

  randomPreviewTasks: any[] = [];
  randomPreviewOffers: any[] = [];

  allResenyes: Resenya[] = [];
  ressenyesDestacades: Resenya[] = [];
  allUsuaris: Usuari[] = [];
  modalContacteOferta: any | null = null;
  peticioExitDades: {
    tascaId?: string;
    titol: string;
    professional: string;
    preu: string;
  } | null = null;

  @ViewChild('proCarouselTrack') proCarouselTrack?: ElementRef<HTMLDivElement>;

  /** Determina si la ruta actual correspon a la secció exclusiva de l'app mòbil (/app) */
  get isAppPage(): boolean {
    const url = this.router.url || '';
    return url.startsWith('/app');
  }

  /**
   * Retorna la ruta adaptada a l'entorn actiu (/app per a l'aplicació o ruta estàndard per a web)
   */
  getNavUrl(path: string): string {
    if (this.isAppPage) {
      if (path === '/' || path === '/inici' || path === '/app') return '/app';
      if (path.startsWith('/app/')) return path;
      return path.startsWith('/') ? `/app${path}` : `/app/${path}`;
    }
    return path;
  }

  /**
   * Botó principal de la landing: instal·la la PWA si el navegador ho permet;
   * si no (iOS Safari, escriptori sense suport), mostra la guia d'instal·lació.
   * No porta a /app: la web i l'app són entorns separats.
   */
  async instalarApp(): Promise<void> {
    if (this.pwaService.canInstall()) {
      await this.pwaService.promptInstall();
    } else {
      this.pwaService.openInstallGuide();
    }
  }

  /** Baixa fins a la secció «Com funciona» de la landing */
  anarAComFunciona(): void {
    document.getElementById('com-funciona')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Determina si s'ha de mostrar la portada inicial immersiva (fullscreen-cover) amb el lliscador */
  get showFullscreenCover(): boolean {
    const url = this.router.url || '';
    if (url.includes('landing=true')) return true;
    return false;
  }

  /**
   * Professionals recomanats a la portada. Criteri:
   *  1. Només verificats i amb el perfil omplert (sense descripció no inspiren confiança).
   *  2. Ordenats per valoració real (mitjana i després nombre d'opinions); sense opinions, al final.
   *  3. Com a màxim 6: una selecció, no un llistat.
   */
  get prosRecomanats(): Usuari[] {
    const amb = this.allUsuaris.filter(u => u.rol === 'PROFESSIONAL' && u.verificat && (u.bio || '').trim().length > 20);
    const valor = (u: Usuari) => {
      const r = this.getRatingInfo(u);
      return r ? [parseFloat(r.mitjana), r.total] : [0, 0];
    };
    return [...amb]
      .sort((x, y) => {
        const [mx, tx] = valor(x), [my, ty] = valor(y);
        return my - mx || ty - tx || (y.logoUrl || y.fotoUrl ? 1 : 0) - (x.logoUrl || x.fotoUrl ? 1 : 0) || x.nom.localeCompare(y.nom);
      })
      .slice(0, 6);
  }

  /** Nom net per a la targeta: sense la forma jurídica (S.L., S.A.) */
  getNomComercial(pro: Usuari): string {
    return (pro.nom || '').replace(/\s*\b(S\.?L\.?U?|S\.?A\.?)\s*$/i, '').trim();
  }

  /** Obté el logotip o la foto de perfil, en la versió petita (128 px): els avatars de la portada són xicotets */
  getProFotoPerfil(pro: any): string | null {
    if (!pro) return null;
    return urlImatgePetita(pro.logoUrl || pro.fotoUrl);
  }

  /** Genera el logo representatiu de l'empresa / professional amb inicials i paleta corporativa */
  getCompanyLogo(pro: Usuari): { initial: string; bg: string; color: string } {
    const nom = (pro.nom || 'P').replace(/\(.*?\)/g, '').trim();
    // Només paraules que comencen per lletra: «Cristalleria & Finestres» dona CF, no C&
    const parts = nom.split(/\s+/).filter(w => /^\p{L}/u.test(w));
    const initial = parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : nom.substring(0, 2).toUpperCase();

    // Tons plans i sobris, a conjunt amb la marca (blau nit, carmesí, verd, rovell, grafit, blau)
    const palettes = [
      { bg: '#1f2435', color: '#ffffff' },
      { bg: '#b80028', color: '#ffffff' },
      { bg: '#0f5e52', color: '#ffffff' },
      { bg: '#8a3b12', color: '#ffffff' },
      { bg: '#3f3f46', color: '#ffffff' },
      { bg: '#1e3a8a', color: '#ffffff' }
    ];

    let hash = 0;
    for (let i = 0; i < nom.length; i++) hash = nom.charCodeAt(i) + ((hash << 5) - hash);
    const p = palettes[Math.abs(hash) % palettes.length];

    return { initial, bg: p.bg, color: p.color };
  }

  /** Categoria principal (clau de CATEGORIES.*) deduïda del nom comercial i de la descripció */
  getProSpeciality(pro: Usuari): string {
    const text = `${pro.nom || ''} ${pro.bio || ''}`.toLowerCase();
    const regles: [RegExp, string][] = [
      [/lampist|fontan|canonad/, 'Lampisteria'],
      [/clima|aerot|aire condicionat/, 'Climatització'],
      [/electr/, 'Electricitat'],
      [/pint|decoraci/, 'Pintura'],
      [/serraller|obertura de portes|seguretat/, 'Serralleria'],
      [/fuster|ebenist/, 'Fusteria'],
      [/jard|paisatg/, 'Jardineria'],
      [/netej|desinfec/, 'Neteja'],
      [/reform|constru|obres/, 'Reformes i Obres']
    ];
    return regles.find(([re]) => re.test(text))?.[1] ?? 'Altres Serveis';
  }


  constructor(
    private readonly dashboardService: DashboardService,
    private readonly ofertaService: OfertaService,
    private readonly resenyaService: ResenyaService,
    private readonly usuariService: UsuariService,
    public readonly authService: AuthService,
    private readonly articleService: ArticleService,
    private readonly confirmService: ConfirmService,
    private readonly router: Router,
    public readonly pwaService: PwaService,
    private readonly translationService: TranslationService,
    private readonly ngZone: NgZone
  ) {
    this.routerEventsSub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.generarPrevisualitzacionsAleatories();
      }
    });
  }

  ngOnDestroy(): void {
    if (this.routerEventsSub) {
      this.routerEventsSub.unsubscribe();
    }
  }

  ngOnInit(): void {
    this.loadDashboard();
    this.loadResenyes();
    this.loadUsuaris();
  }

  loadUsuaris(): void {
    this.usuariService.getProfessionals().subscribe({
      next: (users) => {
        this.allUsuaris = users ?? [];
      },
      error: () => {}
    });
  }

  loadDashboard(): void {
    this.dashboardService.getDashboard().subscribe({
      next: (dashboard) => {
        this.dashboard = dashboard;
        this.loading = false;
        this.generarPrevisualitzacionsAleatories();
      },
      error: () => {
        this.error = 'No s’ha pogut carregar el dashboard del backend.';
        this.loading = false;
      }
    });
  }

  loadResenyes(): void {
    this.resenyaService.getAll().subscribe({
      next: (res) => {
        this.allResenyes = res ?? [];
        this.ressenyesDestacades = this.barrejarArray([...this.allResenyes]).slice(0, 6);
      },
      error: () => {}
    });
  }

  getRatingInfo(pro: Usuari | string): { mitjana: string; total: number } | null {
    if (!pro) return null;
    const nom = typeof pro === 'string' ? pro : (pro.nom || '');
    const id = typeof pro === 'string' ? '' : (pro.id || '');
    const qNom = nom.toLowerCase().trim();
    const qId = id.toLowerCase().trim();

    const list = this.allResenyes.filter(
      (r) =>
        (r.treballadorNom && (r.treballadorNom.toLowerCase().trim() === qNom || (qId && r.treballadorNom.toLowerCase().trim() === qId))) ||
        (r.treballadorId && (r.treballadorId.toLowerCase().trim() === qId || (qNom && r.treballadorId.toLowerCase().trim() === qNom)))
    );
    // Sense ressenyes no hi ha puntuació (abans s'inventava un 5.0 per als verificats)
    if (list.length === 0) {
      return null;
    }
    const avg = list.reduce((a, b) => a + b.puntuacio, 0) / list.length;
    return {
      mitjana: avg.toFixed(1),
      total: list.length
    };
  }

  /** Genera previsualitzacions aleatòries perquè no surtin sempre les mateixes 3 */
  generarPrevisualitzacionsAleatories(): void {
    const allTasks = [...this.tasks];
    this.randomPreviewTasks = this.barrejarArray(allTasks).slice(0, 1);

    const allOffers = [...this.offers];
    this.randomPreviewOffers = this.barrejarArray(allOffers).slice(0, 1);
  }

  private barrejarArray<T>(array: T[]): T[] {
    const copia = [...array];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  get tasks() {
    const rawIncidencies = (this.dashboard?.incidencies ?? [])
      .filter((inc) => {
        const estat = (inc.estat || '').toLowerCase().trim();
        return !estat || estat === 'oberta' || estat === 'pendent';
      })
      .map((inc) => ({
        id: inc.id,
        title: inc.titol,
        client: inc.clientNom || (inc as any).client || '',
        category: inc.categoria?.trim() ? inc.categoria.trim() : 'Altres Serveis',
        budget: inc.budget,
        status: inc.estat || 'Oberta'
      }));

    const rawTasks = (this.dashboard?.tasks ?? [])
      .filter((task) => (task.tipus === 'incidencia' || !task.professional) && (task.estat || '').toLowerCase() === 'oberta' && task.tipus !== 'oferta' && !rawIncidencies.some(i => i.id === task.id))
      .map((task) => ({
        id: task.id,
        title: task.titol,
        client: task.client,
        category: task.categoria?.trim() ? task.categoria.trim() : 'Altres Serveis',
        budget: task.budget,
        status: task.estat
      }));

    const map = new Map<string, any>();
    for (const t of [...rawIncidencies, ...rawTasks]) {
      if (t && t.id && !map.has(t.id)) {
        map.set(t.id, t);
      }
    }
    return Array.from(map.values());
  }

  get offers() {
    const rawOffers = this.dashboard?.offers.map((offer) => {
      const associatedTask = this.dashboard?.tasks.find((task) => task.id === offer.tascaId);
      const rawCat = (offer as any).categoria || associatedTask?.categoria;
      const category = (rawCat && rawCat.trim()) ? rawCat.trim() : 'Altres Serveis';
      return {
        id: offer.id,
        professional: offer.professional,
        task: associatedTask?.titol ?? offer.tascaId,
        category,
        price: offer.price,
        note: offer.note,
        status: offer.estat
      };
    }) ?? [];

    const map = new Map<string, any>();
    for (const o of rawOffers) {
      if (o && o.id && !map.has(o.id)) {
        map.set(o.id, o);
      }
    }
    return Array.from(map.values());
  }

  /** Articles informatius del blog gestionats a través d'ArticleService */
  get articlesBlog(): Article[] {
    return this.articleService.getArticles();
  }

  /** Retorna la vista prèvia aleatòria de tasques (desactivada en favor del tauler net) */
  get previewTasks() {
    return [];
  }

  /** Retorna la vista prèvia d'ofertes (desactivada en favor del tauler net) */
  get previewOffers() {
    return [];
  }

  /**
   * Accions ràpides de l'inici de l'app segons el rol.
   * La primera és l'acció principal i es destaca.
   */
  get accionsRapides(): { titol: string; desc: string; icon: string; ruta: string; query?: Record<string, string> }[] {
    const u = (p: string) => this.getNavUrl(p);
    if (!this.authService.isLoggedIn()) {
      return [
        { titol: 'HOME.ACC_ENTRAR', desc: 'HOME.ACC_ENTRAR_DESC', icon: 'entrar', ruta: u('/login') },
        { titol: 'HOME.ACC_COMPTE_CLIENT', desc: 'HOME.ACC_COMPTE_CLIENT_DESC', icon: 'usuari', ruta: u('/registre'), query: { rol: 'CLIENT' } },
        { titol: 'HOME.ACC_COMPTE_PRO', desc: 'HOME.ACC_COMPTE_PRO_DESC', icon: 'eina', ruta: u('/registre'), query: { rol: 'PROFESSIONAL' } },
        { titol: 'HOME.ACC_EXPLORAR', desc: 'HOME.ACC_EXPLORAR_DESC', icon: 'cerca', ruta: u('/tasques-ofertes') }
      ];
    }
    if (this.authService.isAdmin()) {
      return [
        { titol: 'HOME.ACC_PANELL', desc: 'HOME.ACC_PANELL_DESC', icon: 'escut', ruta: u('/admin/panell') },
        { titol: 'HOME.ACC_EXPLORAR', desc: 'HOME.ACC_EXPLORAR_DESC', icon: 'cerca', ruta: u('/tasques-ofertes') },
        { titol: 'HOME.ACC_AVISOS', desc: 'HOME.ACC_AVISOS_DESC', icon: 'campana', ruta: u('/avisos') },
        { titol: 'HOME.ACC_PERFIL', desc: 'HOME.ACC_PERFIL_DESC', icon: 'usuari', ruta: u('/perfil') }
      ];
    }
    if (this.authService.isProfessional()) {
      return [
        { titol: 'HOME.ACC_NOVA_OFERTA', desc: 'HOME.ACC_NOVA_OFERTA_DESC', icon: 'plus', ruta: u('/professional/crear-oferta') },
        { titol: 'HOME.ACC_FEINA', desc: 'HOME.ACC_FEINA_DESC', icon: 'cerca', ruta: u('/tasques-ofertes'), query: { tipus: 'incidencies' } },
        { titol: 'HOME.ACC_PRESSUPOSTOS', desc: 'HOME.ACC_PRESSUPOSTOS_DESC', icon: 'maleta', ruta: u('/professional/les-meves-ofertes') },
        { titol: 'HOME.ACC_AVISOS', desc: 'HOME.ACC_AVISOS_DESC', icon: 'campana', ruta: u('/avisos') }
      ];
    }
    return [
      { titol: 'HOME.ACC_PUBLICAR', desc: 'HOME.ACC_PUBLICAR_DESC', icon: 'plus', ruta: u('/client/crear-tasca') },
      { titol: 'HOME.ACC_TASQUES', desc: 'HOME.ACC_TASQUES_DESC', icon: 'llista', ruta: u('/client/les-meves-tasques') },
      { titol: 'HOME.ACC_OFERTES', desc: 'HOME.ACC_OFERTES_DESC', icon: 'maleta', ruta: u('/tasques-ofertes'), query: { tipus: 'ofertes' } },
      { titol: 'HOME.ACC_AVISOS', desc: 'HOME.ACC_AVISOS_DESC', icon: 'campana', ruta: u('/avisos') }
    ];
  }

  /**
   * Novetats del mercat per a l'inici de l'app: el client veu ofertes de
   * professionals; la resta, els avisos oberts més recents.
   */
  get novetatsMercat(): { titol: string; tipus: string; items: { titol: string; categoria: string; preu: string; ruta: string | any[]; query?: Record<string, string> }[] } {
    if (this.authService.isLoggedIn() && this.authService.isClient()) {
      const items = this.offers
        .filter((o) => (o.status || '').toLowerCase() !== 'rebutjada')
        .slice(0, 3)
        .map((o) => ({
          titol: this.getOfertaTitol(o),
          categoria: o.category,
          preu: o.price || '',
          ruta: this.getNavUrl('/tasques-ofertes'),
          query: { tipus: 'ofertes' }
        }));
      return { titol: 'HOME.NOVETATS_OFERTES', tipus: 'ofertes', items };
    }
    const data = new Map<string, string>(
      (this.dashboard?.incidencies ?? []).map((i: any) => [i.id, i.createdAt || ''])
    );
    const items = [...this.tasks]
      .sort((a, b) => (data.get(b.id) || '').localeCompare(data.get(a.id) || ''))
      .slice(0, 3)
      .map((t) => ({
        titol: t.title,
        categoria: t.category,
        preu: t.budget || '',
        ruta: [this.getNavUrl('/tasca-detall'), t.id]
      }));
    return { titol: 'HOME.NOVETATS_AVISOS', tipus: 'incidencies', items };
  }

  /** Retorna el nom de l'usuari connectat per a la salutació */
  getUserName(): string {
    const user = this.authService.getCurrentUser();
    if (!user) return 'usuari';
    if (user.nom && user.nom.trim()) {
      return user.nom.trim();
    }
    if (user.email) {
      return user.email.split('@')[0];
    }
    return 'usuari';
  }

  getTaskStatusClass(status: string): string {
    return status.toLowerCase().replace(/\s+/g, '-');
  }

  getOfferStatusClass(status: string): string {
    return status.toLowerCase();
  }

  getOfertaTitol(offer: any): string {
    if (offer.titol && typeof offer.titol === 'string' && offer.titol.trim()) {
      return offer.titol.trim();
    }
    if (offer.title && typeof offer.title === 'string' && offer.title.trim()) {
      return offer.title.trim();
    }
    const note = offer.note ? String(offer.note).trim() : '';
    if (note) {
      if (note.includes(' — ')) {
        const parts = note.split(' — ');
        if (parts[0].trim()) return parts[0].trim();
      }
      if (note.includes(' - ')) {
        const parts = note.split(' - ');
        if (parts[0].trim()) return parts[0].trim();
      }
      if (note.length <= 60) {
        return note;
      }
    }
    if (offer.task && offer.task !== 'standalone') {
      return 'Pressupost per a: ' + offer.task;
    }
    if (offer.category && offer.category !== 'Altres Serveis') {
      return 'Servei de ' + offer.category;
    }
    return 'Oferta de servei professional';
  }

  getOfertaDescripcio(offer: any): string {
    const note = offer.note ? String(offer.note).trim() : '';
    if (note) {
      if (note.includes(' — ')) {
        const parts = note.split(' — ');
        const desc = parts.slice(1).join(' — ').trim();
        if (desc) return desc;
      }
      if (note.includes(' - ')) {
        const parts = note.split(' - ');
        const desc = parts.slice(1).join(' - ').trim();
        if (desc) return desc;
      }
      const titol = this.getOfertaTitol(offer);
      if (note !== titol) {
        return note;
      }
    }
    return 'Pack de servei professional ofertat al mercat.';
  }

  private requireLogin(actionDesc: string, returnUrl: string = '/'): boolean {
    // A la web no es fan accions: es continua a l'app, a la mateixa pantalla d'acció
    if (!this.router.url.startsWith('/app')) {
      this.router.navigateByUrl(returnUrl === '/' ? '/app' : `/app${returnUrl}`);
      return false;
    }
    if (!this.authService.isLoggedIn()) {
      this.noticeMessage = `Has d'iniciar sessió per ${actionDesc}. Redirigint al formulari de login...`;
      setTimeout(() => {
        this.router.navigate(['/login'], {
          queryParams: {
            message: `Cal iniciar sessió abans de poder ${actionDesc}.`,
            returnUrl
          }
        });
      }, 700);
      return false;
    }
    return true;
  }

  onNovaTasca(): void {
    if (!this.requireLogin('publicar una incidència', '/client/crear-tasca')) return;
    this.router.navigate([this.getNavUrl('/client/crear-tasca')]);
  }

  onNovaOferta(): void {
    if (!this.requireLogin('publicar una oferta professional', '/professional/crear-oferta')) return;
    this.router.navigate([this.getNavUrl('/professional/crear-oferta')]);
  }

  onNavegarTasquesOfertes(tipus: 'tots' | 'tasques' | 'ofertes' | 'incidencies' = 'tots'): void {
    if (tipus !== 'tots') {
      this.router.navigate([this.getNavUrl('/tasques-ofertes')], { queryParams: { tipus } });
    } else {
      this.router.navigate([this.getNavUrl('/tasques-ofertes')]);
    }
  }

  onVeureTotesTasques(): void {
    this.onNavegarTasquesOfertes('tasques');
  }

  onDetallTasca(taskId: string): void {
    if (!this.requireLogin(`veure el detall de la tasca ${taskId}`, `/tasca-detall/${taskId}`)) return;
    this.router.navigate([this.getNavUrl('/tasca-detall'), taskId]);
  }

  onFerOferta(taskId: string): void {
    this.router.navigate([this.getNavUrl('/tasques-ofertes')], { queryParams: { taskId } });
  }

  onVeureTotesOfertes(): void {
    this.onNavegarTasquesOfertes('ofertes');
  }

  /**
   * Envia la petició d'interès per una oferta des de la portada i, un cop confirmada a l'app, mostra l'opció de contactar.
   */
  async onInteressatOferta(offer: any): Promise<void> {
    const pro = offer.professional || 'aquest professional';
    if (!this.requireLogin(`sol·licitar el servei de ${pro}`, '/')) return;
    if (!this.authService.isClient()) {
      this.noticeMessage = 'Només els comptes amb rol de "Client" poden sol·licitar ofertes de serveis.';
      return;
    }

    const currentUserName = this.authService.getCurrentUser()?.nom || 'Client';
    const titol = this.getOfertaTitol(offer);
    const preu = offer.price || '';

    const confirmacio = await this.confirmService.confirm({
      title: this.translationService.t('TASQUES_OFERTES.CONFIRM_INTERES_TITLE'),
      message: this.translationService.t('TREBALL.SOL_CONFIRM_MSG', { pro, titol, preu }),
      confirmText: this.translationService.t('TASQUES_OFERTES.CONFIRM_INTERES_BTN'),
      cancelText: this.translationService.t('COMMON.CANCEL_LAR'),
      icon: 'question'
    });
    if (!confirmacio) return;

    this.ofertaService.contractar(offer.id, currentUserName).subscribe({
      next: (tasca) => {
        this.peticioExitDades = {
          tascaId: tasca?.id,
          titol,
          professional: pro,
          preu
        };
        this.noticeMessage = this.translationService.t('TREBALL.SOL_BANNER', { pro });
        this.loadDashboard();
      },
      error: () => {
        this.noticeMessage = `No s'ha pogut processar la petició de l'oferta.`;
      }
    });
  }

  /** Alias de compatibilitat */
  onContractarOferta(offer: any): void {
    this.onInteressatOferta(offer);
  }

  tancarModalPeticioExit(): void {
    this.peticioExitDades = null;
  }



  anarTascaPeticio(tascaId: string): void {
    this.tancarModalPeticioExit();
    this.router.navigate([this.getNavUrl('/tasca-detall'), tascaId]);
  }

  getProfessionalUser(proNom: string): Usuari | undefined {
    if (!proNom) return undefined;
    const q = proNom.toLowerCase().trim();
    return this.allUsuaris.find((u) => {
      const uNom = (u.nom || '').toLowerCase().trim();
      const uId = (u.id || '').toLowerCase().trim();
      return uNom === q || uId === q || (uNom && q && (uNom.includes(q) || q.includes(uNom)));
    });
  }

  getProfessionalIdentifier(proNom: string): string {
    const user = this.getProfessionalUser(proNom);
    return user ? user.id : proNom;
  }





  onPublicarOferta(): void {
    this.router.navigate([this.getNavUrl('/tasques-ofertes')], { queryParams: { tipus: 'ofertes', accio: 'crear-oferta' } });
  }

 

  /**
   * Fa lliscar la pantalla suaument cap a la secció de contingut
   */
  scrollToContent(): void {
    const scrollTarget = window.innerHeight - 44;
    window.scrollTo({
      top: scrollTarget,
      behavior: 'smooth'
    });
  }

  obrirArticle(article: any): void {
    if (article?.id) {
      this.router.navigate([this.getNavUrl('/article'), article.id]);
    }
  }

  onAnarRegistreClient(): void {
    this.router.navigate(['/registre'], { queryParams: { rol: 'CLIENT' } });
  }

  onAnarRegistreProfessional(): void {
    this.router.navigate(['/registre'], { queryParams: { rol: 'PROFESSIONAL' } });
  }

  /**
   * Tanca la sessió actual des del tauler d'inici i redirigeix al login
   */
  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login'], { queryParams: { message: 'Sessió tancada correctament.' } });
  }
}

