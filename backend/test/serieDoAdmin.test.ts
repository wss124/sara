import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, criarRecurso, criarUsuario, daqui, limparBanco, prisma } from './helpers';
import { dataNoFuso, instanteNoFuso, somarDias } from '../src/lib/fuso';
import { diaDaSemana } from '../src/lib/recorrencia';

const enviados = vi.hoisted(() => [] as { para: string | string[]; assunto: string }[]);
vi.mock('../src/lib/email', () => ({
  enviarEmSegundoPlano: (email: (typeof enviados)[number]) => enviados.push(email),
  enviarEmail: async () => true,
}));

// Quatro semanas começando daqui a três dias, no mesmo dia da semana
const primeiro = () => dataNoFuso(daqui(72));
const semanas = () => [0, 7, 14, 21].map((n) => somarDias(primeiro(), n));

async function preparar() {
  const admin = await criarUsuario('ADMIN');
  const prof = await criarUsuario();
  const recurso = await criarRecurso({ nome: 'Auditório', tipo: 'SALA' });
  const tarde = await prisma.turno.create({ data: { nome: 'Tarde', horaInicio: '14:00', horaFim: '18:00' } });
  const serie = {
    recursoId: recurso.id,
    turnoId: tarde.id,
    diasSemana: [diaDaSemana(primeiro())],
    dataInicio: primeiro(),
    dataFim: somarDias(primeiro(), 21),
  };
  const lancar = (corpo: object, quem = admin) =>
    api().post('/recorrencias/reservas').set('Authorization', quem.auth).send({ ...serie, ...corpo });
  return { admin, prof, recurso, serie, lancar };
}

describe('série lançada pelo admin', () => {
  beforeEach(async () => {
    await limparBanco();
    enviados.length = 0;
  });

  it('uso institucional: todas as datas já nascem aprovadas, sem e-mail', async () => {
    const { admin, lancar } = await preparar();

    const res = await lancar({ institucional: true, observacao: 'Reunião do colegiado' });

    expect(res.status).toBe(201);
    expect(res.body.criadas).toBe(4);
    const reservas = await prisma.solicitacao.findMany({ orderBy: { dataInicio: 'asc' } });
    expect(reservas.map((r) => r.status)).toEqual(['APROVADA', 'APROVADA', 'APROVADA', 'APROVADA']);
    expect(reservas.every((r) => r.institucional && r.usuarioId === admin.id && r.lancadoPorId === admin.id)).toBe(
      true
    );
    expect(new Set(reservas.map((r) => r.recorrenciaId)).size).toBe(1);
    expect(enviados).toEqual([]);
  });

  it('em nome de um professor: aprovada e o professor recebe o e-mail', async () => {
    const { prof, lancar } = await preparar();

    const res = await lancar({ usuarioId: prof.id });

    expect(res.status).toBe(201);
    const reservas = await prisma.solicitacao.findMany();
    expect(reservas.every((r) => r.usuarioId === prof.id && r.status === 'APROVADA' && !r.institucional)).toBe(
      true
    );
    expect(enviados).toEqual([expect.objectContaining({ para: prof.email, assunto: 'Série aprovada: Auditório' })]);
  });

  it('pula as datas já ocupadas e as desmarcadas, e avisa os pendentes em conflito', async () => {
    const { prof, recurso, lancar } = await preparar();
    const [s1, s2, s3] = semanas();
    const reservar = (dia: string, status: 'APROVADA' | 'PENDENTE') =>
      prisma.solicitacao.create({
        data: {
          usuarioId: prof.id,
          recursoId: recurso.id,
          dataInicio: instanteNoFuso(dia, '15:00'),
          dataFim: instanteNoFuso(dia, '16:00'),
          status,
        },
      });
    await reservar(s2, 'APROVADA');
    await reservar(s3, 'PENDENTE');

    const res = await lancar({ institucional: true, observacao: 'Evento', ignorarDatas: [s1] });

    expect(res.status).toBe(201);
    expect(res.body.criadas).toBe(2);
    expect(res.body.puladas.map((p: { data: string }) => p.data)).toEqual([s2]);
    expect(res.body.pendentesConflitantes).toBe(1);
  });

  it('não segue as regras de antecedência do professor', async () => {
    const { lancar } = await preparar();
    await prisma.configuracao.create({ data: { antecedenciaMinHoras: 240, antecedenciaMaxDias: 1 } });

    const res = await lancar({ institucional: true, observacao: 'Evento' });

    expect(res.status).toBe(201);
    expect(res.body.criadas).toBe(4);
  });

  it('valida o responsável e a finalidade', async () => {
    const { admin, lancar } = await preparar();

    expect((await lancar({})).status).toBe(400);
    expect((await lancar({ institucional: true })).status).toBe(400);
    expect((await lancar({ usuarioId: admin.id })).status).toBe(400);
  });

  it('é exclusivo do admin', async () => {
    const { prof, lancar } = await preparar();

    expect((await lancar({ institucional: true, observacao: 'x' }, prof)).status).toBe(403);
  });
});
