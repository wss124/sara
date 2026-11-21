import { prisma } from '../lib/prisma';
import { avisarMudanca } from '../lib/eventos';
import * as notificar from '../emails/notificacoes';

const detalhes = {
  usuario: { select: { nome: true, email: true } },
  recurso: { select: { nome: true, localizacao: true } },
  acessorios: { include: { acessorio: { select: { nome: true, localizacao: true } } } },
} as const;

// Pedidos pendentes que chegaram ao horário de início sem decisão do admin
// passam a EXPIRADA: não podem mais ser aprovados e saem da fila. Cada um é
// "reivindicado" com um update condicional antes do aviso ao professor, então
// o e-mail sai uma única vez mesmo se o admin decidir ao mesmo tempo ou se o
// servidor reiniciar no meio.
export async function expirarPendentes(agora = new Date()) {
  const vencidos = await prisma.solicitacao.findMany({
    where: { status: 'PENDENTE', dataInicio: { lte: agora } },
    include: detalhes,
  });

  let expirados = 0;
  for (const pedido of vencidos) {
    const { count } = await prisma.solicitacao.updateMany({
      where: { id: pedido.id, status: 'PENDENTE' },
      data: { status: 'EXPIRADA' },
    });
    if (count === 0) continue;
    notificar.pedidoExpirado(pedido);
    expirados += 1;
  }

  if (expirados > 0) avisarMudanca();
  return expirados;
}
