import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Home from '../../src/pages/Home/Home';
import { carregarDashboard, ouvirAtualizacoes } from '../../src/services/dashboardService';
import { listarTurnos } from '../../src/services/turnoService';

vi.mock('../../src/services/dashboardService', () => ({
  carregarDashboard: vi.fn(),
  ouvirAtualizacoes: vi.fn(),
}));
vi.mock('../../src/services/turnoService', () => ({ listarTurnos: vi.fn() }));
vi.mock('../../src/services/recursoService', () => ({ urlFotoRecurso: () => null }));

const AGORA = new Date('2026-11-20T15:00:00'); // sexta, à tarde

const LAB = { id: 1, nome: 'Laboratório 1', tipo: 'SALA', foto: null };
const PROJETOR = { id: 2, nome: 'Projetor Epson', tipo: 'EQUIPAMENTO', foto: null };
const NOTEBOOK = { id: 3, nome: 'Notebook Dell', tipo: 'EQUIPAMENTO', foto: null };
const AUDITORIO = { id: 4, nome: 'Auditório', tipo: 'SALA', foto: null, localizacao: 'Bloco A' };

const reserva = (id, recurso, inicio, fim, extra = {}) => ({
  id,
  recurso,
  usuario: { nome: 'Ana Souza' },
  institucional: false,
  status: 'APROVADA',
  dataInicio: `2026-11-20T${inicio}:00`,
  dataFim: `2026-11-20T${fim}:00`,
  ...extra,
});

function dashboard(extra = {}) {
  return {
    geradoEm: '2026-11-20T15:00:00',
    recursos: {
      total: 4,
      ocupados: 2,
      livres: 1,
      emUso: 1,
      aguardandoRetirada: 0,
      atrasados: 1,
      emManutencao: 1,
      indisponiveis: 0,
    },
    minhas: { pendentes: 2, aprovadas: 5, emUso: 0, recusadas: 1 },
    pendentesGerais: 7,
    ocupacao: [
      {
        ...LAB,
        situacao: 'EM_USO',
        ocupadoAgora: true,
        atual: reserva(10, LAB, '14:00', '16:00', { status: 'EM_ANDAMENTO' }),
      },
      {
        ...PROJETOR,
        situacao: 'ATRASADO',
        ocupadoAgora: true,
        atual: reserva(11, PROJETOR, '08:00', '10:00', {
          status: 'EM_ANDAMENTO',
          institucional: true,
          observacao: 'Semana acadêmica',
        }),
      },
      {
        ...NOTEBOOK,
        situacao: 'LIVRE',
        ocupadoAgora: false,
        proxima: { dataInicio: '2026-11-20T19:00:00' },
      },
      { ...AUDITORIO, situacao: 'EM_MANUTENCAO', ocupadoAgora: false },
    ],
    reservasHoje: [
      reserva(11, PROJETOR, '08:00', '10:00', { status: 'EM_ANDAMENTO', institucional: true }),
      reserva(10, LAB, '14:00', '16:00', { status: 'EM_ANDAMENTO' }),
      reserva(12, NOTEBOOK, '19:00', '21:00'),
    ],
    ...extra,
  };
}

function logarComo(perfil, nome = 'Ana Souza') {
  localStorage.setItem('sara_user', JSON.stringify({ nome, perfil }));
}

// Mostra o caminho atual para conferir para onde os cards levam
function Destino() {
  return <p>destino: {useLocation().pathname}</p>;
}

function abrir() {
  render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<Home />} />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>
  );
  return userEvent.setup();
}

// Pega os callbacks que a Home passou para o canal de tempo real
const canal = () => {
  const [aoMudar, aoMudarConexao] = ouvirAtualizacoes.mock.calls.at(-1);
  return { aoMudar, aoMudarConexao };
};

const card = (titulo) => screen.getByText(titulo).closest('button');
const itemDaOcupacao = (nome) =>
  within(document.querySelector('.occupancy-grid')).getByText(nome).closest('.occupancy-item');

describe('Home (dashboard)', () => {
  let fecharCanal;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AGORA);
    fecharCanal = vi.fn();
    carregarDashboard.mockResolvedValue(dashboard());
    ouvirAtualizacoes.mockReturnValue(fecharCanal);
    listarTurnos.mockResolvedValue([
      { id: 1, nome: 'Manhã', horaInicio: '07:00', horaFim: '11:00', ativo: true },
      { id: 2, nome: 'Tarde', horaInicio: '14:00', horaFim: '18:00', ativo: true },
      { id: 3, nome: 'Noite', horaInicio: '19:00', horaFim: '22:00', ativo: true },
    ]);
    logarComo('PROFESSOR');
  });
  afterEach(() => vi.useRealTimers());

  describe('indicadores', () => {
    it('cumprimenta o professor e mostra os números dele', async () => {
      abrir();

      expect(await screen.findByText('Olá, Ana!')).toBeInTheDocument();
      expect(within(card('Recursos livres agora')).getByText('1')).toBeInTheDocument();
      expect(within(card('Em uso ou reservados agora')).getByText('2')).toBeInTheDocument();
      expect(within(card('Minhas reservas aprovadas')).getByText('5')).toBeInTheDocument();
      expect(within(card('Aguardando aprovação')).getByText('2')).toBeInTheDocument();
      expect(screen.queryByText('Solicitações para aprovar')).not.toBeInTheDocument();
      // Atraso é assunto do balcão do admin
      expect(screen.queryByRole('region', { name: 'Devoluções atrasadas' })).not.toBeInTheDocument();
    });

    it('mostra ao admin os pendentes gerais, a manutenção e o alerta de atraso', async () => {
      logarComo('ADMIN', 'Carlos Admin');
      const user = abrir();

      expect(await screen.findByText('Olá, Carlos!')).toBeInTheDocument();
      expect(within(card('Solicitações para aprovar')).getByText('7')).toBeInTheDocument();
      expect(within(card('Em manutenção ou indisponíveis')).getByText('1')).toBeInTheDocument();
      // O aviso lista o recurso atrasado, com quem está e há quanto tempo
      const aviso = within(screen.getByRole('region', { name: 'Devoluções atrasadas' }));
      expect(aviso.getByText('1 devolução atrasada')).toBeInTheDocument();
      expect(aviso.getByText('Projetor Epson')).toBeInTheDocument();
      expect(aviso.getByText('Uso institucional · Semana acadêmica')).toBeInTheDocument();
      expect(aviso.getByText('há 5 h')).toBeInTheDocument();
      expect(aviso.getByText('era até 10:00')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Ver no balcão/ }));
      expect(screen.getByText('destino: /handovers')).toBeInTheDocument();
    });

    it('leva para a tela certa ao clicar no card', async () => {
      const user = abrir();
      await screen.findByText('Olá, Ana!');

      await user.click(card('Aguardando aprovação'));
      expect(screen.getByText('destino: /requests')).toBeInTheDocument();
    });
  });

  describe('ocupação em tempo real', () => {
    it('mostra a situação e o responsável de cada recurso', async () => {
      abrir();
      await screen.findByText('Olá, Ana!');

      expect(screen.getByText('2 de 4 recursos em uso (50%)')).toBeInTheDocument();

      const lab = itemDaOcupacao('Laboratório 1');
      expect(lab).toHaveClass('is-busy');
      expect(within(lab).getByText('Em uso até 16:00')).toBeInTheDocument();
      expect(within(lab).getByText('Ana Souza')).toBeInTheDocument();

      const projetor = itemDaOcupacao('Projetor Epson');
      expect(projetor).toHaveClass('is-late');
      expect(within(projetor).getByText('Devolução atrasada (era até 10:00)')).toBeInTheDocument();
      expect(within(projetor).getByText('Uso institucional · Semana acadêmica')).toBeInTheDocument();

      const notebook = itemDaOcupacao('Notebook Dell');
      expect(within(notebook).getByText('Disponível agora')).toBeInTheDocument();
      expect(within(notebook).getByText('Próxima: hoje às 19:00')).toBeInTheDocument();

      const auditorio = itemDaOcupacao('Auditório');
      expect(within(auditorio).getByText('Em manutenção')).toBeInTheDocument();
      expect(within(auditorio).getByText('Bloco A')).toBeInTheDocument();
    });

    it('filtra os recursos por situação', async () => {
      const user = abrir();
      await screen.findByText('Olá, Ana!');
      const painel = within(screen.getByText('Ocupação em tempo real').closest('section'));
      const nomes = () =>
        [...document.querySelectorAll('.occupancy-name')].map((el) => el.textContent.trim());

      await user.click(painel.getByText('Livres'));
      expect(nomes()).toEqual(['Notebook Dell']);

      await user.click(painel.getByText('Em uso'));
      expect(nomes()).toEqual(['Laboratório 1', 'Projetor Epson']);

      await user.click(painel.getByText('Manutenção'));
      expect(nomes()).toEqual(['Auditório']);
    });

    it('avisa quando nenhum recurso está na situação escolhida', async () => {
      carregarDashboard.mockResolvedValue(
        dashboard({ ocupacao: dashboard().ocupacao.filter((r) => r.situacao !== 'LIVRE') })
      );
      const user = abrir();
      await screen.findByText('Olá, Ana!');

      await user.click(screen.getByText('Livres'));
      expect(screen.getByText('Nenhum recurso nesta situação')).toBeInTheDocument();
    });
  });

  describe('agenda de hoje', () => {
    const horarios = () =>
      [...document.querySelectorAll('.agenda-time')].map((el) => el.textContent);

    it('lista as reservas do dia com o selo de cada uma', async () => {
      abrir();
      await screen.findByText('Olá, Ana!');

      expect(screen.getByText('sexta-feira, 20/11')).toBeInTheDocument();
      expect(horarios()).toEqual(['08:00 – 10:00', '14:00 – 16:00', '19:00 – 21:00']);

      const naAgenda = (nome) =>
        within(document.querySelector('.agenda')).getByText(new RegExp(nome)).closest('li');
      expect(naAgenda('Laboratório 1')).toHaveClass('is-now');
      expect(within(naAgenda('Laboratório 1')).getByText('Em uso')).toBeInTheDocument();
      // A das 19:00 ainda não começou: sem selo
      expect(naAgenda('Notebook Dell')).not.toHaveClass('is-now');
      expect(naAgenda('Notebook Dell').querySelector('.agenda-selo')).toBeNull();
    });

    it('filtra a agenda pelo turno', async () => {
      const user = abrir();
      await screen.findByText('Olá, Ana!');
      const agenda = screen.getByText('Agenda de hoje').closest('section');

      await user.click(await within(agenda).findByText('Manhã'));
      expect(horarios()).toEqual(['08:00 – 10:00']);

      await user.click(within(agenda).getByText('Noite'));
      expect(horarios()).toEqual(['19:00 – 21:00']);
    });

    it('avisa quando não há reservas no dia', async () => {
      carregarDashboard.mockResolvedValue(dashboard({ reservasHoje: [] }));
      abrir();
      expect(await screen.findByText('Nenhuma reserva para hoje')).toBeInTheDocument();
    });
  });

  describe('atualização', () => {
    it('recarrega na hora quando o servidor avisa de uma mudança', async () => {
      abrir();
      await screen.findByText('Olá, Ana!');
      expect(carregarDashboard).toHaveBeenCalledTimes(1);

      carregarDashboard.mockResolvedValue(
        dashboard({ recursos: { ...dashboard().recursos, livres: 3 } })
      );
      await act(async () => canal().aoMudar());

      await waitFor(() =>
        expect(within(card('Recursos livres agora')).getByText('3')).toBeInTheDocument()
      );
      expect(carregarDashboard).toHaveBeenCalledTimes(2);
    });

    it('mostra se a conexão em tempo real está ativa', async () => {
      abrir();
      await screen.findByText('Olá, Ana!');
      expect(screen.getByText('Reconectando')).toBeInTheDocument();

      act(() => canal().aoMudarConexao(true));
      expect(screen.getByText('Ao vivo')).toBeInTheDocument();

      act(() => canal().aoMudarConexao(false));
      expect(screen.getByText('Reconectando')).toBeInTheDocument();
    });

    it('recarrega pelo botão de atualizar', async () => {
      const user = abrir();
      await screen.findByText('Olá, Ana!');

      await user.click(screen.getByRole('button', { name: /Atualizado às 15:00:00/ }));
      await waitFor(() => expect(carregarDashboard).toHaveBeenCalledTimes(2));
    });

    it('recarrega a cada minuto', async () => {
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
      vi.setSystemTime(AGORA);
      abrir();
      await screen.findByText('Olá, Ana!');

      await act(async () => vi.advanceTimersByTime(60_000));
      expect(carregarDashboard).toHaveBeenCalledTimes(2);
      await act(async () => vi.advanceTimersByTime(60_000));
      expect(carregarDashboard).toHaveBeenCalledTimes(3);
    });

    it('pausa com a aba oculta e recarrega ao voltar', async () => {
      const oculta = vi.spyOn(document, 'hidden', 'get');
      abrir();
      await screen.findByText('Olá, Ana!');

      oculta.mockReturnValue(true);
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(fecharCanal).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Reconectando')).toBeInTheDocument();

      oculta.mockReturnValue(false);
      await act(async () => document.dispatchEvent(new Event('visibilitychange')));
      expect(ouvirAtualizacoes).toHaveBeenCalledTimes(2);
      expect(carregarDashboard).toHaveBeenCalledTimes(2);
    });

    it('fecha o canal ao sair da página', async () => {
      const { unmount } = render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      );
      await screen.findByText('Olá, Ana!');

      unmount();
      expect(fecharCanal).toHaveBeenCalled();
    });

    it('mostra o erro uma vez só enquanto o painel não volta', async () => {
      carregarDashboard.mockImplementation(async () => {
        throw Object.assign(new Error('500'), {
          response: { data: { error: 'Erro ao carregar o dashboard.' } },
        });
      });
      abrir();

      expect(await screen.findByText('Erro ao carregar o dashboard.')).toBeInTheDocument();
      await act(async () => canal().aoMudar());
      await act(async () => canal().aoMudar());
      expect(carregarDashboard).toHaveBeenCalledTimes(3);
      expect(screen.getAllByText('Erro ao carregar o dashboard.')).toHaveLength(1);
    });
  });
});
