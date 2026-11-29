import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { I18nService } from '../services/i18n.service';
import { API_BASE_URL } from '../config/api.config';

export const languageInterceptor: HttpInterceptorFn = (req, next) => {
  const i18n = inject(I18nService);
  return next(
    req.clone({
      withCredentials: req.withCredentials || Boolean(API_BASE_URL && req.url.startsWith(`${API_BASE_URL}/`)),
      setHeaders: {
        'Accept-Language': i18n.language
      }
    })
  );
};
