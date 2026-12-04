import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco, prisma } from './helpers';

async function pedido(usuarioId: string, recursoId: string, inicio: number, fim: number) {
  return prisma.solicitacao.create({
    data: { usuarioId, recursoId, dataInicio: daqui(inicio), dataFim: daqui(fim) },
  });
}

describe('aprovação de solicitações', () => {
  beforeEach(limparBanco);

  it('aprovações simultâneas de horários sobrepostos: só uma passa', async () => {
    // Cinco admins aprovam ao mesmo tempo cinco pedidos que se sobrepõem.
    // Repetido algumas vezes porque a corrida nem sempre acontece.
    for (let rodada = 0; rodada < 5; rodada++) {
      await limparBanco();
      const admins = await Promise.all([1, 2, 3, 4, 5].map(() => criarUsuario('ADMIN')));
      const prof = await criarUsuario();
      const recurso = await criarRecurso();
      const pedidos = await Promise.all(
        admins.map((_, i) => pedido(prof.id, recurso.id, 48 + i * 0.1, 50))
      );

      const respostas = await Promise.all(
        pedidos.map((p, i) =>
          api().patch(`/solicitacoes/${p.id}/aprovar`).set('Authorization', admins[i]!.auth)
        )
      );

      expect(respostas.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
      expect(await prisma.solicitacao.count({ where: { status: 'APROVADA' } })).toBe(1);
    }
  }, 20_000);

  it('reservas encostadas (fim = início) não conflitam', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const recurso = await criarRecurso();
    const a = await pedido(prof.id, recurso.id, 48, 50);
    const b = await pedido(prof.id, recurso.id, 50, 52);

    for (const s of [a, b]) {
      const res = await api().patch(`/solicitacoes/${s.id}/aprovar`).set('Authorization', admin.auth);
      expect(res.status).toBe(200);
    }
  });

  it('não aprova sobre uma reserva já aprovada', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const recurso = await criarRecurso();
    const a = await pedido(prof.id, recurso.id, 48, 50);
    const b = await pedido(prof.id, recurso.id, 49, 51);

    await api().patch(`/solicitacoes/${a.id}/aprovar`).set('Authorization', admin.auth);
    const res = await api().patch(`/solicitacoes/${b.id}/aprovar`).set('Authorization', admin.auth);

    expect(res.status).toBe(409);
  });

  it('não aprova o pedido que expirou ou foi cancelado durante a aprovação', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const recurso = await criarRecurso();

    for (const novoStatus of ['EXPIRADA', 'CANCELADA'] as const) {
      const p = await pedido(prof.id, recurso.id, 48, 50);
      // A aprovação lê o pedido ainda pendente; logo depois a rotina de
      // expiração (ou o professor) muda o status antes da gravação
      const lido = await prisma.solicitacao.findFirst({
        where: { id: p.id },
        include: { recurso: { select: { estado: true, ativo: true } }, acessorios: true },
      });
      // Só a primeira leitura é substituída; as seguintes usam o Prisma de verdade
      vi.spyOn(prisma.solicitacao, 'findUnique').mockImplementationOnce((async () => {
        await prisma.solicitacao.update({ where: { id: p.id }, data: { status: novoStatus } });
        return lido;
      }) as never);

      const res = await api().patch(`/solicitacoes/${p.id}/aprovar`).set('Authorization', admin.auth);

      expect(res.status).toBe(409);
      const depois = await prisma.solicitacao.findFirst({ where: { id: p.id } });
      expect(depois!.status).toBe(novoStatus);
      expect(depois!.aprovadoPorId).toBeNull();
    }
  });
});
