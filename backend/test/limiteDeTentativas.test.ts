import { beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcrypt';
import { api, limparBanco, prisma } from './helpers';

const EMAIL = 'ana@prp.uespi.br';
const entrar = (senha: string, email = EMAIL) => api().post('/auth/login').send({ email, senha });

describe('limite de tentativas', () => {
  beforeEach(async () => {
    await limparBanco();
    await prisma.usuario.create({
      data: {
        nome: 'Ana',
        email: EMAIL,
        senha: await bcrypt.hash('certa123', 4),
        emailConfirmadoEm: new Date(),
      },
    });
  });

  it('bloqueia o login depois de 10 senhas erradas', async () => {
    for (let i = 0; i < 10; i++) {
      expect((await entrar('errada')).status).toBe(401);
    }

    const bloqueado = await entrar('certa123');
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.body.error).toMatch(/Muitas tentativas/);
    expect(bloqueado.headers['retry-after']).toBeDefined();
  });

  it('o bloqueio vale só para o e-mail atacado', async () => {
    for (let i = 0; i < 10; i++) await entrar('errada');

    expect((await entrar('qualquer', 'outro@prp.uespi.br')).status).toBe(401);
  });

  it('acertar a senha zera a contagem', async () => {
    for (let i = 0; i < 9; i++) await entrar('errada');
    expect((await entrar('certa123')).status).toBe(200);

    for (let i = 0; i < 9; i++) await entrar('errada');
    expect((await entrar('certa123')).status).toBe(200);
  });

  it('limita os cadastros por rede', async () => {
    const cadastrar = (n: number) =>
      api()
        .post('/auth/register')
        .send({ nome: `Prof ${n}`, email: `prof${n}@prp.uespi.br`, senha: '123456' });

    for (let i = 0; i < 5; i++) expect((await cadastrar(i)).status).toBe(201);
    expect((await cadastrar(99)).status).toBe(429);
  });
});
