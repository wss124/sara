import http from 'http';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco } from './helpers';
import { app } from '../src/app';
import { totalDeConexoes } from '../src/lib/eventos';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../src/lib/jwt';

// O SSE precisa de uma conexão de verdade aberta: sobe o app numa porta livre
let servidor: http.Server;
let porta: number;

beforeAll(async () => {
  servidor = app.listen(0);
  await new Promise((ok) => servidor.once('listening', ok));
  porta = (servidor.address() as AddressInfo).port;
});

afterAll(() => new Promise((ok) => servidor.close(ok)));

// Abre /dashboard/eventos e acumula o que o servidor enviar
function conectar(consulta = '') {
  return new Promise<{ status: number; recebido: () => string; fechar: () => void }>((ok, falha) => {
    const caminho = `/dashboard/eventos${consulta}`;
    const req = http.get({ port: porta, path: caminho }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (parte) => (texto += parte));
      ok({ status: res.statusCode!, recebido: () => texto, fechar: () => req.destroy() });
    });
    req.on('error', falha);
  });
}

async function esperar(condicao: () => boolean, limiteMs = 3000) {
  const inicio = Date.now();
  while (!condicao()) {
    if (Date.now() - inicio > limiteMs) throw new Error('Tempo esgotado esperando o evento.');
    await new Promise((ok) => setTimeout(ok, 20));
  }
}

const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const token = (u: { auth: string }) => u.auth.replace('Bearer ', '');

// Pede o ticket com o login normal e devolve a consulta para abrir o canal
async function ticket(u: { auth: string }) {
  const res = await api().get('/dashboard/eventos/ticket').set('Authorization', u.auth);
  return `?ticket=${res.body.ticket}`;
}

describe('dashboard em tempo real (SSE)', () => {
  beforeEach(limparBanco);

  it('exige ticket válido', async () => {
    const semTicket = await conectar();
    const invalido = await conectar('?ticket=abc');

    expect(semTicket.status).toBe(401);
    expect(invalido.status).toBe(401);
  });

  it('não aceita mais o token de login na URL', async () => {
    const prof = await criarUsuario();

    expect((await conectar(`?token=${token(prof)}`)).status).toBe(401);
    expect((await conectar(`?ticket=${token(prof)}`)).status).toBe(401);
  });

  it('ticket vencido é recusado', async () => {
    const prof = await criarUsuario();
    const vencido = jwt.sign({ id: prof.id, perfil: 'PROFESSOR', escopo: 'eventos' }, JWT_SECRET, {
      expiresIn: -10,
    });

    expect((await conectar(`?ticket=${vencido}`)).status).toBe(401);
  });

  it('o ticket só serve para o canal em tempo real', async () => {
    const prof = await criarUsuario();
    const consulta = await ticket(prof);
    const soTicket = consulta.replace('?ticket=', '');

    const res = await api().get('/dashboard').set('Authorization', `Bearer ${soTicket}`);

    expect(res.status).toBe(401);
  });

  it('pedir o ticket exige login e não avisa os dashboards', async () => {
    const prof = await criarUsuario();
    const conexao = await conectar(await ticket(prof));

    expect((await api().get('/dashboard/eventos/ticket')).status).toBe(401);
    await ticket(prof);
    await pausa(300);

    expect(conexao.recebido()).not.toContain('event: atualizacao');
    conexao.fechar();
  });

  it('avisa o dashboard aberto quando um pedido é criado e aprovado', async () => {
    const prof = await criarUsuario();
    const admin = await criarUsuario('ADMIN');
    const recurso = await criarRecurso();
    const conexao = await conectar(await ticket(admin));
    expect(conexao.status).toBe(200);

    const pedido = await api()
      .post('/solicitacoes')
      .set('Authorization', prof.auth)
      .send({ recursoId: recurso.id, dataInicio: daqui(24), dataFim: daqui(26) });
    await esperar(() => conexao.recebido().split('event: atualizacao').length === 2);

    await api().patch(`/solicitacoes/${pedido.body.id}/aprovar`).set('Authorization', admin.auth);
    await esperar(() => conexao.recebido().split('event: atualizacao').length === 3);

    conexao.fechar();
  });

  it('não avisa em consultas nem em ações recusadas', async () => {
    const prof = await criarUsuario();
    const conexao = await conectar(await ticket(prof));

    await api().get('/dashboard').set('Authorization', prof.auth);
    await api().post('/solicitacoes').set('Authorization', prof.auth).send({});
    await pausa(500);

    expect(conexao.recebido()).not.toContain('event: atualizacao');
    conexao.fechar();
  });

  it('agrupa alterações seguidas num aviso só', async () => {
    const admin = await criarUsuario('ADMIN');
    const conexao = await conectar(await ticket(admin));

    await Promise.all(
      [1, 2, 3].map((n) =>
        api().post('/turnos').set('Authorization', admin.auth).send({
          nome: `T${n}`,
          horaInicio: `0${n}:00`,
          horaFim: `0${n}:30`,
        })
      )
    );
    await esperar(() => conexao.recebido().includes('event: atualizacao'));
    await pausa(500);

    expect(conexao.recebido().split('event: atualizacao').length).toBe(2);
    conexao.fechar();
  });

  it('libera a conexão quando o dashboard fecha', async () => {
    const prof = await criarUsuario();
    const antes = totalDeConexoes();
    const conexao = await conectar(await ticket(prof));
    await esperar(() => totalDeConexoes() === antes + 1);

    conexao.fechar();
    await esperar(() => totalDeConexoes() === antes);
  });
});
