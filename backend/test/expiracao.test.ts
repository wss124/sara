import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco, prisma } from './helpers';
import { expirarPendentes } from '../src/rotinas/expiracao';
import { instanteNoFuso } from '../src/lib/fuso';

const enviados = vi.hoisted(() => [] as { para: string | string[]; assunto: string; texto: string }[]);
vi.mock('../src/lib/email', () => ({
  enviarEmSegundoPlano: (email: (typeof enviados)[number]) => enviados.push(email),
  enviarEmail: async () => true,
}));
const avisos = vi.hoisted(() => ({ total: 0 }));
vi.mock('../src/lib/eventos', async (original) => ({
  ...(await original<typeof import('../src/lib/eventos')>()),
  avisarMudanca: () => {
    avisos.total += 1;
  },
}));

type Status = 'PENDENTE' | 'APROVADA' | 'RECUSADA' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'CANCELADA';

async function preparar() {
  const prof = await criarUsuario();
  const recurso = await criarRecurso({ nome: 'Projetor Epson' });
  // Pedido de 2h começando "inicio" horas a partir de agora
  const pedido = (inicio: number, status: Status = 'PENDENTE', extra: Record<string, unknown> = {}) =>
    prisma.solicitacao.create({
      data: {
        usuarioId: prof.id,
        recursoId: recurso.id,
        dataInicio: daqui(inicio),
        dataFim: daqui(inicio + 2),
        status,
        ...extra,
      },
    });
  return { prof, recurso, pedido };
}

const statusDe = async (id: string) => (await prisma.solicitacao.findUnique({ where: { id } }))!.status;

describe('expiração de pedidos pendentes', () => {
  beforeEach(async () => {
    await limparBanco();
    enviados.length = 0;
    avisos.total = 0;
  });

  it('expira o pedido pendente cujo horário já começou sem decisão do admin', async () => {
    const { pedido } = await preparar();
    const comecou = await pedido(-1);
    const jaAcabou = await pedido(-5);

    const expirados = await expirarPendentes(new Date());

    expect(expirados).toBe(2);
    expect(await statusDe(comecou.id)).toBe('EXPIRADA');
    expect(await statusDe(jaAcabou.id)).toBe('EXPIRADA');
  });

  it('mantém pendente o pedido que ainda não começou', async () => {
    const { pedido } = await preparar();
    const futuro = await pedido(3);

    expect(await expirarPendentes(new Date())).toBe(0);
    expect(await statusDe(futuro.id)).toBe('PENDENTE');
  });

  it('expira exatamente no horário de início', async () => {
    const { pedido } = await preparar();
    const p = await pedido(1);

    // Um minuto antes ainda dá tempo de o admin decidir
    expect(await expirarPendentes(new Date(p.dataInicio.getTime() - 60_000))).toBe(0);
    expect(await expirarPendentes(p.dataInicio)).toBe(1);
    expect(await statusDe(p.id)).toBe('EXPIRADA');
  });

  it('não mexe em pedidos que já tiveram decisão', async () => {
    const { pedido } = await preparar();
    const outros = await Promise.all(
      (['APROVADA', 'RECUSADA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA'] as Status[]).map((s, i) =>
        // Espaçados para não violar a regra de reservas sem sobreposição
        pedido(-20 + i * 3, s)
      )
    );

    expect(await expirarPendentes(new Date())).toBe(0);
    for (const o of outros) expect(await statusDe(o.id)).toBe(o.status);
  });

  it('avisa o professor uma única vez, com o motivo', async () => {
    const { prof, pedido } = await preparar();
    await pedido(-1);

    await expirarPendentes(new Date());
    await expirarPendentes(new Date());

    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    const [email] = enviados;
    expect(email!.para).toBe(prof.email);
    expect(email!.assunto).toBe('Pedido expirado: Projetor Epson');
    expect(email!.texto).toMatch(/não foi analisado antes do horário de início/);
  });

  it('atualiza os dashboards abertos só quando algo expira', async () => {
    const { pedido } = await preparar();

    await expirarPendentes(new Date());
    expect(avisos.total).toBe(0);

    await pedido(-1);
    await expirarPendentes(new Date());
    expect(avisos.total).toBe(1);
  });

  it('não deixa o admin aprovar um pedido expirado', async () => {
    const admin = await criarUsuario('ADMIN');
    const { pedido } = await preparar();
    const p = await pedido(-1);
    await expirarPendentes(new Date());

    const res = await api().patch(`/solicitacoes/${p.id}/aprovar`).set('Authorization', admin.auth);

    expect(res.status).toBe(409);
    expect(await statusDe(p.id)).toBe('EXPIRADA');
  });

  it('permite ao admin filtrar os pedidos expirados', async () => {
    const admin = await criarUsuario('ADMIN');
    const { pedido } = await preparar();
    const p = await pedido(-1);
    await pedido(5);
    await expirarPendentes(new Date());

    const res = await api().get('/solicitacoes?status=EXPIRADA').set('Authorization', admin.auth);

    expect(res.status).toBe(200);
    expect(res.body.map((s: { id: string }) => s.id)).toEqual([p.id]);
  });

  it('conta os expirados nas estatísticas, fora da taxa de aprovação', async () => {
    const admin = await criarUsuario('ADMIN');
    const { pedido } = await preparar();
    const no = (dia: string) => ({
      dataInicio: instanteNoFuso(dia, '08:00'),
      dataFim: instanteNoFuso(dia, '10:00'),
    });
    await pedido(0, 'APROVADA', no('2026-10-05'));
    await pedido(0, 'RECUSADA', no('2026-10-06'));
    await pedido(0, 'PENDENTE', no('2026-10-07'));
    await pedido(0, 'PENDENTE', no('2026-10-08'));
    await expirarPendentes(new Date());

    const res = await api()
      .get('/estatisticas?inicio=2026-10-05&fim=2026-10-09')
      .set('Authorization', admin.auth);

    expect(res.body.pedidos).toMatchObject({
      total: 4,
      aprovados: 1,
      recusados: 1,
      pendentes: 0,
      expirados: 2,
      taxaAprovacao: 50,
    });
  });
});
