import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { api } from './helpers';
import { tratarErros } from '../src/middlewares/erros';

describe('respostas de erro da API', () => {
  it('JSON malformado responde 400 em JSON', async () => {
    const res = await api()
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "a@b.com",');

    expect(res.status).toBe(400);
    expect(res.type).toBe('application/json');
    expect(res.body.error).toMatch(/JSON válido/);
  });

  it('rota inexistente responde 404 em JSON', async () => {
    const res = await api().get('/nao-existe');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Rota não encontrada.' });
  });

  it('erro inesperado responde 500 sem vazar detalhes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = express();
    app.get('/quebra', () => {
      throw new Error('detalhe interno: senha do banco');
    });
    app.use(tratarErros);

    const res = await request(app).get('/quebra');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Erro interno do servidor.' });
    expect(JSON.stringify(res.body)).not.toContain('senha');
  });
});
