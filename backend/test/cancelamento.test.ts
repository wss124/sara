import { beforeEach, describe, expect, it } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco, prisma } from './helpers';

type Status = 'PENDENTE' | 'APROVADA' | 'EM_ANDAMENTO';

describe('cancelamento pelo professor', () => {
  beforeEach(limparBanco);

  async function cenario(status: Status, inicio = 24, fim = 26) {
    const prof = await criarUsuario();
    const recurso = await criarRecurso();
    const pedido = await prisma.solicitacao.create({
      data: { usuarioId: prof.id, recursoId: recurso.id, status, dataInicio: daqui(inicio), dataFim: daqui(fim) },
    });
    const cancelar = () => api().delete(`/solicitacoes/${pedido.id}`).set('Authorization', prof.auth);
    return { prof, pedido, cancelar };
  }

  it('pedido pendente cancelado fica no histórico como CANCELADA', async () => {
    const { pedido, cancelar } = await cenario('PENDENTE');

    const res = await cancelar();

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELADA');
    const salvo = await prisma.solicitacao.findUnique({ where: { id: pedido.id } });
    expect(salvo?.status).toBe('CANCELADA');
    expect(salvo?.canceladoEm).toBeInstanceOf(Date);
  });

  it('o pedido cancelado continua na lista do professor', async () => {
    const { prof, pedido, cancelar } = await cenario('PENDENTE');
    await cancelar();

    const lista = await api().get('/solicitacoes/minhas').set('Authorization', prof.auth);

    expect(lista.body.map((s: { id: string; status: string }) => [s.id, s.status])).toEqual([
      [pedido.id, 'CANCELADA'],
    ]);
  });

  it('reserva aprovada futura também é cancelada', async () => {
    const { cancelar } = await cenario('APROVADA');

    expect((await cancelar()).body.status).toBe('CANCELADA');
  });

  it('não cancela reserva já retirada', async () => {
    const { pedido, cancelar } = await cenario('EM_ANDAMENTO', -1, 1);

    expect((await cancelar()).status).toBe(409);
    expect((await prisma.solicitacao.findUnique({ where: { id: pedido.id } }))?.status).toBe('EM_ANDAMENTO');
  });

  it('não cancela pedido de outro professor', async () => {
    const { pedido } = await cenario('PENDENTE');
    const outro = await criarUsuario();

    const res = await api().delete(`/solicitacoes/${pedido.id}`).set('Authorization', outro.auth);

    expect(res.status).toBe(404);
    expect((await prisma.solicitacao.findUnique({ where: { id: pedido.id } }))?.status).toBe('PENDENTE');
  });

  it('cancelamento simultâneo: só um vence e o outro recebe 409', async () => {
    const { cancelar } = await cenario('PENDENTE');

    const respostas = await Promise.all([cancelar(), cancelar()]);

    expect(respostas.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});
