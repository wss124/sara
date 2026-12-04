import { beforeEach, describe, expect, it } from 'vitest';
import bcrypt from 'bcrypt';
import { api, criarUsuario, limparBanco, prisma } from './helpers';

describe('perfil do próprio usuário', () => {
  beforeEach(limparBanco);

  it('mostra os próprios dados sem a senha, para professor e admin', async () => {
    const prof = await criarUsuario();

    const res = await api().get('/usuarios/eu').set('Authorization', prof.auth);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: prof.id, perfil: 'PROFESSOR' });
    expect(res.body.senha).toBeUndefined();
    expect((await api().get('/usuarios/eu')).status).toBe(401);
  });

  it('muda só o nome', async () => {
    const prof = await criarUsuario();

    const res = await api()
      .patch('/usuarios/eu')
      .set('Authorization', prof.auth)
      .send({ nome: '  Maria Clara  ', perfil: 'ADMIN', email: 'outro@x.com' });

    expect(res.status).toBe(200);
    expect(res.body.nome).toBe('Maria Clara');
    const salvo = await prisma.usuario.findUniqueOrThrow({ where: { id: prof.id } });
    expect(salvo.perfil).toBe('PROFESSOR');
    expect(salvo.email).not.toBe('outro@x.com');

    const curto = await api().patch('/usuarios/eu').set('Authorization', prof.auth).send({ nome: 'A' });
    expect(curto.status).toBe(400);
  });

  it('troca a senha conferindo a atual', async () => {
    const prof = await criarUsuario();
    await prisma.usuario.update({
      where: { id: prof.id },
      data: { senha: await bcrypt.hash('antiga123', 10) },
    });
    const trocar = (corpo: object) =>
      api().patch('/usuarios/eu/senha').set('Authorization', prof.auth).send(corpo);

    // Senha atual errada não derruba a sessão: 400, não 401
    expect((await trocar({ senhaAtual: 'errada', novaSenha: 'nova12345' })).status).toBe(400);
    expect((await trocar({ senhaAtual: 'antiga123', novaSenha: '123' })).status).toBe(400);
    expect((await trocar({ senhaAtual: 'antiga123', novaSenha: 'antiga123' })).status).toBe(400);

    expect((await trocar({ senhaAtual: 'antiga123', novaSenha: 'nova12345' })).status).toBe(204);
    const salvo = await prisma.usuario.findUniqueOrThrow({ where: { id: prof.id } });
    expect(await bcrypt.compare('nova12345', salvo.senha)).toBe(true);
  });

  it('a lista de usuários continua só para o admin', async () => {
    const prof = await criarUsuario();

    expect((await api().get('/usuarios').set('Authorization', prof.auth)).status).toBe(403);
  });
});
