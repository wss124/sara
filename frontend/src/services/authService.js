import api from './api';

export async function loginRequest(email, senha) {
  const response = await api.post('/auth/login', { email, senha });
  return response.data;
}

export async function registerRequest(nome, email, senha) {
  const response = await api.post('/auth/register', { nome, email, senha });
  return response.data;
}
// Confirmação do e-mail institucional (link enviado no cadastro)
export async function confirmarEmail(token) {
  const response = await api.post('/auth/confirmar-email', { token });
  return response.data;
}

export async function reenviarConfirmacao(email) {
  const response = await api.post('/auth/reenviar-confirmacao', { email });
  return response.data;
}
