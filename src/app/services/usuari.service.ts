import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ImatgePujada, TipusImatge, Usuari } from '../models/usuari.model';
import { environment } from '../../environments/environment';

/**
 * Servei del domini d'usuaris.
 * S'encarrega de comunicar el Frontend amb els endpoints REST de gestió d'usuaris i perfils (/api/users i /api/auth).
 */
@Injectable({
  providedIn: 'root'
})
export class UsuariService {
  /** URL base de l'API per a usuaris */
  private readonly apiUrl = `${environment.apiUrl}/users`;

  /** Directori públic de professionals: el que pot veure qualsevol visitant */
  private readonly professionalsUrl = `${environment.apiUrl}/professionals`;

  /** URL base de l'API per a autenticació i seguretat */
  private readonly authUrl = `${environment.apiUrl}/auth`;

  constructor(private readonly http: HttpClient) {}

  /**
   * Perfils públics de tots els professionals, sense dades de contacte. No demana sessió.
   */
  getProfessionals(): Observable<Usuari[]> {
    return this.http.get<Usuari[]>(this.professionalsUrl);
  }

  /**
   * Perfil públic d'un professional pel seu ID o nom. No demana sessió.
   */
  getProfessional(id: string): Observable<Usuari> {
    return this.http.get<Usuari>(`${this.professionalsUrl}/${encodeURIComponent(id)}`);
  }

  /**
   * Obté la llista completa de tots els usuaris registrats (només administrador).
   * @returns Observable amb la llista d'usuaris
   */
  getAll(): Observable<Usuari[]> {
    return this.http.get<Usuari[]>(this.apiUrl);
  }

  /**
   * Obté la informació detallada del perfil d'un usuari a partir del seu identificador únic.
   * @param id Identificador de l'usuari (ex: 'u-1')
   * @returns Observable amb l'usuari trobat
   */
  getById(id: string): Observable<Usuari> {
    return this.http.get<Usuari>(`${this.apiUrl}/${id}`);
  }

  /**
   * Actualitza les dades del perfil d'un usuari a la base de dades (nom, telèfon, bio).
   * @param id Identificador de l'usuari
   * @param data Dades modificades de l'usuari
   * @returns Observable amb l'usuari actualitzat
   */
  updateProfile(id: string, data: Partial<Usuari>): Observable<Usuari> {
    return this.http.put<Usuari>(`${this.apiUrl}/${id}`, data);
  }

  /**
   * Puja la foto de perfil o el logotip (JPEG, PNG o WebP). El backend la reprocessa, n'esborra les metadades
   * i elimina l'anterior. Només el mateix usuari; el logotip, només professionals.
   * @param id Identificador de l'usuari (el de la sessió)
   * @param tipus 'foto' o 'logo'
   * @param fitxer Fitxer triat per l'usuari
   * @returns Observable amb les URLs de la imatge gran (512 px) i la petita (128 px)
   */
  pujarImatge(id: string, tipus: TipusImatge, fitxer: File): Observable<ImatgePujada> {
    const dades = new FormData();
    dades.append('fitxer', fitxer);
    return this.http.post<ImatgePujada>(`${this.apiUrl}/${encodeURIComponent(id)}/${tipus}`, dades);
  }

  /**
   * Lleva la foto de perfil o el logotip i n'esborra els fitxers. El mateix usuari o un administrador.
   */
  esborrarImatge(id: string, tipus: TipusImatge): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${encodeURIComponent(id)}/${tipus}`);
  }

  /**
   * Canvia la contrasenya de l'usuari autenticat.
   * @param userId Identificador de l'usuari
   * @param currentPassword Contrasenya actual: el backend la exigeix per a canviar la pròpia
   * @param newPassword Nova contrasenya
   * @returns Observable amb la confirmació del servidor
   */
  changePassword(userId: string, currentPassword: string, newPassword: string): Observable<string> {
    return this.http.post<string>(`${this.authUrl}/canviar-contrasenya`, { userId, currentPassword, newPassword }, {
      responseType: 'text' as 'json'
    });
  }

  /**
   * Envia una sol·licitud perquè l'administrador verifiqui el compte professional mitjançant comprovació telefònica.
   * @param id Identificador de l'usuari
   * @returns Observable amb l'usuari actualitzat
   */
  sollicitarVerificacio(id: string): Observable<Usuari> {
    return this.http.post<Usuari>(`${this.apiUrl}/${id}/sollicitar-verificacio`, {});
  }

  /**
   * Permet a un administrador verificar o desverificar oficialment un professional després de la trucada.
   * @param id Identificador de l'usuari
   * @param estat true per aprovar, false per rebutjar/desverificar
   * @returns Observable amb l'usuari actualitzat
   */
  verificarProfessional(id: string, estat: boolean = true): Observable<Usuari> {
    return this.http.put<Usuari>(`${this.apiUrl}/${id}/verificar?estat=${estat}`, {});
  }

  /**
   * Elimina o dona de baixa un usuari de la plataforma.
   * @param id Identificador de l'usuari
   * @returns Observable buit de confirmació
   */
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
