import {HttpHeaders} from '@angular/common/http';
import {DEFAULT_LANGUAGE} from '../app.config';
import {LANGUAGE_STORAGE_KEY} from './languageService';

export function buildHeaders(idToken?: string): HttpHeaders {
  const language = localStorage.getItem(LANGUAGE_STORAGE_KEY)?.trim() || DEFAULT_LANGUAGE;

  let headers = new HttpHeaders()
    .set('Accept-Language', language)
    // .set('ngrok-skip-browser-warning', 'true');

  if (idToken) {
    headers = headers.set('Authorization', `Bearer ${idToken}`);
  }

  return headers;
}
