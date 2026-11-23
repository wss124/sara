import crypto from 'crypto';

// Validade do link de confirmação enviado no cadastro
export const VALIDADE_CONFIRMACAO_HORAS = 24;

// O token vai só no e-mail; o banco guarda o hash, como numa senha
export function hashDoToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function novoTokenDeConfirmacao() {
  const token = crypto.randomBytes(32).toString('base64url');
  return {
    token,
    hash: hashDoToken(token),
    expiraEm: new Date(Date.now() + VALIDADE_CONFIRMACAO_HORAS * 3_600_000),
  };
}
