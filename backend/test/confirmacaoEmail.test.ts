import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, limparBanco, prisma } from './helpers';

// Captura o e-mail de confirmação para pegar o link
const enviados = vi.hoisted(() => [] as { para: string | string[]; assunto: string; texto: string }[]);
vi.mock('../src/lib/email', () => ({
  enviarEmSegundoPlano: (email: (typeof enviados)[number]) => enviados.push(email),
  enviarEmail: async () => true,
}));

const EMAIL = 'maria@prp.uespi.br';
const cadastrar = () => api().post('/auth/register').send({ nome: 'Maria Souza', email: EMAIL, senha: '123456' });
const entrar = () => api().post('/auth/login').send({ email: EMAIL, senha: '123456' });
const confirmar = (token: string) => api().post('/auth/confirmar-email').send({ token });

// Token que veio no link do último e-mail enviado
function tokenDoUltimoEmail() {
  const texto = enviados.at(-1)!.texto;
  return decodeURIComponent(texto.match(/confirmar-email\?token=([^\s]+)/)![1]);
}

describe('confirmação do e-mail no cadastro', () => {
  beforeEach(async () => {
    await limparBanco();
    enviados.length = 0;
  });

  it('o cadastro envia o link e a conta não entra antes de confirmar', async () => {
    const res = await cadastrar();

    expect(res.status).toBe(201);
    expect(res.body.confirmacaoPendente).toBe(true);
    expect(enviados).toEqual([
      expect.objectContaining({ para: EMAIL, assunto: 'Confirme seu e-mail no SARA' }),
    ]);

    const login = await entrar();
    expect(login.status).toBe(403);
    expect(login.body.codigo).toBe('EMAIL_NAO_CONFIRMADO');
  });

  it('o banco guarda só o hash do token', async () => {
    await cadastrar();
    const token = tokenDoUltimoEmail();

    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(usuario.tokenConfirmacaoHash).not.toBe(token);
    expect(usuario.tokenConfirmacaoHash).toHaveLength(64);
  });

  it('o link confirma a conta, libera o login e não vale de novo', async () => {
    await cadastrar();
    const token = tokenDoUltimoEmail();

    expect((await confirmar(token)).status).toBe(200);
    expect((await entrar()).status).toBe(200);

    const denovo = await confirmar(token);
    expect(denovo.status).toBe(400);
    expect(denovo.body.codigo).toBe('LINK_INVALIDO');
  });

  it('link vencido é recusado', async () => {
    await cadastrar();
    const token = tokenDoUltimoEmail();
    await prisma.usuario.update({
      where: { email: EMAIL },
      data: { tokenConfirmacaoExpiraEm: new Date(Date.now() - 1000) },
    });

    const res = await confirmar(token);

    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe('LINK_EXPIRADO');
    expect((await entrar()).status).toBe(403);
  });

  it('senha errada continua 401, sem revelar se a conta existe', async () => {
    await cadastrar();

    const res = await api().post('/auth/login').send({ email: EMAIL, senha: 'errada' });

    expect(res.status).toBe(401);
  });

  it('reenviar troca o link: o antigo deixa de valer e o novo confirma', async () => {
    await cadastrar();
    const antigo = tokenDoUltimoEmail();

    const res = await api().post('/auth/reenviar-confirmacao').send({ email: EMAIL });
    const novo = tokenDoUltimoEmail();

    expect(res.status).toBe(200);
    expect(enviados).toHaveLength(2);
    expect((await confirmar(antigo)).status).toBe(400);
    expect((await confirmar(novo)).status).toBe(200);
  });

  it('reenviar responde igual para e-mail sem conta ou já confirmado, sem enviar nada', async () => {
    await cadastrar();
    await confirmar(tokenDoUltimoEmail());
    enviados.length = 0;

    const confirmado = await api().post('/auth/reenviar-confirmacao').send({ email: EMAIL });
    const inexistente = await api()
      .post('/auth/reenviar-confirmacao')
      .send({ email: 'ninguem@prp.uespi.br' });

    expect(confirmado.body).toEqual(inexistente.body);
    expect(enviados).toEqual([]);
  });
});
