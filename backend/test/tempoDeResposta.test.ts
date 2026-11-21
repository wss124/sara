import { beforeEach, describe, expect, it } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco, prisma } from './helpers';
import { dataNoFuso, somarDias } from '../src/lib/fuso';
import { diaDaSemana } from '../src/lib/recorrencia';

// O momento da decisão do admin (aprovar ou recusar) fica gravado em
// decididoEm, para medir quanto tempo os pedidos esperam por uma resposta.

function pedido(usuarioId: string, recursoId: string, inicio = 48) {
  return prisma.solicitacao.create({
    data: { usuarioId, recursoId, dataInicio: daqui(inicio), dataFim: daqui(inicio + 2) },
  });
}

// Confere que a data gravada é a do momento da requisição
function expectAgora(data: Date | null, antes: number) {
  expect(data).toBeInstanceOf(Date);
  expect(data!.getTime()).toBeGreaterThanOrEqual(antes);
  expect(data!.getTime()).toBeLessThanOrEqual(Date.now());
}

describe('momento da decisão do admin', () => {
  beforeEach(limparBanco);

  it('é gravado ao aprovar um pedido', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const p = await pedido(prof.id, (await criarRecurso()).id);
    expect(p.decididoEm).toBeNull();

    const antes = Date.now();
    const res = await api().patch(`/solicitacoes/${p.id}/aprovar`).set('Authorization', admin.auth);

    expect(res.status).toBe(200);
    expectAgora((await prisma.solicitacao.findUnique({ where: { id: p.id } }))!.decididoEm, antes);
  });

  it('é gravado ao recusar um pedido', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const p = await pedido(prof.id, (await criarRecurso()).id);

    const antes = Date.now();
    await api().patch(`/solicitacoes/${p.id}/recusar`).set('Authorization', admin.auth).send({});

    expectAgora((await prisma.solicitacao.findUnique({ where: { id: p.id } }))!.decididoEm, antes);
  });

  it('não é gravado quando a aprovação falha', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const recurso = await criarRecurso();
    const a = await pedido(prof.id, recurso.id);
    const b = await pedido(prof.id, recurso.id);

    await api().patch(`/solicitacoes/${a.id}/aprovar`).set('Authorization', admin.auth);
    const res = await api().patch(`/solicitacoes/${b.id}/aprovar`).set('Authorization', admin.auth);

    expect(res.status).toBe(409);
    expect((await prisma.solicitacao.findUnique({ where: { id: b.id } }))!.decididoEm).toBeNull();
  });

  it('é gravado em cada data de uma série aprovada ou recusada em lote', async () => {
    const admin = await criarUsuario('ADMIN');
    const prof = await criarUsuario();
    const tarde = await prisma.turno.create({
      data: { nome: 'Tarde', horaInicio: '14:00', horaFim: '18:00' },
    });
    const primeiro = dataNoFuso(daqui(72));
    const serie = (recursoId: string) => ({
      recursoId,
      turnoId: tarde.id,
      diasSemana: [diaDaSemana(primeiro)],
      dataInicio: primeiro,
      dataFim: somarDias(primeiro, 14),
    });
    const aprovar = await api()
      .post('/recorrencias')
      .set('Authorization', prof.auth)
      .send(serie((await criarRecurso()).id));
    const recusar = await api()
      .post('/recorrencias')
      .set('Authorization', prof.auth)
      .send(serie((await criarRecurso()).id));

    const antes = Date.now();
    await api()
      .patch(`/recorrencias/${aprovar.body.recorrencia.id}/aprovar`)
      .set('Authorization', admin.auth);
    await api()
      .patch(`/recorrencias/${recusar.body.recorrencia.id}/recusar`)
      .set('Authorization', admin.auth)
      .send({});

    const datas = await prisma.solicitacao.findMany({ select: { status: true, decididoEm: true } });
    expect(datas).toHaveLength(6);
    for (const d of datas) expectAgora(d.decididoEm, antes);
  });

  it('não é gravado nas reservas lançadas pelo admin, que não passam por aprovação', async () => {
    const admin = await criarUsuario('ADMIN');
    const recurso = await criarRecurso();

    const res = await api()
      .post('/solicitacoes/reservas')
      .set('Authorization', admin.auth)
      .send({
        recursoId: recurso.id,
        dataInicio: daqui(48).toISOString(),
        dataFim: daqui(50).toISOString(),
        institucional: true,
        observacao: 'Reunião do colegiado',
      });

    expect(res.status).toBe(201);
    expect((await prisma.solicitacao.findFirst())!.decididoEm).toBeNull();
  });
});
