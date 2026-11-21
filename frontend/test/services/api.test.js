import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../src/services/api';

// Troca o envio HTTP do axios por uma resposta pronta, para testar só os
// interceptadores (token na ida, sessão expirada na volta)
function responder(status, dados = {}) {
  api.defaults.adapter = async (config) => {
    const response = { status, data: dados, headers: {}, config, statusText: '' };
    if (status >= 400) {
      throw Object.assign(new Error(`HTTP ${status}`), { config, response });
    }
    return response;
  };
}

function iniciarSessao() {
  localStorage.setItem('sara_auth', 'true');
  localStorage.setItem('sara_token', 'tok-123');
  localStorage.setItem('sara_user', JSON.stringify({ nome: 'Ana' }));
}

describe('api', () => {
  const adapterOriginal = api.defaults.adapter;
  let destino;

  beforeEach(() => {
    destino = null;
    // O jsdom não navega de verdade; guarda para onde a página iria
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      set href(url) {
        destino = url;
      },
    });
  });
  afterEach(() => {
    api.defaults.adapter = adapterOriginal;
  });

  it('aponta para o backend', () => {
    expect(api.defaults.baseURL).toBe('http://localhost:3333');
  });

  it('envia o token da sessão em todas as requisições', async () => {
    iniciarSessao();
    responder(200);
    const { config } = await api.get('/recursos');
    expect(config.headers.Authorization).toBe('Bearer tok-123');
  });

  it('não envia cabeçalho de autorização sem sessão', async () => {
    responder(200);
    const { config } = await api.get('/recursos');
    expect(config.headers.Authorization).toBeUndefined();
  });

  it('encerra a sessão e volta para o login quando o token expira', async () => {
    iniciarSessao();
    responder(401, { error: 'Token inválido.' });

    await expect(api.get('/recursos')).rejects.toMatchObject({ response: { status: 401 } });
    expect(localStorage.getItem('sara_auth')).toBeNull();
    expect(localStorage.getItem('sara_token')).toBeNull();
    expect(localStorage.getItem('sara_user')).toBeNull();
    expect(destino).toBe('/login');
  });

  it('não desloga quando o 401 vem do próprio login (senha errada)', async () => {
    iniciarSessao();
    responder(401, { error: 'Credenciais inválidas.' });

    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();
    expect(localStorage.getItem('sara_token')).toBe('tok-123');
    expect(destino).toBeNull();
  });

  it('mantém a sessão em outros erros, como 403 e 500', async () => {
    iniciarSessao();
    for (const status of [403, 500]) {
      responder(status);
      await expect(api.get('/recursos')).rejects.toMatchObject({ response: { status } });
    }
    expect(localStorage.getItem('sara_token')).toBe('tok-123');
    expect(destino).toBeNull();
  });
});
