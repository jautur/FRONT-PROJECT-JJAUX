import { Component, inject } from '@angular/core';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

/**
 * Selector d'idioma compacte (VA | ES | EN).
 * A l'app no ocupa la capçalera: viu al perfil i al final de l'inici,
 * perquè és una preferència que es canvia molt de tant en tant.
 */
@Component({
  selector: 'app-lang-picker',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <div class="lang-picker" role="group" [attr.aria-label]="'COMMON.IDIOMA' | translate">
      <svg class="lang-picker-globe" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="2" y1="12" x2="22" y2="12"></line>
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
      </svg>
      @for (l of langs; track l.code) {
        <button
          type="button"
          class="lang-picker-opt"
          [class.active]="i18n.currentLang() === l.code"
          [attr.aria-pressed]="i18n.currentLang() === l.code"
          [attr.lang]="l.html"
          (click)="i18n.setLanguage(l.code)"
        >{{ l.label }}</button>
      }
    </div>
  `,
  styles: [`
    .lang-picker {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem 0.3rem 0.25rem 0.65rem;
      border-radius: 999px;
      border: 1px solid var(--border-card, rgba(0, 0, 0, 0.12));
      background: var(--bg-surface, transparent);
      color: var(--color-text-muted, #475569);
    }
    .lang-picker-globe { margin-right: 0.2rem; flex-shrink: 0; }
    .lang-picker-opt {
      min-width: 44px;
      min-height: 36px;
      padding: 0 0.7rem;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.2s ease, color 0.2s ease;
    }
    .lang-picker-opt:hover { color: var(--color-text, #0f172a); }
    .lang-picker-opt.active { background: #d5002e; color: #fff; }
    .lang-picker-opt:focus-visible { outline: 2px solid #ff1744; outline-offset: 2px; }
  `]
})
export class LangPickerComponent {
  readonly i18n = inject(TranslationService);
  readonly langs = [
    { code: 'VA' as const, label: 'Valencià', html: 'ca' },
    { code: 'ES' as const, label: 'Castellano', html: 'es' },
    { code: 'EN' as const, label: 'English', html: 'en' }
  ];
}
