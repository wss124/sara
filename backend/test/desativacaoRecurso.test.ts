import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco, prisma } from './helpers';

const enviados = vi.hoisted(() => [] as { para: string | string[]; assunto: string }[]);
vi.mock('../src/lib/email', () => ({
  enviarEmSegundoPlano: (email: (typeof enviados)[number]) => enviados.push(email),
  enviarEmail: async () => true,
}));

describe('desativar recurso', () => {
  beforeEach(async () => {
    await limparBanco();
    enviados.length = 0;
  });

  async function cenario() {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const recurso = await criarRecurso({ nome: 'Notebook' });
    const reservar = (status: 'APROVADA' | 'PENDENTE' | 'CONCLUIDA', de: number, ate: number) =>
      prisma.solicitacao.create({
        data: { usuarioId: prof.id, recursoId: recurso.id, status, dataInicio: daqui(de), dataFim: daqui(ate) },
      });
    const desativar = () =>
      api().put(`/recursos/${recurso.id}`).set('Authorization', admin.auth).send({ ativo: false });
    return { admin, prof, recurso, reservar, desativar };
  }

  it('devolve as reservas aprovadas futuras e avisa os professores', async () => {
    const { prof, reservar, desativar } = await cenario();
    const futura = await reservar('APROVADA', 24, 26);
    await reservar('CONCLUIDA', -30, -28);

    const res = await desativar();

    expect(res.status).toBe(200);
    expect(res.body.ativo).toBe(false);
    expect(res.body.reservasAfetadas.map((r: { id: string }) => r.id)).toEqual([futura.id]);
    expect(enviados).toEqual([
      expect.objectContaining({ para: prof.email, assunto: 'Atenção: Notebook foi desativado' }),
    ]);
  });

  it('não desativa recurso em uso', async () => {
    const { recurso, desativar } = await cenario();
    await prisma.recurso.update({ where: { id: recurso.id }, data: { estado: 'EM_USO' } });

    expect((await desativar()).status).toBe(409);
    expect((await prisma.recurso.findUnique({ where: { id: recurso.id } }))?.ativo).toBe(true);
  });

  it('pedido pendente de recurso desativado não pode ser aprovado', async () => {
    const { admin, reservar, desativar } = await cenario();
    const pendente = await reservar('PENDENTE', 24, 26);
    await desativar();

    const res = await api()
      .patch(`/solicitacoes/${pendente.id}/aprovar`)
      .set('Authorization', admin.auth);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/desativado/);
  });

  it('reativar não dispara aviso', async () => {
    const { admin, recurso, reservar, desativar } = await cenario();
    await reservar('APROVADA', 24, 26);
    await desativar();
    enviados.length = 0;

    const res = await api()
      .put(`/recursos/${recurso.id}`)
      .set('Authorization', admin.auth)
      .send({ ativo: true });

    expect(res.body.reservasAfetadas).toBeUndefined();
    expect(enviados).toEqual([]);
  });
});
