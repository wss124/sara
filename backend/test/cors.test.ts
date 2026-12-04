import { describe, expect, it } from 'vitest';
import { api } from './helpers';

describe('CORS', () => {
  it('libera o frontend configurado', async () => {
    const res = await api().get('/').set('Origin', 'http://localhost:5173');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('não libera outras origens', async () => {
    const res = await api().get('/').set('Origin', 'https://site-malicioso.com');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('responde ao preflight só para a origem permitida', async () => {
    const permitida = await api()
      .options('/solicitacoes')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    const outra = await api()
      .options('/solicitacoes')
      .set('Origin', 'https://site-malicioso.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(permitida.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(outra.headers['access-control-allow-origin']).toBeUndefined();
  });
});
