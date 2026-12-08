export const SESSION_COOKIE = "paivvi_session";

/** Sessão deslizante: 30 dias contados a partir do último acesso. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * Evita gravar no banco a cada requisição: renova no máximo uma vez por dia.
 * A janela mantém a expiração sempre entre 29 e 30 dias após o último acesso.
 */
export const SESSION_RENEW_WINDOW_SECONDS = 60 * 60 * 24;
