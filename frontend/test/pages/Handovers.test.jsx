import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Handovers from '../../src/pages/Handovers/Handovers';
import { carregarMovimentacoes } from '../../src/services/solicitacaoService';

vi.mock('../../src/services/solicitacaoService', () => ({ carregarMovimentacoes: vi.fn() }));
vi.mock('../../src/services/recursoService', () => ({ urlFotoRecurso: () => null }));

const AGORA = new Date('2026-11-20T15:00:00');

const reserva = (id, nome, inicio, fim, extra = {}) => ({
  id,
  recurso: { id, nome, tipo: 'EQUIPAMENTO', localizacao: 'Bloco B', foto: null },
  usuario: { nome: 'Ana Souza' },
  institucional: false,
  dataInicio: `2026-11-20T${inicio}:00`,
  dataFim: `2026-11-20T${fim}:00`,
  acessorios: [],
  ...extra,
});

function movimentacoes(extra = {}) {
  return {
    geradoEm: '2026-11-20T15:00:00',
    aguardandoRetirada: [
      reserva(1, 'Notebook Dell', '15:30', '17:00'),
      reserva(2, 'Caixa de som', '19:00', '21:00'),
    ],
    emUso: [
      reserva(3, 'Projetor Epson', '08:00', '10:00', { retiradoEm: '2026-11-20T08:00:00', atrasada: true }),
      reserva(4, 'Laboratório 1', '14:00', '16:00', { retiradoEm: '2026-11-20T14:00:00' }),
    ],
    devolvidasHoje: [
      reserva(5, 'Tablet', '07:00', '09:00', {
        retiradoEm: '2026-11-20T07:00:00',
        devolvidoEm: '2026-11-20T09:00:00',
        condicaoDevolucao: 'COM_DEFEITO',
      }),
    ],
    ...extra,
  };
}

const lista = () => document.querySelector('.handover-list');

describe('Retiradas e devoluções', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AGORA);
    carregarMovimentacoes.mockResolvedValue(movimentacoes());
  });
  afterEach(() => vi.useRealTimers());

  it('abre na aba de em uso quando há atraso e destaca o atrasado', async () => {
    render(<Handovers />);

    const emUso = await screen.findByRole('tab', { name: /Em uso/ });
    expect(emUso).toHaveAttribute('aria-selected', 'true');
    expect(within(emUso).getByText('1 atrasado')).toBeInTheDocument();

    const projetor = within(lista()).getByText('Projetor Epson').closest('article');
    expect(projetor).toHaveClass('is-late');
    expect(within(projetor).getByText(/Atrasado desde 10:00/)).toBeInTheDocument();
    expect(within(lista()).getByText('Laboratório 1').closest('article')).not.toHaveClass('is-late');
  });

  it('libera a retirada só perto do horário', async () => {
    carregarMovimentacoes.mockResolvedValue(movimentacoes({ emUso: [] }));
    render(<Handovers />);

    const aba = await screen.findByRole('tab', { name: /Aguardando retirada/ });
    expect(aba).toHaveAttribute('aria-selected', 'true');

    const notebook = within(lista()).getByText('Notebook Dell').closest('article');
    expect(within(notebook).getByText('Pronto para retirar')).toBeInTheDocument();
    expect(within(notebook).getByRole('button', { name: /Registrar retirada/ })).toBeEnabled();

    const caixa = within(lista()).getByText('Caixa de som').closest('article');
    expect(within(caixa).getByText('Liberada às 18:00')).toBeInTheDocument();
    expect(within(caixa).getByRole('button', { name: /Registrar retirada/ })).toBeDisabled();
  });

  it('troca de aba e mostra a condição da devolução', async () => {
    render(<Handovers />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: /Devolvidos hoje/ }));

    const tablet = within(lista()).getByText('Tablet').closest('article');
    expect(within(tablet).getByText('Com defeito')).toBeInTheDocument();
    expect(within(tablet).getByText(/devolvido às 09:00/)).toBeInTheDocument();
  });
});
